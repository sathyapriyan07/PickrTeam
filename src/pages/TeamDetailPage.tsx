import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, Search, Users } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { SetupBanner } from '../components/SetupBanner';
import { TeamEmblem } from '../components/TeamEmblem';
import {
  useAllMatchesForResults,
  usePlayerMatchActivity,
  useYearMatchStats,
  type YearBattingRow,
  type YearBowlingRow,
} from '../hooks/useMatchQueries';
import { usePlayers, useTeams } from '../hooks/useQueries';
import { ROLE_META, ROLES_ORDER } from '../lib/constants';
import { getDisplayCompetitionName } from '../lib/resultsLeague';
import { isSupabaseConfigured } from '../lib/supabase';
import type { CricketMatch, Team } from '../types/database';

const CURRENT_SQUAD = 'Current squad';

function normalizeTeamName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function teamNameMatches(candidate: string, team: { name: string; short_code: string }): boolean {
  const normalizedCandidate = normalizeTeamName(candidate);
  return (
    normalizedCandidate === normalizeTeamName(team.name) ||
    normalizedCandidate === normalizeTeamName(team.short_code)
  );
}

function getMatchYear(match: CricketMatch): string {
  const dateYear = match.match_date.match(/^(\d{4})/);
  if (dateYear) return dateYear[1];
  return match.season.match(/(\d{4})/)?.[1] ?? '';
}

function isTeamInMatch(match: CricketMatch, team: Team): boolean {
  return Boolean(
    match.home_team_id === team.id ||
      match.away_team_id === team.id ||
      teamNameMatches(match.home_team_name, team) ||
      teamNameMatches(match.away_team_name, team)
  );
}

function getTeamCompetitionMatches(matches: CricketMatch[], team: Team): CricketMatch[] {
  const teamMatches = matches.filter((match) => isTeamInMatch(match, team));
  const teamMatchIds = new Set(teamMatches.map((match) => match.id));
  const tournamentYears = new Set<string>();
  const seriesYears = new Set<string>();

  for (const match of teamMatches) {
    const year = getMatchYear(match);
    if (match.tournament_id) tournamentYears.add(`${year}:${match.tournament_id}`);
    const seriesName = normalizeTeamName(match.series_name);
    if (seriesName) seriesYears.add(`${year}:${seriesName}`);
  }

  return matches.filter((match) => {
    if (teamMatchIds.has(match.id) || match.league_id === team.league_id) return true;
    const year = getMatchYear(match);
    if (match.tournament_id && tournamentYears.has(`${year}:${match.tournament_id}`)) return true;
    const seriesName = normalizeTeamName(match.series_name);
    return Boolean(seriesName && seriesYears.has(`${year}:${seriesName}`));
  });
}

function matchWinnerIsSide(match: CricketMatch, side: 'home' | 'away'): boolean {
  const winner = normalizeTeamName(match.winning_team);
  if (!winner) return false;
  const name = side === 'home' ? match.home_team_name : match.away_team_name;
  const relatedTeam = side === 'home' ? match.home_team : match.away_team;
  return [name, relatedTeam?.name ?? '', relatedTeam?.short_code ?? ''].some(
    (candidate) => winner === normalizeTeamName(candidate)
  );
}

function teamWonMatch(match: CricketMatch, team: Team): boolean {
  const homeSideMatches =
    match.home_team_id === team.id || teamNameMatches(match.home_team_name, team);
  const awaySideMatches =
    match.away_team_id === team.id || teamNameMatches(match.away_team_name, team);
  return (
    (homeSideMatches && matchWinnerIsSide(match, 'home')) ||
    (awaySideMatches && matchWinnerIsSide(match, 'away'))
  );
}

function teamLostMatch(match: CricketMatch, team: Team): boolean {
  const homeSideMatches =
    match.home_team_id === team.id || teamNameMatches(match.home_team_name, team);
  const awaySideMatches =
    match.away_team_id === team.id || teamNameMatches(match.away_team_name, team);
  return (
    (homeSideMatches && matchWinnerIsSide(match, 'away')) ||
    (awaySideMatches && matchWinnerIsSide(match, 'home'))
  );
}

