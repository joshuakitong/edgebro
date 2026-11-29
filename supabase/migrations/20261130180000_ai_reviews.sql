create table public.ai_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id uuid references public.accounts (id) on delete set null,
  is_backtest boolean not null default false,
  period_from date,
  period_to date,
  trade_count integer not null default 0,
  model text not null,
  content jsonb not null,
  usage jsonb,
  created_at timestamptz not null default now()
);

create index ai_reviews_user_created_idx on public.ai_reviews (user_id, created_at desc);

alter table public.ai_reviews enable row level security;

create policy ai_reviews_owner on public.ai_reviews
for all to authenticated
using (user_id = auth.uid() and public.is_authorized_user())
with check (user_id = auth.uid() and public.is_authorized_user());
