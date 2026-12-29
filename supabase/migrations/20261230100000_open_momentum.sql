-- A trade can skip the POI and ride the momentum off the session open instead.
alter table public.trades add column open_momentum boolean not null default false;
