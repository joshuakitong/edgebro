create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  type text not null check (type in ('ftmo_phase1', 'ftmo_phase2', 'ftmo_funded', 'personal', 'backtest')),
  platform text not null default 'MT5',
  mt5_login text,
  starting_balance numeric(14, 2),
  currency text not null default 'USD',
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index accounts_user_id_idx on public.accounts (user_id);

create trigger accounts_set_updated_at
before update on public.accounts
for each row execute function public.set_updated_at();

alter table public.accounts enable row level security;

create policy accounts_owner on public.accounts
for all to authenticated
using (user_id = auth.uid() and public.is_authorized_user())
with check (user_id = auth.uid() and public.is_authorized_user());
