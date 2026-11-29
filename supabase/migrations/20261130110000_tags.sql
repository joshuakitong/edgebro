create table public.tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('emotion', 'confluence', 'poi_type', 'killzone', 'mistake', 'secondary_poi')),
  label text not null check (length(trim(label)) > 0),
  sort integer not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index tags_user_kind_label_key on public.tags (user_id, kind, lower(label));

create trigger tags_set_updated_at
before update on public.tags
for each row execute function public.set_updated_at();

alter table public.tags enable row level security;

create policy tags_owner on public.tags
for all to authenticated
using (user_id = auth.uid() and public.is_authorized_user())
with check (user_id = auth.uid() and public.is_authorized_user());

-- Seeds the preset lists the first time the user opens the app; later edits are never overwritten.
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
    ('confluence', 'Displacement', 3), ('confluence', 'FVG', 4), ('confluence', 'Order block', 5),
    ('confluence', 'Equal highs/lows', 6), ('confluence', 'SMT divergence', 7),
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

grant execute on function public.ensure_default_tags() to authenticated;
