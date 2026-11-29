-- Per-account secret for the MT5 bridge. Only a SHA-256 hash is stored; the token itself is shown
-- once when generated. The ingest endpoint looks accounts up by hash with the service role.
alter table public.accounts
  add column ingest_token_hash text unique,
  add column ingest_token_hint text,
  add column ingest_last_seen_at timestamptz;
