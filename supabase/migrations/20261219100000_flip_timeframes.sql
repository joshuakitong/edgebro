-- The flipped trend bias set gets its own timeframes. Days already flipped start them from the
-- morning's timeframes; null means "same as the morning".
alter table public.trading_days
  add column flip_htf_tf text,
  add column flip_mtf_tf text,
  add column flip_ltf_tf text;

update public.trading_days
set flip_htf_tf = htf_tf, flip_mtf_tf = mtf_tf, flip_ltf_tf = ltf_tf
where trend_flipped;
