/** Short explanations for the Reports, Trades and Calendar metrics, shown in their info tips. */
export const METRIC_HELP = {
  balance:
    "The account's balance after every closed trade, from its starting balance, net of fees and swap. Below it: the return since the start.",
  netPnl:
    'Profit or loss of every closed trade in view, net of fees and swap. Cancelled, missed and open trades add nothing.',
  winRate:
    "Wins as a share of closed trades (wins, losses and breakevens). Cancelled, missed and open trades don't count.",
  avgWinLossMoney:
    'The average net result of a winning trade, and below it of a losing trade, after fees and swap.',
  avgWinLossR:
    'The average R-multiple of a winning trade and of a losing trade. 1R is the amount risked: the distance to the SL.',
  profitFactor:
    'Gross profit divided by gross loss, net of fees and swap. Above 1 means the winners outweigh the losers.',
  profitFactorExpectancy:
    'Gross profit divided by gross loss, net of fees and swap. Above 1 means the winners outweigh the losers. Expectancy: the average net result per closed trade.',
  totalR:
    "The sum of every closed trade's R-multiple, its result in units of the amount risked (1R = the SL distance). Avg is per closed trade.",
  totalRPlanned:
    "The sum of every closed trade's R-multiple, its result in units of the amount risked (1R = the SL distance). Avg is per closed trade; planned RR is the average RR the filled trades were set up with.",
  maxDrawdown:
    'The deepest drop in balance from a previous high, in dollars and as a % of that high.',
  trades:
    'Every trade in view. Cancelled were placed but never filled, missed were seen but not taken, and open have no result yet.',
  lots: 'The total lot size of the filled trades.',
  best: 'The biggest single winning trade, net of fees and swap.',
  worst: 'The biggest single losing trade, net of fees and swap.',
  objectives:
    "The account's FTMO-style limits on the chart: the profit target, the daily loss floor (it resets at midnight Prague time) and the max loss floor, all set on the account as a % of its starting balance.",
} as const;

/** What each Process card groups trades by. Each card shows trades, win % and total R per group. */
export const GROUP_HELP: Record<string, string> = {
  'By rating':
    "Trades grouped by their setup grade (A+ to F), worked out from the trade's checklist.",
  'Missed checklist item':
    'How trades did when a checklist item was missed: bias alignment, POI, entry model, killzone or an RR of 2 or more. A trade missing two items counts in both.',
  'By killzone': 'Trades grouped by the killzone they were taken in.',
  'By POI type':
    'Trades grouped by the type of point of interest they were taken from. A trade with several POIs counts once for each type.',
  'By entry model': 'Trades grouped by the entry model tagged on them.',
  'By confluence': 'Trades grouped by the extra confluence tagged on them, such as an FGZ level.',
  'By mistake': 'Trades grouped by the mistakes tagged in their review.',
  'By trade management':
    'Trades grouped by how they were managed, such as SL to BE or set and forget.',
  'Pre-trade emotion': 'Trades grouped by the emotions logged before entry.',
  'Post-trade emotion': 'Trades grouped by the emotions logged after the trade closed.',
  'Followed the plan':
    'Trades grouped by whether "I followed my trade plan" was ticked in their review.',
};
