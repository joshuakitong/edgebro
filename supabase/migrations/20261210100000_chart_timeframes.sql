-- The HTF/MTF/LTF chart timeframes belong to the trade, like the outcome one, instead of
-- following the day's trend-bias timeframes.
alter table public.trades
  add column htf_chart_tf text,
  add column mtf_chart_tf text,
  add column ltf_chart_tf text;

-- Carry over the timeframe already recorded on each plan chart.
update public.trades t
set htf_chart_tf = s.timeframe
from public.screenshots s
where s.trade_id = t.id and s.slot = 'htf' and s.timeframe is not null;

update public.trades t
set mtf_chart_tf = s.timeframe
from public.screenshots s
where s.trade_id = t.id and s.slot = 'mtf' and s.timeframe is not null;

update public.trades t
set ltf_chart_tf = s.timeframe
from public.screenshots s
where s.trade_id = t.id and s.slot = 'ltf' and s.timeframe is not null;
