-- T20 League Squad Builder — Seed Data (IPL, BBL, SA20, MLC)
-- Run after 001_initial_schema.sql

-- ============================================================================
-- 1. LEAGUES
-- ============================================================================

insert into public.leagues (code, name, country, season, is_active) values
  ('IPL',  'Indian Premier League',  'India',        '2025', true),
  ('BBL',  'Big Bash League',        'Australia',    '2024/25', true),
  ('SA20', 'SA20 League',            'South Africa', '2025', true),
  ('MLC',  'Major League Cricket',   'USA',          '2025', true)
on conflict (code) do update
  set name = excluded.name,
      country = excluded.country,
      season = excluded.season,
      is_active = excluded.is_active;

-- ============================================================================
-- 2. TEAMS
-- ============================================================================

with league_ids as (
  select code, id from public.leagues
)
insert into public.teams (league_id, name, short_code, color_hex, is_active)
select l.id, v.name, v.short_code, v.color_hex, true
from (
  values
    -- IPL (6 teams)
    ('IPL', 'Mumbai Indians',              'MI',   '#2F6BFF'),
    ('IPL', 'Chennai Super Kings',         'CSK',  '#FFE500'),
    ('IPL', 'Royal Challengers Bengaluru', 'RCB',  '#FF3EA5'),
    ('IPL', 'Kolkata Knight Riders',       'KKR',  '#B6FF3B'),
    ('IPL', 'Rajasthan Royals',            'RR',   '#FF3EA5'),
    ('IPL', 'Sunrisers Hyderabad',         'SRH',  '#FFE500'),
    -- BBL (4 teams)
    ('BBL', 'Sydney Sixers',               'SYS',  '#FF3EA5'),
    ('BBL', 'Perth Scorchers',             'PRS',  '#FFE500'),
    ('BBL', 'Brisbane Heat',               'BRH',  '#2F6BFF'),
    ('BBL', 'Melbourne Stars',             'MLS',  '#B6FF3B'),
    -- SA20 (4 teams)
    ('SA20', 'Sunrisers Eastern Cape',     'SEC',  '#FFE500'),
    ('SA20', 'MI Cape Town',               'MICT', '#2F6BFF'),
    ('SA20', 'Paarl Royals',               'PR',   '#FF3EA5'),
    ('SA20', 'Joburg Super Kings',         'JSK',  '#B6FF3B'),
    -- MLC (4 teams)
    ('MLC', 'Washington Freedom',          'WF',   '#2F6BFF'),
    ('MLC', 'San Francisco Unicorns',      'SFU',  '#FFE500'),
    ('MLC', 'Texas Super Kings',           'TSK',  '#B6FF3B'),
    ('MLC', 'MI New York',                 'MINY', '#FF3EA5')
) as v(league_code, name, short_code, color_hex)
join league_ids l on l.code = v.league_code
on conflict (league_id, short_code) do update
  set name = excluded.name,
      color_hex = excluded.color_hex,
      is_active = excluded.is_active;

-- ============================================================================
-- 3. PLAYERS (24 per league = 96 players, balanced WK/BAT/AR/BOWL + credits)
-- ============================================================================

