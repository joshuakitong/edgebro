-- Post-trade gets a Notes field beside its Journal, like pre-trade (whose notes are `notes`).
alter table public.trades add column post_notes text;

-- Backtest post-trade journals were written as notes: move them across.
update public.trades t
set post_notes = t.post_journal, post_journal = null
from public.trading_days d
where d.id = t.trading_day_id
  and d.is_backtest
  and t.post_journal is not null
  and t.post_notes is null;
