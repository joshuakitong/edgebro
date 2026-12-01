-- Confluences (tag kind `secondary_poi`): add FGZ 0.5 and order them 0.5, 0.618, 0.768.
-- Matches the label however it was typed ("FGZ 0.5", "0.5 FGZ", "fgz .5"), so a tag the user
-- already added by hand is reordered, not duplicated.
create or replace function public.fgz_level(label text)
returns text
language sql
immutable
set search_path = public
as $$
  select case regexp_replace(lower(label), '[^0-9a-z.]', '', 'g')
    when 'fgz0.5' then '0.5' when '0.5fgz' then '0.5' when 'fgz.5' then '0.5' when '.5fgz' then '0.5'
    when 'fgz0.618' then '0.618' when '0.618fgz' then '0.618'
    when 'fgz0.768' then '0.768' when '0.768fgz' then '0.768'
  end;
$$;

insert into public.tags (user_id, kind, label, sort)
select distinct t.user_id, 'secondary_poi', 'FGZ 0.5', 1
from public.tags t
where t.kind = 'secondary_poi'
  and not exists (
    select 1 from public.tags o
    where o.user_id = t.user_id and o.kind = 'secondary_poi' and public.fgz_level(o.label) = '0.5'
  );

update public.tags
set sort = case public.fgz_level(label) when '0.5' then 1 when '0.618' then 2 else 3 end
where kind = 'secondary_poi' and public.fgz_level(label) is not null;

drop function public.fgz_level(text);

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
    ('killzone', 'NY open', 1), ('killzone', 'NY lunch', 2), ('killzone', 'NY noon', 3),
    ('mistake', 'Entered outside killzone', 1), ('mistake', 'Chased price', 2),
    ('mistake', 'Moved SL without a rule', 3), ('mistake', 'Closed early', 4),
    ('mistake', 'Oversized lot', 5), ('mistake', 'Skipped checklist', 6),
    ('mistake', 'Traded against HTF bias', 7), ('mistake', 'Traded over news', 8),
    ('secondary_poi', 'FGZ 0.5', 1), ('secondary_poi', 'FGZ 0.618', 2),
    ('secondary_poi', 'FGZ 0.768', 3)
  ) as d (kind, label, sort)
  where auth.uid() is not null
    and public.is_authorized_user()
    and not exists (select 1 from public.tags t where t.user_id = auth.uid());
$$;