interface TeamCareerStats {
  matches: number;
  wins: number;
  losses: number;
  titles: number;
  titleYears: string[];
  winPercentage: string;
  qualifications: number;
  finalsPlayed: number;
}

function getTeamCareerStats(matches: CricketMatch[], team: Team): TeamCareerStats {
  const completedMatches = matches.filter(
    (match) => match.status === 'Completed' && isTeamInMatch(match, team)
  );
  const wins = completedMatches.filter((match) => teamWonMatch(match, team)).length;
  const losses = completedMatches.filter((match) => teamLostMatch(match, team)).length;
  const finals = completedMatches.filter((match) =>
    /\bfinals?\b/i.test(`${match.match_number} ${match.title}`)
  );
  const titleYears = [
    ...new Set(
      finals
        .filter((match) => teamWonMatch(match, team))
        .map((match) => match.season.trim() || getMatchYear(match))
        .filter(Boolean)
    ),
  ].sort((a, b) => a.localeCompare(b));

  const matchesByYear = new Map<string, CricketMatch[]>();
  for (const match of matches) {
    if (match.status !== 'Completed') continue;
    const year = getMatchYear(match);
    if (!year) continue;
    const yearMatches = matchesByYear.get(year) ?? [];
    yearMatches.push(match);
    matchesByYear.set(year, yearMatches);
  }

  let qualifications = 0;
  for (const yearMatches of matchesByYear.values()) {
    const standings = new Map<
      string,
      { name: string; played: number; wins: number; losses: number; includesTeam: boolean }
    >();
    const ensureTeam = (name: string, matchTeamId: string | null) => {
      const cleanName = name.trim();
      const key = normalizeTeamName(cleanName);
      if (!key) return null;
      let standing = standings.get(key);
      if (!standing) {
        standing = {
          name: cleanName,
          played: 0,
          wins: 0,
          losses: 0,
          includesTeam: false,
        };
        standings.set(key, standing);
      }
      if (
        matchTeamId === team.id ||
        teamNameMatches(cleanName, team)
      ) {
        standing.includesTeam = true;
      }
      return standing;
    };

    for (const match of yearMatches) {
      const home = ensureTeam(match.home_team_name, match.home_team_id);
      const away = ensureTeam(match.away_team_name, match.away_team_id);
      if (home) home.played += 1;
      if (away) away.played += 1;
      if (matchWinnerIsSide(match, 'home') && home) {
        home.wins += 1;
        if (away) away.losses += 1;
      } else if (matchWinnerIsSide(match, 'away') && away) {
        away.wins += 1;
        if (home) home.losses += 1;
      }
    }

    const topFour = [...standings.values()]
      .filter((standing) => standing.played > 0)
      .sort(
        (a, b) =>
          b.wins - a.wins ||
          a.losses - b.losses ||
          a.name.localeCompare(b.name)
      )
      .slice(0, 4);
    if (topFour.some((standing) => standing.includesTeam)) qualifications += 1;
  }

  return {
    matches: completedMatches.length,
    wins,
    losses,
    titles: titleYears.length,
    titleYears,
    winPercentage:
      completedMatches.length > 0
        ? ((wins / completedMatches.length) * 100).toFixed(1)
        : '0.0',
    qualifications,
    finalsPlayed: finals.length,
  };
}

interface TeamLeaderboardPlayer {
  key: string;
  playerId: string | null;
  name: string;
  matches: number;
  runs: number;
  wickets: number;
  hundreds: number;
  fifties: number;
  highestRuns: number;
  highestNotOut: boolean;
  bestBowlingWickets: number;
  bestBowlingRuns: number;
  bestBowlingOvers: string;
  fours: number;
  sixes: number;
  potmAwards: number;
  hasBowled: boolean;
  matchIds: Set<string>;
}

