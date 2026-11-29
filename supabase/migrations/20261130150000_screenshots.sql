insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('screenshots', 'screenshots', false, 10485760, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do nothing;

-- Files live under <user id>/<trade id>/…; only the owner's folder is reachable.
create policy screenshots_owner_select on storage.objects
for select to authenticated
using (
  bucket_id = 'screenshots'
  and (storage.foldername(name))[1] = auth.uid()::text
  and public.is_authorized_user()
);

create policy screenshots_owner_insert on storage.objects
for insert to authenticated
with check (
  bucket_id = 'screenshots'
  and (storage.foldername(name))[1] = auth.uid()::text
  and public.is_authorized_user()
);

create policy screenshots_owner_update on storage.objects
for update to authenticated
using (
  bucket_id = 'screenshots'
  and (storage.foldername(name))[1] = auth.uid()::text
  and public.is_authorized_user()
);

create policy screenshots_owner_delete on storage.objects
for delete to authenticated
using (
  bucket_id = 'screenshots'
  and (storage.foldername(name))[1] = auth.uid()::text
  and public.is_authorized_user()
);

create table public.screenshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trade_id uuid not null references public.trades (id) on delete cascade,
  slot text not null check (slot in ('htf', 'mtf', 'ltf', 'outcome')),
  timeframe text,
  storage_path text not null,
  width integer,
  height integer,
  bytes integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (trade_id, slot)
);

create trigger screenshots_set_updated_at
before update on public.screenshots
for each row execute function public.set_updated_at();

alter table public.screenshots enable row level security;

create policy screenshots_owner on public.screenshots
for all to authenticated
using (user_id = auth.uid() and public.is_authorized_user())
with check (
  user_id = auth.uid()
  and public.is_authorized_user()
  and split_part(storage_path, '/', 1) = auth.uid()::text
);
