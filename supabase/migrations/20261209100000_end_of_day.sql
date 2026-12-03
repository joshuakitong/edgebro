-- End-of-day review on live days: three 0-10 self-scores plus lessons and a journal.
alter table public.trading_days
  add column eod_discipline numeric(4, 2) check (eod_discipline between 0 and 10),
  add column eod_psychology numeric(4, 2) check (eod_psychology between 0 and 10),
  add column eod_technical numeric(4, 2) check (eod_technical between 0 and 10),
  add column eod_lessons text,
  add column eod_journal text;
