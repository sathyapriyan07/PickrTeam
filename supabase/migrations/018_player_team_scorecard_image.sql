-- Store an optional scorecard image for each player-team assignment.
-- Run this in your Supabase SQL Editor.

alter table public.player_teams
  add column if not exists scorecard_image_url text;
