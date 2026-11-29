create table public.imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id uuid not null references public.accounts (id) on delete cascade,
  source text not null check (source in ('csv', 'mt5_bridge')),
  file_name text,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  rows integer not null default 0,
  matched integer not null default 0,
  created integer not null default 0,
  updated integer not null default 0,
  skipped integer not null default 0,
  error text
);

create index imports_account_idx on public.imports (account_id, started_at desc);

alter table public.imports enable row level security;

create policy imports_owner on public.imports
for all to authenticated
using (user_id = auth.uid() and public.is_authorized_user())
with check (user_id = auth.uid() and public.is_authorized_user());

create table public.broker_deals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id uuid not null references public.accounts (id) on delete cascade,
  position_id text not null,
  symbol text not null,
  side text not null check (side in ('buy', 'sell')),
  volume numeric(10, 2),
  open_time timestamptz,
  open_price numeric(14, 5),
  close_time timestamptz,
  close_price numeric(14, 5),
  sl numeric(14, 5),
  tp numeric(14, 5),
  profit numeric(14, 2),
  commission numeric(14, 2),
  swap numeric(14, 2),
  status text not null default 'closed' check (status in ('open', 'closed', 'cancelled')),
  source text not null check (source in ('csv', 'mt5_bridge')),
  raw jsonb,
  trade_id uuid references public.trades (id) on delete set null,
  import_id uuid references public.imports (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, position_id)
);

create index broker_deals_trade_idx on public.broker_deals (trade_id);

create trigger broker_deals_set_updated_at
before update on public.broker_deals
for each row execute function public.set_updated_at();

alter table public.broker_deals enable row level security;

create policy broker_deals_owner on public.broker_deals
for all to authenticated
using (user_id = auth.uid() and public.is_authorized_user())
with check (user_id = auth.uid() and public.is_authorized_user());
