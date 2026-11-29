//+------------------------------------------------------------------+
//| EdgeBroBridge.mq5                                                  |
//| Read-only journaling bridge for EdgeBro.                           |
//| Sends this account's positions and cancelled pending orders to     |
//| EdgeBro. It never opens, modifies or closes anything.              |
//+------------------------------------------------------------------+
#property copyright "EdgeBro"
#property version   "1.00"
#property description "Read-only: sends positions and cancelled orders to your EdgeBro journal. Never trades."

input string EndpointUrl  = "https://edgebro.vercel.app/api/mt5/ingest"; // EdgeBro endpoint
input string Token        = "";                                          // Token from EdgeBro → Accounts → MT5 sync
input int    BackfillDays = 7;                                           // History sent on start
input int    SyncSeconds  = 10;                                          // How often to check for changes

bool g_dirty    = true;
bool g_backfill = true;

bool Post(string body);

//--- server time → UTC. Rounded to 15 min so clock drift never shifts trades.
long ServerOffsetSeconds()
{
   long raw = (long)(TimeTradeServer() - TimeGMT());
   return (long)(MathRound(raw / 900.0) * 900);
}

long ToUtc(datetime serverTime)
{
   if(serverTime <= 0)
      return 0;
   return (long)serverTime - ServerOffsetSeconds();
}

string Num(double value, int digits)
{
   return DoubleToString(value, digits);
}

string EventJson(string positionId, string symbol, string side, string status, double volume,
                 datetime openTime, double openPrice, datetime closeTime, double closePrice,
                 double sl, double tp, double profit, double commission, double swap)
{
   int digits = (int)SymbolInfoInteger(symbol, SYMBOL_DIGITS);
   if(digits <= 0)
      digits = 5;
   return StringFormat(
      "{\"position_id\":\"%s\",\"symbol\":\"%s\",\"side\":\"%s\",\"status\":\"%s\",\"volume\":%s,"
      "\"open_time\":%I64d,\"open_price\":%s,\"close_time\":%I64d,\"close_price\":%s,"
      "\"sl\":%s,\"tp\":%s,\"profit\":%s,\"commission\":%s,\"swap\":%s}",
      positionId, symbol, side, status, Num(volume, 2),
      ToUtc(openTime), Num(openPrice, digits), ToUtc(closeTime), Num(closePrice, digits),
      Num(sl, digits), Num(tp, digits), Num(profit, 2), Num(commission, 2), Num(swap, 2));
}

bool Contains(const ulong &list[], ulong value)
{
   for(int i = 0; i < ArraySize(list); i++)
      if(list[i] == value)
         return true;
   return false;
}

void Push(ulong &list[], ulong value)
{
   int n = ArraySize(list);
   ArrayResize(list, n + 1);
   list[n] = value;
}

