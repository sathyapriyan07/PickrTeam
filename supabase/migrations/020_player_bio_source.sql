-- Keep Wikipedia attribution separate from the player bio.
alter table public.players
  add column if not exists bio_source_title text null,
  add column if not exists bio_source_url text null;

with source_matches as (
  select
    id,
    regexp_match(
      bio,
      'Abridged from Wikipedia, "([^"]+)" \((https?://[^)]+)\), licensed under CC BY-SA 4\.0 \(https://creativecommons\.org/licenses/by-sa/4\.0/\)\.'
    ) as source
  from public.players
  where bio like '%Abridged from Wikipedia%'
)
update public.players as player
set
  bio_source_title = source_matches.source[1],
  bio_source_url = source_matches.source[2],
  bio = regexp_replace(
    player.bio,
    E'\\n\\nAbridged from Wikipedia, ".*$',
    ''
  )
from source_matches
where player.id = source_matches.id
  and source_matches.source is not null;
