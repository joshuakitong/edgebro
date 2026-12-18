-- A trade's POI can be marked as a flip zone.
alter table public.trades add column poi_flip_zone boolean not null default false;
