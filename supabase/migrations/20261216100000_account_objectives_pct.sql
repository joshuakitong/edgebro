-- Trading objectives become percentages of the starting balance (10 = 10%). Amounts already
-- entered are converted using the account's starting balance; without one they are cleared.
alter table public.accounts
  drop constraint if exists accounts_profit_target_check,
  drop constraint if exists accounts_max_daily_loss_check,
  drop constraint if exists accounts_max_loss_check;

alter table public.accounts rename column profit_target to profit_target_pct;
alter table public.accounts rename column max_daily_loss to max_daily_loss_pct;
alter table public.accounts rename column max_loss to max_loss_pct;

update public.accounts
set
  profit_target_pct = case
    when profit_target_pct is null or profit_target_pct <= 100 then profit_target_pct
    when starting_balance > 0 then round(profit_target_pct / starting_balance * 100, 2)
  end,
  max_daily_loss_pct = case
    when max_daily_loss_pct is null or max_daily_loss_pct <= 100 then max_daily_loss_pct
    when starting_balance > 0 then round(max_daily_loss_pct / starting_balance * 100, 2)
  end,
  max_loss_pct = case
    when max_loss_pct is null or max_loss_pct <= 100 then max_loss_pct
    when starting_balance > 0 then round(max_loss_pct / starting_balance * 100, 2)
  end;

update public.accounts
set
  profit_target_pct = case when profit_target_pct <= 100 then profit_target_pct end,
  max_daily_loss_pct = case when max_daily_loss_pct <= 100 then max_daily_loss_pct end,
  max_loss_pct = case when max_loss_pct <= 100 then max_loss_pct end;

alter table public.accounts
  add constraint accounts_profit_target_pct_check
    check (profit_target_pct > 0 and profit_target_pct <= 100),
  add constraint accounts_max_daily_loss_pct_check
    check (max_daily_loss_pct > 0 and max_daily_loss_pct <= 100),
  add constraint accounts_max_loss_pct_check check (max_loss_pct > 0 and max_loss_pct <= 100);