//--- Rebuilds one position from all of its deals.
bool PositionEvent(ulong positionId, string &out)
{
   if(!HistorySelectByPosition(positionId))
      return false;

   string   symbol = "", side = "";
   datetime openTime = 0, closeTime = 0;
   double   openPrice = 0, inVolume = 0, outVolume = 0, closeValue = 0;
   double   sl = 0, tp = 0, profit = 0, commission = 0, swap = 0;

   int total = HistoryDealsTotal();
   for(int i = 0; i < total; i++)
   {
      ulong deal = HistoryDealGetTicket(i);
      if(deal == 0)
         continue;
      long type = HistoryDealGetInteger(deal, DEAL_TYPE);
      if(type != DEAL_TYPE_BUY && type != DEAL_TYPE_SELL)
         continue;
      long   entry  = HistoryDealGetInteger(deal, DEAL_ENTRY);
      double volume = HistoryDealGetDouble(deal, DEAL_VOLUME);
      double price  = HistoryDealGetDouble(deal, DEAL_PRICE);
      datetime time = (datetime)HistoryDealGetInteger(deal, DEAL_TIME);

      commission += HistoryDealGetDouble(deal, DEAL_COMMISSION) + HistoryDealGetDouble(deal, DEAL_FEE);
      swap       += HistoryDealGetDouble(deal, DEAL_SWAP);
      profit     += HistoryDealGetDouble(deal, DEAL_PROFIT);

      if(entry == DEAL_ENTRY_IN)
      {
         if(openTime == 0 || time < openTime)
         {
            openTime = time;
            symbol   = HistoryDealGetString(deal, DEAL_SYMBOL);
            side     = (type == DEAL_TYPE_BUY) ? "buy" : "sell";
            sl       = HistoryDealGetDouble(deal, DEAL_SL);
            tp       = HistoryDealGetDouble(deal, DEAL_TP);
         }
         openPrice = (openPrice * inVolume + price * volume) / (inVolume + volume);
         inVolume += volume;
      }
      else
      {
         closeValue += price * volume;
         outVolume  += volume;
         if(time > closeTime)
            closeTime = time;
      }
   }

   if(openTime == 0 || side == "")
      return false;

   bool closed = (outVolume > 0 && outVolume >= inVolume - 0.0000001);
   double closePrice = (outVolume > 0) ? closeValue / outVolume : 0;
   out = EventJson(IntegerToString((long)positionId), symbol, side, closed ? "closed" : "open",
                   inVolume, openTime, openPrice, closed ? closeTime : 0, closed ? closePrice : 0,
                   sl, tp, profit, commission, swap);
   return true;
}

//--- Collects everything that changed in the lookback window and sends it.
void Sync(int lookbackSeconds)
{
   datetime to   = TimeTradeServer() + 3600;
   datetime from = to - lookbackSeconds - 3600;
   string   events[];
   ulong    positions[];
   ulong    cancelled[];
   ulong    cancelledType[];

   if(!HistorySelect(from, to))
      return;

   int deals = HistoryDealsTotal();
   for(int i = 0; i < deals; i++)
   {
      ulong deal = HistoryDealGetTicket(i);
      long  type = HistoryDealGetInteger(deal, DEAL_TYPE);
      if(type != DEAL_TYPE_BUY && type != DEAL_TYPE_SELL)
         continue;
      ulong pid = (ulong)HistoryDealGetInteger(deal, DEAL_POSITION_ID);
      if(pid > 0 && !Contains(positions, pid))
         Push(positions, pid);
   }

   int orders = HistoryOrdersTotal();
   for(int i = 0; i < orders; i++)
   {
      ulong order = HistoryOrderGetTicket(i);
      long  state = HistoryOrderGetInteger(order, ORDER_STATE);
      long  type  = HistoryOrderGetInteger(order, ORDER_TYPE);
      bool  pending = (type == ORDER_TYPE_BUY_LIMIT || type == ORDER_TYPE_SELL_LIMIT ||
                       type == ORDER_TYPE_BUY_STOP || type == ORDER_TYPE_SELL_STOP);
      if(pending && (state == ORDER_STATE_CANCELED || state == ORDER_STATE_EXPIRED))
      {
         Push(cancelled, order);
         Push(cancelledType, (ulong)type);
      }
   }

   //--- cancelled pending orders, read before HistorySelectByPosition changes the selection
   for(int i = 0; i < ArraySize(cancelled); i++)
   {
      ulong  order  = cancelled[i];
      long   type   = (long)cancelledType[i];
      string symbol = HistoryOrderGetString(order, ORDER_SYMBOL);
      string side   = (type == ORDER_TYPE_BUY_LIMIT || type == ORDER_TYPE_BUY_STOP) ? "buy" : "sell";
      string json = EventJson(IntegerToString((long)order), symbol, side, "cancelled",
                              HistoryOrderGetDouble(order, ORDER_VOLUME_INITIAL),
                              (datetime)HistoryOrderGetInteger(order, ORDER_TIME_SETUP),
                              HistoryOrderGetDouble(order, ORDER_PRICE_OPEN), 0, 0,
                              HistoryOrderGetDouble(order, ORDER_SL),
                              HistoryOrderGetDouble(order, ORDER_TP), 0, 0, 0);
      int n = ArraySize(events);
      ArrayResize(events, n + 1);
      events[n] = json;
   }

   //--- positions still open (may have no deal inside the window)
   for(int i = 0; i < PositionsTotal(); i++)
   {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0)
         continue;
      ulong pid = (ulong)PositionGetInteger(POSITION_IDENTIFIER);
      if(!Contains(positions, pid))
         Push(positions, pid);
   }

   for(int i = 0; i < ArraySize(positions); i++)
   {
      string json;
      if(PositionEvent(positions[i], json))
      {
         int n = ArraySize(events);
         ArrayResize(events, n + 1);
         events[n] = json;
      }
   }

   if(ArraySize(events) == 0)
   {
      g_dirty = false;
      return;
   }

   bool ok = true;
   for(int start = 0; start < ArraySize(events); start += 500)
   {
      string body = StringFormat("{\"login\":\"%I64d\",\"events\":[", AccountInfoInteger(ACCOUNT_LOGIN));
      int end = MathMin(start + 500, ArraySize(events));
      for(int i = start; i < end; i++)
         body += (i > start ? "," : "") + events[i];
      body += "]}";
      ok = Post(body) && ok;
   }
   if(ok)
      g_dirty = false;
}

