-- Incremental Migration 008: Allow assigning multiple teams to a single player
-- Run this in your Supabase SQL Editor

create table if not exists public.player_teams (
  player_id uuid not null references public.players(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (player_id, team_id)
);

create index if not exists idx_player_teams_player_id on public.player_teams(player_id);
create index if not exists idx_player_teams_team_id on public.player_teams(team_id);

-- Backfill existing single-team assignments from public.players
insert into public.player_teams (player_id, team_id)
select id, team_id
from public.players
where team_id is not null
on conflict (player_id, team_id) do nothing;

alter table public.player_teams enable row level security;

drop policy if exists "player_teams_select_all" on public.player_teams;
create policy "player_teams_select_all"
  on public.player_teams for select
  using (true);

drop policy if exists "player_teams_admin_insert" on public.player_teams;
create policy "player_teams_admin_insert"
  on public.player_teams for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "player_teams_admin_update" on public.player_teams;
create policy "player_teams_admin_update"
  on public.player_teams for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "player_teams_admin_delete" on public.player_teams;
create policy "player_teams_admin_delete"
  on public.player_teams for delete
  to authenticated
  using (public.is_admin());

grant select on public.player_teams to anon, authenticated;
grant insert, update, delete on public.player_teams to authenticated;
