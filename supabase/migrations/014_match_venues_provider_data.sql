create table if not exists public.venues (
  id uuid primary key default gen_random_uuid(),
  cricbuzz_venue_id text unique,
  name text not null,
  city text not null default '',
  timezone text not null default '',
  latitude double precision,
  longitude double precision,
  raw_metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.matches
  add column if not exists venue_id uuid references public.venues(id) on delete set null;

create index if not exists idx_matches_venue_id on public.matches(venue_id);

create table if not exists public.match_provider_data (
  match_id uuid primary key references public.matches(id) on delete cascade,
  cricbuzz_match_id text not null default '',
  partnerships jsonb,
  ball_by_ball jsonb,
  commentary jsonb,
  full_commentary jsonb,
  overs jsonb,
  graphs jsonb,
  player_performance jsonb,
  updated_at timestamptz not null default now()
);

alter table public.venues enable row level security;
alter table public.match_provider_data enable row level security;

drop policy if exists venues_select_all on public.venues;
create policy venues_select_all on public.venues for select using (true);
drop policy if exists venues_admin_insert on public.venues;
create policy venues_admin_insert on public.venues for insert to authenticated with check (public.is_admin());
drop policy if exists venues_admin_update on public.venues;
create policy venues_admin_update on public.venues for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists venues_admin_delete on public.venues;
create policy venues_admin_delete on public.venues for delete to authenticated using (public.is_admin());
grant select on public.venues to anon, authenticated;
grant insert, update, delete on public.venues to authenticated;

drop policy if exists match_provider_data_select_all on public.match_provider_data;
create policy match_provider_data_select_all on public.match_provider_data for select using (true);
drop policy if exists match_provider_data_admin_insert on public.match_provider_data;
create policy match_provider_data_admin_insert on public.match_provider_data for insert to authenticated with check (public.is_admin());
drop policy if exists match_provider_data_admin_update on public.match_provider_data;
create policy match_provider_data_admin_update on public.match_provider_data for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists match_provider_data_admin_delete on public.match_provider_data;
create policy match_provider_data_admin_delete on public.match_provider_data for delete to authenticated using (public.is_admin());
grant select on public.match_provider_data to anon, authenticated;
grant insert, update, delete on public.match_provider_data to authenticated;