function buildTeamLeaderboard(
  matches: CricketMatch[],
  team: Team,
  battingRows: YearBattingRow[],
  bowlingRows: YearBowlingRow[]
): TeamLeaderboardPlayer[] {
  const inningsById = new Map<string, { battingTeam: string; bowlingTeam: string }>();
  for (const match of matches) {
    for (const innings of match.innings ?? []) {
      if (innings.super_over) continue;
      inningsById.set(innings.id, {
        battingTeam: innings.batting_team_name,
        bowlingTeam: innings.bowling_team_name,
      });
    }
  }

  const players = new Map<string, TeamLeaderboardPlayer>();
  const getPlayer = (playerId: string | null, name: string) => {
    const key = playerId ? `id:${playerId}` : `name:${normalizeTeamName(name)}`;
    let player = players.get(key);
    if (!player) {
      player = {
        key,
        playerId,
        name,
        matches: 0,
        runs: 0,
        wickets: 0,
        hundreds: 0,
        fifties: 0,
        highestRuns: -1,
        highestNotOut: false,
        bestBowlingWickets: -1,
        bestBowlingRuns: Number.POSITIVE_INFINITY,
        bestBowlingOvers: '',
        fours: 0,
        sixes: 0,
        potmAwards: 0,
        hasBowled: false,
        matchIds: new Set<string>(),
      };
      players.set(key, player);
    }
    return player;
  };

  for (const row of battingRows) {
    const innings = inningsById.get(row.innings_id);
    if (!innings || !teamNameMatches(innings.battingTeam, team)) continue;
    const player = getPlayer(row.player_id, row.player_name);
    player.matchIds.add(row.match_id);
    if (row.did_not_bat) continue;
    player.runs += row.runs;
    player.fours += row.fours;
    player.sixes += row.sixes;
    if (row.runs >= 100) player.hundreds += 1;
    else if (row.runs >= 50) player.fifties += 1;
    if (row.runs > player.highestRuns) {
      player.highestRuns = row.runs;
      player.highestNotOut = row.is_not_out;
    }
  }

  for (const row of bowlingRows) {
    const innings = inningsById.get(row.innings_id);
    if (!innings || !teamNameMatches(innings.bowlingTeam, team)) continue;
    const player = getPlayer(row.player_id, row.player_name);
    player.matchIds.add(row.match_id);
    player.hasBowled = true;
    player.wickets += row.wickets;
    if (
      row.wickets > player.bestBowlingWickets ||
      (row.wickets === player.bestBowlingWickets &&
        row.runs_conceded < player.bestBowlingRuns)
    ) {
      player.bestBowlingWickets = row.wickets;
      player.bestBowlingRuns = row.runs_conceded;
      player.bestBowlingOvers = row.overs;
    }
  }

  const playerById = new Map<string, TeamLeaderboardPlayer>();
  const playersByName = new Map<string, TeamLeaderboardPlayer[]>();
  for (const player of players.values()) {
    if (player.playerId) playerById.set(player.playerId, player);
    const normalizedName = normalizeTeamName(player.name);
    const sameName = playersByName.get(normalizedName) ?? [];
    sameName.push(player);
    playersByName.set(normalizedName, sameName);
    player.matches = player.matchIds.size;
  }

  for (const match of matches) {
    const awardPlayer =
      (match.player_of_match_player_id
        ? playerById.get(match.player_of_match_player_id)
        : undefined) ??
      playersByName
        .get(normalizeTeamName(match.player_of_match_name))
        ?.find((player) => player.matchIds.has(match.id));
    if (awardPlayer?.matchIds.has(match.id)) awardPlayer.potmAwards += 1;
  }

  return [...players.values()];
}

interface TeamLeaderboardEntry {
  title: string;
  players: TeamLeaderboardPlayer[];
  getValue: (player: TeamLeaderboardPlayer) => string;
}

