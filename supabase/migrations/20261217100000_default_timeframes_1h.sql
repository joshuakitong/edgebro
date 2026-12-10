-- New days start on 1h / 15m / 5m trend-bias timeframes. Existing days keep theirs.
alter table public.trading_days
  alter column htf_tf set default '1h',
  alter column mtf_tf set default '15m',
  alter column ltf_tf set default '5m';