bool Post(string body)
{
   char data[];
   int len = StringToCharArray(body, data, 0, WHOLE_ARRAY, CP_UTF8);
   if(len > 0)
      ArrayResize(data, len - 1); // drop the trailing NUL
   char   result[];
   string resultHeaders;
   string headers = "Content-Type: application/json\r\nAuthorization: Bearer " + Token + "\r\n";

   ResetLastError();
   int code = WebRequest("POST", EndpointUrl, headers, 15000, data, result, resultHeaders);
   if(code == -1)
   {
      int err = GetLastError();
      if(err == 4014)
         Print("EdgeBro: allow the URL in Tools → Options → Expert Advisors → Allow WebRequest for listed URL.");
      else
         Print("EdgeBro: could not reach EdgeBro (error ", err, "). Will retry.");
      return false;
   }
   if(code != 200)
   {
      Print("EdgeBro: server replied ", code, ": ", CharArrayToString(result, 0, WHOLE_ARRAY, CP_UTF8));
      return false;
   }
   return true;
}

int OnInit()
{
   if(StringLen(Token) < 16)
   {
      Alert("EdgeBro: paste your token from EdgeBro → Accounts → MT5 sync into the EA inputs.");
      return INIT_PARAMETERS_INCORRECT;
   }
   EventSetTimer(MathMax(5, SyncSeconds));
   g_dirty = true;
   g_backfill = true;
   Print("EdgeBro bridge started (read-only). Back-filling ", BackfillDays, " days on the next tick of the timer.");
   return INIT_SUCCEEDED;
}

void OnDeinit(const int reason)
{
   EventKillTimer();
}

void OnTimer()
{
   if(g_backfill)
   {
      Sync(MathMax(1, BackfillDays) * 86400);
      if(!g_dirty)
         g_backfill = false;
      return;
   }
   if(g_dirty)
      Sync(2 * 86400);
}

void OnTradeTransaction(const MqlTradeTransaction &trans, const MqlTradeRequest &request, const MqlTradeResult &result)
{
   if(trans.type == TRADE_TRANSACTION_DEAL_ADD || trans.type == TRADE_TRANSACTION_HISTORY_ADD ||
      trans.type == TRADE_TRANSACTION_POSITION || trans.type == TRADE_TRANSACTION_ORDER_DELETE)
      g_dirty = true;
}
//+------------------------------------------------------------------+
