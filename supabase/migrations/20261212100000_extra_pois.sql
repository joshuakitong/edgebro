-- A trade can sit on more than one POI (e.g. a 5m OB inside a 15m FVG, under BSLQ).
-- poi_type / poi_tf stay the first POI; any others go here as [{ "tf": "5m", "type": "OB" }].
alter table public.trades
  add column extra_pois jsonb not null default '[]'::jsonb
    check (jsonb_typeof(extra_pois) = 'array');