function buildTeamLeaderboardEntries(players: TeamLeaderboardPlayer[]): TeamLeaderboardEntry[] {
  const top = (
    title: string,
    test: (player: TeamLeaderboardPlayer) => boolean,
    sort: (a: TeamLeaderboardPlayer, b: TeamLeaderboardPlayer) => number,
    getValue: (player: TeamLeaderboardPlayer) => string
  ): TeamLeaderboardEntry => ({
    title,
    players: players.filter(test).sort(sort).slice(0, 5),
    getValue,
  });
  const byName = (a: TeamLeaderboardPlayer, b: TeamLeaderboardPlayer) =>
    a.name.localeCompare(b.name);
  const byNumber = (a: number, b: number) => b - a;

  return [
    top(
      'Most Runs',
      (player) => player.runs > 0,
      (a, b) => byNumber(a.runs, b.runs) || byName(a, b),
      (player) => String(player.runs)
    ),
    top(
      'Most Wickets',
      (player) => player.wickets > 0,
      (a, b) =>
        byNumber(a.wickets, b.wickets) ||
        a.bestBowlingRuns - b.bestBowlingRuns ||
        byName(a, b),
      (player) => String(player.wickets)
    ),
    top(
      'Most Matches',
      (player) => player.matches > 0,
      (a, b) => byNumber(a.matches, b.matches) || byName(a, b),
      (player) => String(player.matches)
    ),
    top(
      'Most 100s',
      (player) => player.hundreds > 0,
      (a, b) => byNumber(a.hundreds, b.hundreds) || byName(a, b),
      (player) => String(player.hundreds)
    ),
    top(
      'Most 50s',
      (player) => player.fifties > 0,
      (a, b) => byNumber(a.fifties, b.fifties) || byName(a, b),
      (player) => String(player.fifties)
    ),
    top(
      'Highest Score',
      (player) => player.highestRuns > 0,
      (a, b) => byNumber(a.highestRuns, b.highestRuns) || byName(a, b),
      (player) => `${player.highestRuns}${player.highestNotOut ? '*' : ''}`
    ),
    top(
      'Best Bowling',
      (player) => player.hasBowled,
      (a, b) =>
        byNumber(a.bestBowlingWickets, b.bestBowlingWickets) ||
        a.bestBowlingRuns - b.bestBowlingRuns ||
        byName(a, b),
      (p) => `${p.bestBowlingWickets}/${p.bestBowlingRuns} (${p.bestBowlingOvers})`
    ),
    top(
      'Player of the Match',
      (player) => player.potmAwards > 0,
      (a, b) => byNumber(a.potmAwards, b.potmAwards) || byName(a, b),
      (player) => String(player.potmAwards)
    ),
    top(
      'Most 4s',
      (player) => player.fours > 0,
      (a, b) => byNumber(a.fours, b.fours) || byName(a, b),
      (player) => String(player.fours)
    ),
    top(
      'Most 6s',
      (player) => player.sixes > 0,
      (a, b) => byNumber(a.sixes, b.sixes) || byName(a, b),
      (player) => String(player.sixes)
    ),
  ];
}

