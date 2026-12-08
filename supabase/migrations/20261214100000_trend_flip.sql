-- A day's trend bias can flip once during the session. From the flip killzone on (by the
-- killzone tags' sort order) trades are checked against the flipped biases instead.
alter table public.trading_days
  add column trend_flipped boolean not null default false,
  add column flip_killzone text,
  add column flip_htf_bias text check (flip_htf_bias in ('bullish', 'bearish', 'consolidating')),
  add column flip_mtf_bias text check (flip_mtf_bias in ('bullish', 'bearish', 'consolidating')),
  add column flip_ltf_bias text check (flip_ltf_bias in ('bullish', 'bearish', 'consolidating'));