with team_lookup as (
  select t.id as team_id, t.league_id, l.code as league_code, t.short_code
  from public.teams t
  join public.leagues l on l.id = t.league_id
),
seed_players(league_code, team_code, name, role, nationality, is_overseas, credits) as (
  values
    -- ==================== IPL (24 players) ====================
    ('IPL', 'MI',  'Ishan Kishan',       'WK',   'India',        false, 8.5),
    ('IPL', 'MI',  'Rohit Sharma',       'BAT',  'India',        false, 9.5),
    ('IPL', 'MI',  'Suryakumar Yadav',   'BAT',  'India',        false, 10.0),
    ('IPL', 'MI',  'Hardik Pandya',      'AR',   'India',        false, 9.5),
    ('IPL', 'MI',  'Jasprit Bumrah',     'BOWL', 'India',        false, 10.5),
    ('IPL', 'CSK', 'MS Dhoni',           'WK',   'India',        false, 8.0),
    ('IPL', 'CSK', 'Ruturaj Gaikwad',    'BAT',  'India',        false, 9.5),
    ('IPL', 'CSK', 'Ravindra Jadeja',    'AR',   'India',        false, 9.5),
    ('IPL', 'CSK', 'Matheesha Pathirana','BOWL', 'Sri Lanka',    true,  8.5),
    ('IPL', 'RCB', 'Virat Kohli',        'BAT',  'India',        false, 10.5),
    ('IPL', 'RCB', 'Rajat Patidar',      'BAT',  'India',        false, 8.0),
    ('IPL', 'RCB', 'Phil Salt',          'WK',   'England',      true,  9.0),
    ('IPL', 'RCB', 'Josh Hazlewood',     'BOWL', 'Australia',    true,  9.0),
    ('IPL', 'KKR', 'Sunil Narine',       'AR',   'West Indies',  true,  10.0),
    ('IPL', 'KKR', 'Andre Russell',      'AR',   'West Indies',  true,  9.5),
    ('IPL', 'KKR', 'Rinku Singh',        'BAT',  'India',        false, 8.5),
    ('IPL', 'KKR', 'Varun Chakaravarthy','BOWL', 'India',        false, 8.5),
    ('IPL', 'RR',  'Sanju Samson',       'WK',   'India',        false, 9.5),
    ('IPL', 'RR',  'Yashasvi Jaiswal',   'BAT',  'India',        false, 9.5),
    ('IPL', 'RR',  'Riyan Parag',        'AR',   'India',        false, 8.0),
    ('IPL', 'RR',  'Yuzvendra Chahal',   'BOWL', 'India',        false, 8.5),
    ('IPL', 'SRH', 'Heinrich Klaasen',   'WK',   'South Africa', true,  9.5),
    ('IPL', 'SRH', 'Abhishek Sharma',    'AR',   'India',        false, 8.5),
    ('IPL', 'SRH', 'Pat Cummins',        'BOWL', 'Australia',    true,  9.5),

    -- ==================== BBL (20 players) ====================
    ('BBL', 'SYS', 'Josh Philippe',      'WK',   'Australia',    false, 8.5),
    ('BBL', 'SYS', 'Steve Smith',        'BAT',  'Australia',    false, 10.0),
    ('BBL', 'SYS', 'Moises Henriques',   'AR',   'Australia',    false, 8.5),
    ('BBL', 'SYS', 'Sean Abbott',        'BOWL', 'Australia',    false, 8.5),
    ('BBL', 'SYS', 'Ben Dwarshuis',      'BOWL', 'Australia',    false, 8.0),
    ('BBL', 'PRS', 'Josh Inglis',        'WK',   'Australia',    false, 9.0),
    ('BBL', 'PRS', 'Finn Allen',         'BAT',  'New Zealand',  true,  9.0),
    ('BBL', 'PRS', 'Mitchell Marsh',     'AR',   'Australia',    false, 9.5),
    ('BBL', 'PRS', 'Jhye Richardson',    'BOWL', 'Australia',    false, 8.5),
    ('BBL', 'PRS', 'Lance Morris',       'BOWL', 'Australia',    false, 8.0),
    ('BBL', 'BRH', 'Jimmy Peirson',      'WK',   'Australia',    false, 7.5),
    ('BBL', 'BRH', 'Colin Munro',        'BAT',  'New Zealand',  true,  9.0),
    ('BBL', 'BRH', 'Nathan McSweeney',   'BAT',  'Australia',    false, 8.0),
    ('BBL', 'BRH', 'Michael Neser',      'AR',   'Australia',    false, 8.5),
    ('BBL', 'BRH', 'Xavier Bartlett',    'BOWL', 'Australia',    false, 8.5),
    ('BBL', 'MLS', 'Sam Harper',         'WK',   'Australia',    false, 7.5),
    ('BBL', 'MLS', 'Glenn Maxwell',      'AR',   'Australia',    false, 10.5),
    ('BBL', 'MLS', 'Marcus Stoinis',     'AR',   'Australia',    false, 9.5),
    ('BBL', 'MLS', 'Ben Duckett',        'BAT',  'England',      true,  9.0),
    ('BBL', 'MLS', 'Haris Rauf',         'BOWL', 'Pakistan',     true,  9.0),

    -- ==================== SA20 (20 players) ====================
    ('SA20', 'SEC', 'Tristan Stubbs',    'WK',   'South Africa', false, 9.5),
    ('SA20', 'SEC', 'Aiden Markram',     'BAT',  'South Africa', false, 10.0),
    ('SA20', 'SEC', 'Marco Jansen',      'AR',   'South Africa', false, 9.5),
    ('SA20', 'SEC', 'Ottneil Baartman',  'BOWL', 'South Africa', false, 8.5),
    ('SA20', 'SEC', 'Liam Dawson',       'AR',   'England',      true,  8.5),
    ('SA20', 'MICT','Ryan Rickelton',    'WK',   'South Africa', false, 9.0),
    ('SA20', 'MICT','Rassie van der Dussen','BAT','South Africa',false, 9.0),
    ('SA20', 'MICT','Rashid Khan',       'AR',   'Afghanistan',  true,  10.5),
    ('SA20', 'MICT','Kagiso Rabada',     'BOWL', 'South Africa', false, 9.5),
    ('SA20', 'MICT','Trent Boult',       'BOWL', 'New Zealand',  true,  9.5),
    ('SA20', 'PR',  'Dinesh Karthik',    'WK',   'India',        true,  8.0),
    ('SA20', 'PR',  'David Miller',      'BAT',  'South Africa', false, 9.5),
    ('SA20', 'PR',  'Lhuan-dre Pretorius','BAT', 'South Africa', false, 8.0),
    ('SA20', 'PR',  'Andile Phehlukwayo','AR',   'South Africa', false, 8.0),
    ('SA20', 'PR',  'Lungi Ngidi',       'BOWL', 'South Africa', false, 8.5),
    ('SA20', 'JSK', 'Devon Conway',      'WK',   'New Zealand',  true,  9.0),
    ('SA20', 'JSK', 'Faf du Plessis',    'BAT',  'South Africa', false, 9.5),
    ('SA20', 'JSK', 'Donovan Ferreira',  'AR',   'South Africa', false, 8.0),
    ('SA20', 'JSK', 'Gerald Coetzee',    'BOWL', 'South Africa', false, 8.5),
    ('SA20', 'JSK', 'Tabraiz Shamsi',    'BOWL', 'South Africa', false, 8.5),

    -- ==================== MLC (20 players) ====================
    ('MLC', 'WF',   'Andries Gous',      'WK',   'USA',          false, 8.5),
    ('MLC', 'WF',   'Travis Head',       'BAT',  'Australia',    true,  10.0),
    ('MLC', 'WF',   'Steven Smith',      'BAT',  'Australia',    true,  9.5),
    ('MLC', 'WF',   'Rachin Ravindra',   'AR',   'New Zealand',  true,  9.0),
    ('MLC', 'WF',   'Saurabh Netravalkar','BOWL','USA',          false, 8.5),
    ('MLC', 'SFU',  'Josh Inglis',       'WK',   'Australia',    true,  9.0),
    ('MLC', 'SFU',  'Jake Fraser-McGurk','BAT',  'Australia',    true,  9.0),
    ('MLC', 'SFU',  'Corey Anderson',    'AR',   'USA',          false, 8.5),
    ('MLC', 'SFU',  'Sanjay Krishnamurthi','BAT','USA',          false, 7.5),
    ('MLC', 'SFU',  'Liam Plunkett',     'BOWL', 'USA',          false, 8.0),
    ('MLC', 'TSK',  'Devon Conway',      'WK',   'New Zealand',  true,  9.0),
    ('MLC', 'TSK',  'Milind Kumar',      'BAT',  'USA',          false, 8.0),
    ('MLC', 'TSK',  'Aaron Hardie',      'AR',   'Australia',    true,  8.5),
    ('MLC', 'TSK',  'Calvin Savage',     'AR',   'USA',          false, 7.5),
    ('MLC', 'TSK',  'Noor Ahmad',        'BOWL', 'Afghanistan',  true,  9.0),
    ('MLC', 'MINY', 'Nicholas Pooran',   'WK',   'West Indies',  true,  10.0),
    ('MLC', 'MINY', 'Monank Patel',      'BAT',  'USA',          false, 8.5),
    ('MLC', 'MINY', 'Steven Taylor',     'AR',   'USA',          false, 8.0),
    ('MLC', 'MINY', 'Nosthush Kenjige',  'BOWL', 'USA',          false, 8.0),
    ('MLC', 'MINY', 'Jasdeep Singh',     'BOWL', 'USA',          false, 7.5)
)
insert into public.players (team_id, league_id, name, role, nationality, is_overseas, credits, is_active)
select
  tl.team_id,
  tl.league_id,
  sp.name,
  sp.role,
  sp.nationality,
  sp.is_overseas,
  sp.credits,
  true
from seed_players sp
join team_lookup tl
  on tl.league_code = sp.league_code
 and tl.short_code = sp.team_code
where not exists (
  select 1 from public.players p
  where p.league_id = tl.league_id
    and p.team_id = tl.team_id
    and p.name = sp.name
);
