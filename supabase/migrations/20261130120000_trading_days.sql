create table public.trading_days (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id uuid not null references public.accounts (id) on delete cascade,
  date date not null,
  is_backtest boolean not null default false,
  htf_bias text check (htf_bias in ('bullish', 'bearish', 'consolidating')),
  mtf_bias text check (mtf_bias in ('bullish', 'bearish', 'consolidating')),
  ltf_bias text check (ltf_bias in ('bullish', 'bearish', 'consolidating')),
  htf_tf text not null default '4h',
  mtf_tf text not null default '1h',
  ltf_tf text not null default '15m',
  day_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, date, is_backtest)
);

create index trading_days_user_date_idx on public.trading_days (user_id, date desc);

create trigger trading_days_set_updated_at
before update on public.trading_days
for each row execute function public.set_updated_at();

alter table public.trading_days enable row level security;

create policy trading_days_owner on public.trading_days
for all to authenticated
using (user_id = auth.uid() and public.is_authorized_user())
with check (
  user_id = auth.uid()
  and public.is_authorized_user()
  and exists (select 1 from public.accounts a where a.id = account_id and a.user_id = auth.uid())
);
