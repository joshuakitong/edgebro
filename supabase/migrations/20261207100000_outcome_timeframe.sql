-- The outcome chart's timeframe belongs to the trade, so it's kept even before a chart is added.
alter table public.trades add column outcome_tf text;

-- Carry over the timeframe already recorded on outcome charts.
update public.trades t
set outcome_tf = s.timeframe
from public.screenshots s
where s.trade_id = t.id
  and s.slot = 'outcome'
  and s.timeframe is not null;
