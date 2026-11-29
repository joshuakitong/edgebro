-- Single reusable allowlist check for RLS policies added in later features.
-- EdgeBro is permanently single-user (see docs/PLAN.md), so the email is hardcoded here
-- rather than read from a settings table that doesn't exist.
create or replace function public.is_authorized_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(auth.jwt() ->> 'email', '') = 'joshuakitong@gmail.com';
$$;
