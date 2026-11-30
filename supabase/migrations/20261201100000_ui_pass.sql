-- UI pass (feature 18): risk %, a five-step rating scale and a shorter confluence list.

-- 1. Risk % per trade; the form defaults it to 1.
alter table public.trades
  add column risk_percent numeric(6, 3) check (risk_percent > 0 and risk_percent <= 100);

-- 2. Ratings A+, A, B, C, F. The old grades map by the same unchecked count:
--    A- (1) -> A, C+ (3) -> C, C- (4) -> F.
alter table public.trades drop constraint if exists trades_rating_check;
update public.trades set rating = case rating
  when 'A-' then 'A'
  when 'C+' then 'C'
  when 'C-' then 'F'
  else rating
end
where rating in ('A-', 'C+', 'C-');
alter table public.trades
  add constraint trades_rating_check check (rating in ('A+', 'A', 'B', 'C', 'F'));

-- 3. Confluence presets: Displacement, FVG, Order block and SMT divergence give way to
--    "High Probability POI"; "Equal highs/lows" becomes "Equal Liquidity".
create or replace function public.ensure_default_tags()
returns void
language sql
security invoker
set search_path = public
as $$
  insert into public.tags (kind, label, sort)
  select d.kind, d.label, d.sort
  from (values
    ('emotion', 'Calm', 1), ('emotion', 'Confident', 2), ('emotion', 'Patient', 3),
    ('emotion', 'Anxious', 4), ('emotion', 'Hesitant', 5), ('emotion', 'FOMO', 6),
    ('emotion', 'Frustrated', 7), ('emotion', 'Greedy', 8), ('emotion', 'Revenge', 9),
    ('emotion', 'Bored', 10), ('emotion', 'Relieved', 11), ('emotion', 'Satisfied', 12),
    ('confluence', 'Liquidity sweep', 1), ('confluence', 'Market shift', 2),
    ('confluence', 'High Probability POI', 3), ('confluence', 'Equal Liquidity', 4),
    ('poi_type', 'OB', 1), ('poi_type', 'FVG', 2), ('poi_type', 'SZ', 3), ('poi_type', 'DZ', 4),
    ('killzone', 'NY open', 1), ('killzone', 'NY lunch', 2), ('killzone', 'NY noon', 3),
    ('mistake', 'Entered outside killzone', 1), ('mistake', 'Chased price', 2),
    ('mistake', 'Moved SL without a rule', 3), ('mistake', 'Closed early', 4),
    ('mistake', 'Oversized lot', 5), ('mistake', 'Skipped checklist', 6),
    ('mistake', 'Traded against HTF bias', 7), ('mistake', 'Traded over news', 8),
    ('secondary_poi', 'FGZ 0.618', 1), ('secondary_poi', 'FGZ 0.768', 2)
  ) as d (kind, label, sort)
  where auth.uid() is not null
    and public.is_authorized_user()
    and not exists (select 1 from public.tags t where t.user_id = auth.uid());
$$;

-- Existing users: rename, then delete the dropped presets nobody used and archive the ones on
-- a trade (archiving keeps them on those trades but hides them from pickers).
update public.tags t
set label = 'Equal Liquidity', sort = 4
where t.kind = 'confluence'
  and lower(t.label) = 'equal highs/lows'
  and not exists (
    select 1 from public.tags o
    where o.user_id = t.user_id and o.kind = 'confluence' and lower(o.label) = 'equal liquidity'
  );

delete from public.tags t
where t.kind = 'confluence'
  and lower(t.label) in ('displacement', 'fvg', 'order block', 'smt divergence')
  and not exists (select 1 from public.trade_tags tt where tt.tag_id = t.id);

update public.tags
set archived = true
where kind = 'confluence'
  and lower(label) in ('displacement', 'fvg', 'order block', 'smt divergence');

insert into public.tags (user_id, kind, label, sort)
select distinct t.user_id, 'confluence', 'High Probability POI', 3
from public.tags t
where t.kind = 'confluence'
  and not exists (
    select 1 from public.tags o
    where o.user_id = t.user_id and o.kind = 'confluence'
      and lower(o.label) = 'high probability poi'
  );
