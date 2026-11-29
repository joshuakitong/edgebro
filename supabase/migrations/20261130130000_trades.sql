create table public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trading_day_id uuid not null references public.trading_days (id) on delete cascade,
  symbol text not null default 'XAUUSD',
  order_type text not null check (order_type in ('market', 'buy_limit', 'sell_limit')),
  direction text not null check (direction in ('buy', 'sell')),
  lot_size numeric(10, 2) check (lot_size > 0),
  entry numeric(14, 5),
  sl numeric(14, 5),
  tp numeric(14, 5),
  trade_bias text check (trade_bias in ('bullish', 'bearish', 'consolidating')),
  poi_tf text,
  poi_type text,
  poi_note text,
  entry_model text,
  entries_exits text,
  killzone text,
  trade_management text,
  notes text,
  pre_journal text,
  post_journal text,
  result text check (result in ('full_tp', 'partial_tp', 'be', 'partial_sl', 'full_sl', 'cancelled')),
  opened_at timestamptz,
  closed_at timestamptz,
  exit_price numeric(14, 5),
  pnl numeric(14, 2),
  fees numeric(14, 2),
  swap numeric(14, 2),
  r_multiple numeric(8, 2),
  rating text check (rating in ('A+', 'A-', 'B', 'C+', 'C-', 'F')),
  check_bias boolean not null default false,
  check_poi boolean not null default false,
  check_entry_model boolean not null default false,
  check_killzone boolean not null default false,
  check_rr boolean not null default false,
  followed_plan boolean,
  mt5_position_id text,
  is_draft boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index trades_day_idx on public.trades (trading_day_id);
create index trades_user_opened_idx on public.trades (user_id, opened_at desc);
create unique index trades_mt5_position_key on public.trades (user_id, mt5_position_id)
  where mt5_position_id is not null;

create trigger trades_set_updated_at
before update on public.trades
for each row execute function public.set_updated_at();

alter table public.trades enable row level security;

create policy trades_owner on public.trades
for all to authenticated
using (user_id = auth.uid() and public.is_authorized_user())
with check (
  user_id = auth.uid()
  and public.is_authorized_user()
  and exists (select 1 from public.trading_days d where d.id = trading_day_id and d.user_id = auth.uid())
);

create table public.trade_tags (
  trade_id uuid not null references public.trades (id) on delete cascade,
  tag_id uuid not null references public.tags (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  primary key (trade_id, tag_id)
);

create index trade_tags_tag_idx on public.trade_tags (tag_id);

alter table public.trade_tags enable row level security;

create policy trade_tags_owner on public.trade_tags
for all to authenticated
using (user_id = auth.uid() and public.is_authorized_user())
with check (user_id = auth.uid() and public.is_authorized_user());

create table public.journal_emotions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trade_id uuid not null references public.trades (id) on delete cascade,
  checkin_id uuid,
  phase text not null check (phase in ('pre', 'checkin', 'post')),
  tag_id uuid not null references public.tags (id) on delete cascade,
  check ((phase = 'checkin') = (checkin_id is not null))
);

create unique index journal_emotions_unique on public.journal_emotions (
  trade_id, phase, tag_id, coalesce(checkin_id, '00000000-0000-0000-0000-000000000000')
);
create index journal_emotions_tag_idx on public.journal_emotions (tag_id);

alter table public.journal_emotions enable row level security;

create policy journal_emotions_owner on public.journal_emotions
for all to authenticated
using (user_id = auth.uid() and public.is_authorized_user())
with check (user_id = auth.uid() and public.is_authorized_user());

-- Replaces a trade's tag links (confluence, mistake, secondary POI) and its pre/post emotions in
-- one transaction, so a save never leaves half the links behind.
create or replace function public.set_trade_links(
  p_trade_id uuid,
  p_tag_ids uuid[],
  p_pre_emotions uuid[],
  p_post_emotions uuid[]
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not exists (select 1 from public.trades where id = p_trade_id) then
    raise exception 'trade % not found', p_trade_id;
  end if;

  delete from public.trade_tags where trade_id = p_trade_id;
  insert into public.trade_tags (trade_id, tag_id)
  select p_trade_id, t from unnest(coalesce(p_tag_ids, '{}')) as t
  on conflict do nothing;

  delete from public.journal_emotions where trade_id = p_trade_id and phase in ('pre', 'post');
  insert into public.journal_emotions (trade_id, phase, tag_id)
  select p_trade_id, 'pre', t from unnest(coalesce(p_pre_emotions, '{}')) as t
  union
  select p_trade_id, 'post', t from unnest(coalesce(p_post_emotions, '{}')) as t
  on conflict do nothing;
end;
$$;

grant execute on function public.set_trade_links(uuid, uuid[], uuid[], uuid[]) to authenticated;
