-- Incremental Migration 015: Add player banner image URL
-- Run this in your Supabase SQL Editor

alter table public.players
  add column if not exists banner_image_url text;
