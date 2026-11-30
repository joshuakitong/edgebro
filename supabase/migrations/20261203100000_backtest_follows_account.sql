-- Live entries live on live accounts, backtest entries on backtest accounts (feature 19).
-- A trading day's is_backtest is no longer chosen: it always follows its account's type.

create or replace function public.trading_day_mode_from_account()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  select a.type = 'backtest' into new.is_backtest
  from public.accounts a
  where a.id = new.account_id;
  return new;
end;
$$;

create trigger trading_days_mode_from_account
before insert or update of account_id, is_backtest on public.trading_days
for each row execute function public.trading_day_mode_from_account();

-- An account can't switch between backtest and live once it has entries: they'd change sides.
create or replace function public.account_mode_locked()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if (old.type = 'backtest') <> (new.type = 'backtest')
     and exists (select 1 from public.trading_days d where d.account_id = new.id) then
    raise exception 'This account has journal entries, so it can''t switch between backtest and live.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger accounts_mode_locked
before update of type on public.accounts
for each row execute function public.account_mode_locked();

-- Existing days on the wrong side are moved over, unless the account already has a day on that
-- date on the right side (those few are left as they are rather than merged).
update public.trading_days d
set is_backtest = (a.type = 'backtest')
from public.accounts a
where a.id = d.account_id
  and d.is_backtest <> (a.type = 'backtest')
  and not exists (
    select 1 from public.trading_days o
    where o.account_id = d.account_id
      and o.date = d.date
      and o.is_backtest = (a.type = 'backtest')
  );
