alter table public.player_teams
  add column if not exists seasons integer[] not null default '{}';
