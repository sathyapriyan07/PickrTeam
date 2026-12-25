-- Incremental Migration 016: Add team jersey image URL
-- Run this in your Supabase SQL Editor

alter table public.teams
  add column if not exists jersey_image_url text;
