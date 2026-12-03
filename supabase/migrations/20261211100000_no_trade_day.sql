-- A day can be marked "No trade day" with a reason, and free text when the reason is "Others".
alter table public.trading_days
  add column no_trade boolean not null default false,
  add column no_trade_reason text,
  add column no_trade_note text;
