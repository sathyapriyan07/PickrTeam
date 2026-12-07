-- Nationality Flags lookup table for uploaded country / nationality flag images
-- Run this in your Supabase SQL Editor or via `supabase db push`

create table if not exists public.nationality_flags (
  id uuid primary key default gen_random_uuid(),
  nationality text not null check (char_length(trim(nationality)) between 2 and 60),
  flag_url text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_nationality_flags_unique_name
  on public.nationality_flags (lower(trim(nationality)));

drop trigger if exists trg_nationality_flags_updated_at on public.nationality_flags;
create trigger trg_nationality_flags_updated_at
  before update on public.nationality_flags
  for each row execute function public.set_updated_at();

alter table public.nationality_flags enable row level security;

drop policy if exists "nationality_flags_select_all" on public.nationality_flags;
create policy "nationality_flags_select_all"
  on public.nationality_flags for select
  using (true);

drop policy if exists "nationality_flags_admin_insert" on public.nationality_flags;
create policy "nationality_flags_admin_insert"
  on public.nationality_flags for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "nationality_flags_admin_update" on public.nationality_flags;
create policy "nationality_flags_admin_update"
  on public.nationality_flags for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "nationality_flags_admin_delete" on public.nationality_flags;
create policy "nationality_flags_admin_delete"
  on public.nationality_flags for delete
  to authenticated
  using (public.is_admin());

grant select on public.nationality_flags to anon, authenticated;
grant insert, update, delete on public.nationality_flags to authenticated;
