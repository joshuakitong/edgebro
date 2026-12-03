-- New tag options: SSLQ and BSLQ points of interest, and the "Did not wait for confirmation"
-- mistake (already added by hand on prod, so it's skipped wherever it exists).
insert into public.tags (user_id, kind, label, sort)
select u.user_id, d.kind, d.label,
  coalesce((select max(o.sort) from public.tags o where o.user_id = u.user_id and o.kind = d.kind), 0)
    + d.n
from (select distinct user_id from public.tags) u
cross join (values
  ('poi_type', 'SSLQ', 1), ('poi_type', 'BSLQ', 2),
  ('mistake', 'Did not wait for confirmation', 1)
) as d (kind, label, n)
where not exists (
  select 1 from public.tags o
  where o.user_id = u.user_id and o.kind = d.kind and lower(o.label) = lower(d.label)
);

-- New accounts get them by default too.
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
    ('confluence', 'Equal Liquidity', 4),
    ('poi_type', 'OB', 1), ('poi_type', 'FVG', 2), ('poi_type', 'SZ', 3), ('poi_type', 'DZ', 4),
    ('poi_type', 'SSLQ', 5), ('poi_type', 'BSLQ', 6),
    ('killzone', 'NY open', 1), ('killzone', 'NY lunch', 2), ('killzone', 'NY noon', 3),
    ('mistake', 'Entered outside killzone', 1), ('mistake', 'Chased price', 2),
    ('mistake', 'Moved SL without a rule', 3), ('mistake', 'Closed early', 4),
    ('mistake', 'Oversized lot', 5), ('mistake', 'Skipped checklist', 6),
    ('mistake', 'Traded against HTF bias', 7), ('mistake', 'Traded over news', 8),
    ('mistake', 'Did not wait for confirmation', 9),
    ('secondary_poi', 'FGZ 0.5', 1), ('secondary_poi', 'FGZ 0.618', 2),
    ('secondary_poi', 'FGZ 0.768', 3),
    ('management', 'SL to BE', 1), ('management', 'Set and Forget', 2)
  ) as d (kind, label, sort)
  where auth.uid() is not null
    and public.is_authorized_user()
    and not exists (select 1 from public.tags t where t.user_id = auth.uid());
$$;
