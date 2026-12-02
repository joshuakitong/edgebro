-- "Missed": a setup seen but not taken, journaled like any trade (feature 19 follow-up).
alter table public.trades drop constraint if exists trades_result_check;
alter table public.trades
  add constraint trades_result_check
  check (result in ('full_tp', 'partial_tp', 'be', 'partial_sl', 'full_sl', 'cancelled', 'missed'));
