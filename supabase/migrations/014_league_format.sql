-- Add the cricket format supported by each league.

alter table public.leagues
  add column if not exists format text;

update public.leagues
set format = 't20'
where format is null;

alter table public.leagues
  alter column format set default 't20',
  alter column format set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'leagues_format_check'
      and conrelid = 'public.leagues'::regclass
  ) then
    alter table public.leagues
      add constraint leagues_format_check
      check (format in ('test', 'odi', 't20', 't20i', 't10', '100 ball'));
  end if;
end $$;
