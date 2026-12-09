-- Trading objectives per account, as amounts in the account's currency: the profit target, the
-- most it may lose in one day and the most it may lose overall. Plotted on the Reports chart.
alter table public.accounts
  add column profit_target numeric(14, 2) check (profit_target > 0),
  add column max_daily_loss numeric(14, 2) check (max_daily_loss > 0),
  add column max_loss numeric(14, 2) check (max_loss > 0);
