create table public.trade_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trade_id uuid not null references public.trades (id) on delete cascade,
  at timestamptz not null default now(),
  body text,
  moved_levels boolean not null default false,
  new_entry numeric(14, 5),
  new_sl numeric(14, 5),
  new_tp numeric(14, 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index trade_checkins_trade_idx on public.trade_checkins (trade_id, at);

create trigger trade_checkins_set_updated_at
before update on public.trade_checkins
for each row execute function public.set_updated_at();

alter table public.trade_checkins enable row level security;

create policy trade_checkins_owner on public.trade_checkins
for all to authenticated
using (user_id = auth.uid() and public.is_authorized_user())
with check (user_id = auth.uid() and public.is_authorized_user());

create table public.trade_adjustments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trade_id uuid not null references public.trades (id) on delete cascade,
  checkin_id uuid references public.trade_checkins (id) on delete cascade,
  at timestamptz not null default now(),
  field text not null check (field in ('entry', 'sl', 'tp')),
  old_value numeric(14, 5),
  new_value numeric(14, 5)
);

create index trade_adjustments_trade_idx on public.trade_adjustments (trade_id, at);

alter table public.trade_adjustments enable row level security;

create policy trade_adjustments_owner on public.trade_adjustments
for all to authenticated
using (user_id = auth.uid() and public.is_authorized_user())
with check (user_id = auth.uid() and public.is_authorized_user());

alter table public.journal_emotions
  add constraint journal_emotions_checkin_fk
  foreign key (checkin_id) references public.trade_checkins (id) on delete cascade;

-- Creates or edits a check-in with its emotions. When it is new and moves levels, each changed
-- entry/SL/TP is applied to the trade and logged as an adjustment. A logged move is never
-- re-applied on edit; delete the check-in to undo it.
create or replace function public.save_checkin(
  p_trade_id uuid,
  p_checkin_id uuid,
  p_at timestamptz,
  p_body text,
  p_emotions uuid[],
  p_new_entry numeric,
  p_new_sl numeric,
  p_new_tp numeric
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id uuid;
  v_trade public.trades%rowtype;
  v_moved boolean := p_new_entry is not null or p_new_sl is not null or p_new_tp is not null;
begin
  select * into v_trade from public.trades where id = p_trade_id;
  if not found then
    raise exception 'trade % not found', p_trade_id;
  end if;

  if p_checkin_id is null then
    insert into public.trade_checkins (trade_id, at, body, moved_levels, new_entry, new_sl, new_tp)
    values (p_trade_id, coalesce(p_at, now()), nullif(trim(p_body), ''), v_moved, p_new_entry, p_new_sl, p_new_tp)
    returning id into v_id;

    if p_new_entry is not null and p_new_entry is distinct from v_trade.entry then
      insert into public.trade_adjustments (trade_id, checkin_id, at, field, old_value, new_value)
      values (p_trade_id, v_id, coalesce(p_at, now()), 'entry', v_trade.entry, p_new_entry);
      update public.trades set entry = p_new_entry where id = p_trade_id;
    end if;
    if p_new_sl is not null and p_new_sl is distinct from v_trade.sl then
      insert into public.trade_adjustments (trade_id, checkin_id, at, field, old_value, new_value)
      values (p_trade_id, v_id, coalesce(p_at, now()), 'sl', v_trade.sl, p_new_sl);
      update public.trades set sl = p_new_sl where id = p_trade_id;
    end if;
    if p_new_tp is not null and p_new_tp is distinct from v_trade.tp then
      insert into public.trade_adjustments (trade_id, checkin_id, at, field, old_value, new_value)
      values (p_trade_id, v_id, coalesce(p_at, now()), 'tp', v_trade.tp, p_new_tp);
      update public.trades set tp = p_new_tp where id = p_trade_id;
    end if;
  else
    update public.trade_checkins
    set at = coalesce(p_at, at), body = nullif(trim(p_body), '')
    where id = p_checkin_id and trade_id = p_trade_id
    returning id into v_id;
    if v_id is null then
      raise exception 'check-in % not found', p_checkin_id;
    end if;
    update public.trade_adjustments set at = coalesce(p_at, at) where checkin_id = v_id;
  end if;

  delete from public.journal_emotions where checkin_id = v_id;
  insert into public.journal_emotions (trade_id, checkin_id, phase, tag_id)
  select p_trade_id, v_id, 'checkin', t from unnest(coalesce(p_emotions, '{}')) as t
  on conflict do nothing;

  return v_id;
end;
$$;

-- Deletes a check-in and puts back any level it moved, as long as nothing has moved that level
-- again since.
create or replace function public.delete_checkin(p_checkin_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  r record;
begin
  for r in
    select a.trade_id, a.field, a.old_value, a.new_value
    from public.trade_adjustments a
    where a.checkin_id = p_checkin_id
  loop
    if r.field = 'entry' then
      update public.trades set entry = r.old_value where id = r.trade_id and entry = r.new_value;
    elsif r.field = 'sl' then
      update public.trades set sl = r.old_value where id = r.trade_id and sl = r.new_value;
    else
      update public.trades set tp = r.old_value where id = r.trade_id and tp = r.new_value;
    end if;
  end loop;
  delete from public.trade_checkins where id = p_checkin_id;
end;
$$;

grant execute on function public.save_checkin(uuid, uuid, timestamptz, text, uuid[], numeric, numeric, numeric) to authenticated;
grant execute on function public.delete_checkin(uuid) to authenticated;