function TeamLeaderboardCard({
  entry,
  accent,
  playerById,
}: {
  entry: TeamLeaderboardEntry;
  accent: string;
  playerById: Map<string, { image_url: string | null }>;
}) {
  return (
    <section className="apple-card overflow-hidden rounded-2xl bg-white dark:bg-[#1C1C21]">
      <h3 className="border-b border-black/[0.06] dark:border-white/[0.08] px-4 py-3 font-display text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
        {entry.title}
      </h3>
      {entry.players.length === 0 ? (
        <p className="px-4 py-5 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
          No records available.
        </p>
      ) : (
        <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
          {entry.players.map((player, index) => {
            const profile = player.playerId ? playerById.get(player.playerId) : undefined;
            const contents = (
              <>
                <PlayerAvatar
                  name={player.name}
                  imageUrl={profile?.image_url}
                  accentHex={accent}
                  size="sm"
                  fallbackToPlayerPlaceholder
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                    {index + 1}. {player.name}
                  </span>
                  <span className="block text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">
                    {player.matches} {player.matches === 1 ? 'match' : 'matches'}
                  </span>
                </span>
                <span className="shrink-0 text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  {entry.getValue(player)}
                </span>
              </>
            );
            return player.playerId ? (
              <Link
                key={player.key}
                to={`/players/${player.playerId}`}
                className="flex items-center gap-2.5 px-4 py-2.5 hover:bg-[#FAFAFC] dark:hover:bg-white/[0.04]"
              >
                {contents}
              </Link>
            ) : (
              <div key={player.key} className="flex items-center gap-2.5 px-4 py-2.5">
                {contents}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function SearchableYearSelect({
  value,
  options,
  onChange,
}: {
  value: string;
  options: string[];
  onChange: (year: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const filteredOptions = options.filter((option) =>
    option.toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <div className="relative w-full sm:w-56">
      <label className="mb-1.5 block text-[11px] font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
        Squad year
      </label>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#86868B] pointer-events-none" />
        <input
          type="text"
          role="combobox"
          aria-label="Search squad year"
          aria-expanded={open}
          aria-autocomplete="list"
          value={open ? search : value}
          onFocus={() => {
            setSearch('');
            setOpen(true);
          }}
          onChange={(event) => {
            setSearch(event.target.value);
            setOpen(true);
          }}
          onBlur={() => setOpen(false)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setOpen(false);
            if (event.key === 'Enter' && filteredOptions[0]) {
              onChange(filteredOptions[0]);
              setSearch('');
              setOpen(false);
            }
          }}
          placeholder="Search year…"
          className="apple-input w-full pl-9 pr-9 py-2 text-sm"
        />
        <button
          type="button"
          aria-label={open ? 'Close year options' : 'Open year options'}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            setSearch('');
            setOpen((isOpen) => !isOpen);
          }}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#86868B] hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
        >
          <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>
      {open && (
        <div
          role="listbox"
          aria-label="Available squad years"
          className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#202124] p-1 shadow-lg"
        >
          {filteredOptions.length > 0 ? (
            filteredOptions.map((option) => (
              <button
                key={option}
                type="button"
                role="option"
                aria-selected={value === option}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onChange(option);
                  setSearch('');
                  setOpen(false);
                }}
                className={`w-full rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                  value === option
                    ? 'bg-[#EAF2FF] dark:bg-[#142A48] text-[#005DBA] dark:text-[#B9D7FF]'
                    : 'text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#F6F7F6] dark:hover:bg-white/[0.06]'
                }`}
              >
                {option}
              </button>
            ))
          ) : (
            <div className="px-3 py-2 text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
              No matching years
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function TeamDetailPage() {
  const { id } = useParams<{ id: string }>();
  const {
    data: teams = [],
    isLoading: teamsLoading,
    isError: teamsError,
    error: teamsLoadError,
  } = useTeams(undefined, true);
  const {
    data: players = [],
    isLoading: playersLoading,
    isError: playersError,
    error: playersLoadError,
  } = usePlayers(undefined, false);
  const {
    data: matchActivity,
    isLoading: activityLoading,
    isError: activityError,
    error: activityLoadError,
  } = usePlayerMatchActivity();
  const [selectedSquadYear, setSelectedSquadYear] = useState('');

  const team = teams.find((item) => item.id === id);
  const {
    data: allMatches = [],
    isLoading: matchesLoading,
    isError: matchesError,
    error: matchesLoadError,
    refetch: refetchMatches,
  } = useAllMatchesForResults();
  const teamCompetitionMatches = useMemo(
    () => (team ? getTeamCompetitionMatches(allMatches, team) : []),
    [allMatches, team]
  );
  const careerStats = useMemo(
    () => (team ? getTeamCareerStats(teamCompetitionMatches, team) : null),
    [teamCompetitionMatches, team]
  );
  const currentRoster = useMemo(
    () =>
      players
        .filter((player) => {
          if (!id) return false;
          return (
            player.is_active &&
            (player.team_id === id ||
              player.team?.id === id ||
              player.team_ids?.includes(id) ||
              player.teams?.some((assignedTeam) => assignedTeam.id === id))
          );
        })
        .sort(
          (a, b) =>
            ROLES_ORDER.indexOf(a.role) - ROLES_ORDER.indexOf(b.role) ||
            a.name.localeCompare(b.name)
        ),
    [players, id]
  );
  const teamYears = useMemo(() => {
    if (!team || !matchActivity) return [];
    const years = new Set<string>();
    for (const entry of Object.values(matchActivity.byPlayer)) {
      for (const [year, yearData] of Object.entries(entry.byYear)) {
        if (Object.keys(yearData.teams).some((name) => teamNameMatches(name, team))) {
          years.add(year);
        }
      }
    }
    return [...years].sort((a, b) => b.localeCompare(a));
  }, [matchActivity, team]);
  const yearOptions = useMemo(() => [CURRENT_SQUAD, ...teamYears], [teamYears]);
  const historicalRoster = useMemo(
    () =>
      players
        .filter((player) => {
          if (!team || !selectedSquadYear || selectedSquadYear === CURRENT_SQUAD) return false;
          const teamsForYear =
            matchActivity?.byPlayer[player.id]?.byYear[selectedSquadYear]?.teams ?? {};
          return Object.keys(teamsForYear).some((name) => teamNameMatches(name, team));
        })
        .sort(
          (a, b) =>
            ROLES_ORDER.indexOf(a.role) - ROLES_ORDER.indexOf(b.role) ||
            a.name.localeCompare(b.name)
        ),
    [players, team, selectedSquadYear, matchActivity]
  );
  const displaySquadYear = selectedSquadYear || teamYears[0] || CURRENT_SQUAD;
  const leaderboardMatches = useMemo(
    () =>
      team
        ? teamCompetitionMatches.filter(
            (match) =>
              match.status === 'Completed' && isTeamInMatch(match, team)
          )
        : [],
    [team, teamCompetitionMatches]
  );
  const leaderboardMatchIds = useMemo(
    () => leaderboardMatches.map((match) => match.id).sort(),
    [leaderboardMatches]
  );
  const {
    data: yearMatchStats,
    isLoading: leaderboardLoading,
    isError: leaderboardError,
    error: leaderboardLoadError,
    refetch: refetchLeaderboard,
  } = useYearMatchStats('all-time', leaderboardMatchIds);
  const teamLeaderboardPlayers = useMemo(
    () =>
      team
        ? buildTeamLeaderboard(
            leaderboardMatches,
            team,
            yearMatchStats?.batting ?? [],
            yearMatchStats?.bowling ?? []
          )
        : [],
    [leaderboardMatches, team, yearMatchStats]
  );
  const teamLeaderboardEntries = useMemo(
    () => buildTeamLeaderboardEntries(teamLeaderboardPlayers),
    [teamLeaderboardPlayers]
  );
  const playersById = useMemo(
    () => new Map(players.map((player) => [player.id, player])),
    [players]
  );
  const roster =
    displaySquadYear === CURRENT_SQUAD ? currentRoster : historicalRoster;
  const rosterGroups = ROLES_ORDER.map((role) => ({
    role,
    players: roster.filter((player) => player.role === role),
  })).filter((group) => group.players.length > 0);
  const accent = team?.color_hex && /^#[\da-f]{6}$/i.test(team.color_hex)
    ? team.color_hex
    : '#2563EB';

  useEffect(() => {
    if (teamsLoading || playersLoading || activityLoading) return;
    if (!selectedSquadYear || !yearOptions.includes(selectedSquadYear)) {
      setSelectedSquadYear(teamYears[0] ?? CURRENT_SQUAD);
    }
  }, [
    activityLoading,
    playersLoading,
    selectedSquadYear,
    teamYears,
    teamsLoading,
    yearOptions,
  ]);

  if (!isSupabaseConfigured) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <SetupBanner />
      </main>
    );
  }

  if (teamsLoading || playersLoading) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-4">
        <div className="apple-card rounded-3xl bg-white dark:bg-[#1C1C21] h-56 animate-pulse" />
        <div className="apple-card rounded-2xl bg-white dark:bg-[#1C1C21] h-72 animate-pulse" />
      </main>
    );
  }

  if (teamsError || playersError) {
    const message = teamsError
      ? teamsLoadError instanceof Error
        ? teamsLoadError.message
        : 'Unexpected team data error'
      : playersLoadError instanceof Error
      ? playersLoadError.message
      : 'Unexpected player data error';
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <section className="apple-card rounded-2xl bg-white dark:bg-[#1C1C21] p-6 space-y-3">
          <Link
            to="/teams"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#007AFF] dark:text-[#64B5F6]"
          >
            <ArrowLeft className="w-4 h-4" />
            Teams
          </Link>
          <h1 className="font-display text-xl font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            Could not load team details
          </h1>
          <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">{message}</p>
        </section>
      </main>
    );
  }

  if (!team) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <section className="apple-card rounded-2xl bg-white dark:bg-[#1C1C21] p-8 text-center space-y-3">
          <h1 className="font-display text-xl font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            Team not found
          </h1>
          <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
            This team may be inactive or no longer available.
          </p>
          <Link
            to="/teams"
            className="apple-btn-primary inline-flex items-center gap-2 px-4 py-2 text-sm"
          >
            <ArrowLeft className="w-4 h-4" />
            Browse teams
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <Link
        to="/teams"
        className="inline-flex items-center gap-2 text-sm font-medium text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white"
      >
        <ArrowLeft className="w-4 h-4" />
        All teams
      </Link>

      <section className="relative overflow-hidden apple-card rounded-3xl bg-white dark:bg-[#1C1C21] p-5 sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.12] dark:opacity-[0.18]"
          style={{
            background: `radial-gradient(ellipse at 10% 50%, ${accent} 0%, transparent 58%)`,
          }}
        />
        <div className="relative flex flex-col sm:flex-row sm:items-center gap-5 sm:gap-7">
          <TeamEmblem team={team} size="lg" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-[#F2F4F7] dark:bg-white/[0.08] px-2 py-1 text-[11px] font-semibold text-[#6E6E73] dark:text-[#C4C4CC]">
                {team.short_code}
              </span>
              {team.league && (
                <span className="rounded-md bg-[#EAF2FF] dark:bg-[#142A48] px-2 py-1 text-[11px] font-semibold text-[#005DBA] dark:text-[#B9D7FF]">
                  {getDisplayCompetitionName(team.league.code)}
                </span>
              )}
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-semibold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7]">
              {team.name}
            </h1>
            <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
              {getDisplayCompetitionName(team.league?.name ?? 'League not set')} · Active team
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="px-1 font-display text-xl font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
          Team stats
        </h2>
        {matchesError ? (
          <div className="apple-card rounded-2xl bg-white dark:bg-[#1C1C21] p-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
              Could not load team results: {matchesLoadError instanceof Error ? matchesLoadError.message : 'Unexpected match data error'}
            </p>
            <button
              type="button"
              onClick={() => void refetchMatches()}
              className="apple-btn-secondary px-3 py-1.5 text-xs"
            >
              Retry
            </button>
          </div>
        ) : matchesLoading || !careerStats ? (
          <div className="apple-card rounded-2xl bg-white dark:bg-[#1C1C21] p-5 text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
            Loading team stats…
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
            {[
              { label: 'Matches', value: String(careerStats.matches) },
              { label: 'Wins', value: String(careerStats.wins) },
              { label: 'Losses', value: String(careerStats.losses) },
              { label: 'Win %', value: `${careerStats.winPercentage}%` },
              { label: 'Titles', value: String(careerStats.titles) },
              {
                label: 'Title years',
                value: careerStats.titleYears.join(' · ') || '—',
                title: careerStats.titleYears.join(', '),
              },
              { label: 'Times qualified', value: String(careerStats.qualifications) },
              { label: 'Finals played', value: String(careerStats.finalsPlayed) },
            ].map((stat) => (
              <div
                key={stat.label}
                title={stat.title}
                className="apple-card min-w-0 rounded-xl bg-white dark:bg-[#1C1C21] px-3 py-3 sm:px-4 sm:py-4"
              >
                <div className="text-[11px] sm:text-xs font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
                  {stat.label}
                </div>
                <div className="mt-1 truncate font-display text-lg sm:text-xl font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  {stat.value}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 px-1">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              Squad
            </h2>
            <p className="mt-1 text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
              {displaySquadYear === CURRENT_SQUAD
                ? `Active players assigned to ${team.short_code}.`
                : `Players who represented ${team.short_code} in ${displaySquadYear}.`}
            </p>
          </div>
          <div className="flex w-full flex-col gap-1 sm:w-auto sm:items-end">
            <SearchableYearSelect
              value={displaySquadYear}
              options={yearOptions}
              onChange={setSelectedSquadYear}
            />
            <span className="text-right text-xs font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
              {roster.length} players
            </span>
          </div>
        </div>

        {activityError && (
          <p role="status" className="px-1 text-xs text-amber-700 dark:text-amber-400">
            Historical squad years are unavailable:{' '}
            {activityLoadError instanceof Error
              ? activityLoadError.message
              : 'match history could not be loaded'}
          </p>
        )}

        {roster.length === 0 ? (
          <div className="apple-card rounded-2xl bg-white dark:bg-[#1C1C21] p-8 text-center space-y-3">
            <Users className="mx-auto w-8 h-8 text-[#86868B]" />
            <h3 className="font-display text-lg font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              {displaySquadYear === CURRENT_SQUAD
                ? 'No active players assigned'
                : `No squad records for ${displaySquadYear}`}
            </h3>
            <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
              {displaySquadYear === CURRENT_SQUAD
                ? 'The squad will appear here when players are assigned to this team.'
                : 'No linked player match appearances were found for this team and year.'}
            </p>
            <Link
              to="/players"
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#007AFF] dark:text-[#64B5F6]"
            >
              Browse players <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            {rosterGroups.map(({ role, players: rolePlayers }) => (
              <section key={role} className="space-y-2">
                <div className="flex items-center justify-between gap-3 px-1">
                  <h3 className="font-display text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                    {ROLE_META[role].fullName}
                  </h3>
                  <span className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                    {rolePlayers.length}
                  </span>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                  {rolePlayers.map((player) => (
                    <Link
                      key={player.id}
                      to={`/players/${player.id}`}
                      className="apple-card rounded-xl bg-white dark:bg-[#1C1C21] px-3 py-3 flex items-center gap-3 hover:bg-[#FAFAFC] dark:hover:bg-white/[0.04] transition-colors"
                    >
                      <PlayerAvatar
                        name={player.name}
                        imageUrl={player.image_url}
                        accentHex={accent}
                        size="sm"
                        fallbackToPlayerPlaceholder
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                          {player.name}
                        </div>
                        <div className="mt-0.5 truncate text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                          {player.nationality || 'Nationality not set'}
                          {player.batting_style ? ` · ${player.batting_style}` : ''}
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 shrink-0 text-[#86868B]" />
                    </Link>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div className="px-1">
          <h2 className="font-display text-xl font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            Team leaderboard
          </h2>
          <p className="mt-1 text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
            All-time records from completed matches across every season.
          </p>
        </div>
        {matchesError ? (
          <div className="apple-card rounded-2xl bg-white dark:bg-[#1C1C21] p-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
              Team leaderboard match history is unavailable.
            </p>
            <button
              type="button"
              onClick={() => void refetchMatches()}
              className="apple-btn-secondary px-3 py-1.5 text-xs"
            >
              Retry
            </button>
          </div>
        ) : leaderboardError ? (
          <div className="apple-card rounded-2xl bg-white dark:bg-[#1C1C21] p-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
              Could not load team leaderboard:{' '}
              {leaderboardLoadError instanceof Error
                ? leaderboardLoadError.message
                : 'Unexpected scorecard data error'}
            </p>
            <button
              type="button"
              onClick={() => void refetchLeaderboard()}
              className="apple-btn-secondary px-3 py-1.5 text-xs"
            >
              Retry
            </button>
          </div>
        ) : leaderboardLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {[...Array(6)].map((_, index) => (
              <div
                key={index}
                className="apple-card h-52 rounded-2xl bg-white dark:bg-[#1C1C21] animate-pulse"
              />
            ))}
          </div>
        ) : leaderboardMatchIds.length === 0 ? (
          <div className="apple-card rounded-2xl bg-white dark:bg-[#1C1C21] p-6 text-center text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
            No completed matches are available for this leaderboard.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {teamLeaderboardEntries.map((entry) => (
              <TeamLeaderboardCard
                key={entry.title}
                entry={entry}
                accent={accent}
                playerById={playersById}
              />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
