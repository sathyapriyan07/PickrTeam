import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, Search, Users } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { MatchResultCard } from '../components/MatchResultCard';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { NationalityFlag } from '../components/NationalityFlag';
import { SetupBanner } from '../components/SetupBanner';
import { TeamEmblem } from '../components/TeamEmblem';
import {
  useAllMatchesForResults,
  usePlayerMatchActivity,
  useYearMatchStats,
  type YearBattingRow,
  type YearBowlingRow,
} from '../hooks/useMatchQueries';
import { useLeagues, usePlayers, useTeams } from '../hooks/useQueries';
import { DEFAULT_PLAYER_CARD_IMAGE, ROLE_META, ROLES_ORDER } from '../lib/constants';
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
  recordLabel?: string;
  matches: number;
  runs: number;
  ballsFaced: number;
  dismissals: number;
  fastestFiftyBalls: number | null;
  fastestHundredBalls: number | null;
  wickets: number;
  runsConceded: number;
  ballsBowled: number;
  hundreds: number;
  fifties: number;
  highestRuns: number;
  highestNotOut: boolean;
  battingInnings: Array<{
    matchId: string;
    inningsId: string;
    date: string;
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    isNotOut: boolean;
  }>;
  bowlingInnings: Array<{
    matchId: string;
    inningsId: string;
    date: string;
    wickets: number;
    runsConceded: number;
    balls: number;
    overs: string;
  }>;
  scoreInnings: Array<{
    matchId: string;
    inningsId: string;
    runs: number;
    isNotOut: boolean;
  }>;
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
  const matchById = new Map(matches.map((match) => [match.id, match]));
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
        ballsFaced: 0,
        dismissals: 0,
        fastestFiftyBalls: null,
        fastestHundredBalls: null,
        wickets: 0,
        runsConceded: 0,
        ballsBowled: 0,
        hundreds: 0,
        fifties: 0,
        highestRuns: -1,
        highestNotOut: false,
        battingInnings: [],
        bowlingInnings: [],
        scoreInnings: [],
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
    player.battingInnings.push({
      matchId: row.match_id,
      inningsId: row.innings_id,
      date: matchById.get(row.match_id)?.match_date.slice(0, 10) ?? '',
      runs: row.runs,
      balls: row.balls,
      fours: row.fours,
      sixes: row.sixes,
      isNotOut: row.is_not_out,
    });
    player.runs += row.runs;
    player.ballsFaced += row.balls;
    if (!row.is_not_out) player.dismissals += 1;
    player.scoreInnings.push({
      matchId: row.match_id,
      inningsId: row.innings_id,
      runs: row.runs,
      isNotOut: row.is_not_out,
    });
    player.fours += row.fours;
    player.sixes += row.sixes;
    if (row.runs >= 100) player.hundreds += 1;
    else if (row.runs >= 50) player.fifties += 1;
    if (row.runs >= 50 && row.balls > 0) {
      player.fastestFiftyBalls = player.fastestFiftyBalls === null
        ? row.balls
        : Math.min(player.fastestFiftyBalls, row.balls);
    }
    if (row.runs >= 100 && row.balls > 0) {
      player.fastestHundredBalls = player.fastestHundredBalls === null
        ? row.balls
        : Math.min(player.fastestHundredBalls, row.balls);
    }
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
    player.bowlingInnings.push({
      matchId: row.match_id,
      inningsId: row.innings_id,
      date: matchById.get(row.match_id)?.match_date.slice(0, 10) ?? '',
      wickets: row.wickets,
      runsConceded: row.runs_conceded,
      balls: row.balls_bowled,
      overs: row.overs,
    });
    player.hasBowled = true;
    player.wickets += row.wickets;
    player.runsConceded += row.runs_conceded;
    player.ballsBowled += row.balls_bowled;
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

interface BattingLeaderboardTableProps {
  title: string;
  players: TeamLeaderboardPlayer[];
  getValue: (player: TeamLeaderboardPlayer) => string;
  playerById: Map<string, { image_url: string | null; card_image_url?: string | null }>;
  accent: string;
  showAverage?: boolean;
}

function BattingLeaderboardTable({
  title,
  players,
  getValue,
  playerById,
  accent,
  showAverage = false,
}: BattingLeaderboardTableProps) {
  const [visibleCount, setVisibleCount] = useState(5);
  const visiblePlayers = players.slice(0, visibleCount);
  const valueLabel = title === 'Most Runs'
    ? 'Runs'
    : title === 'Highest Average'
    ? 'Avg'
    : title === 'Highest Score'
    ? 'Score'
    : title.startsWith('Fastest ')
    ? 'Balls'
    : title === 'Best Bowling'
    ? 'Figures'
    : title.replace('Most ', '');

  return (
    <section className="overflow-hidden rounded-xl border border-black/[0.08] bg-white dark:border-white/[0.1] dark:bg-[#1C1C21]">
      <h3 className="border-b border-black/[0.08] px-2.5 py-2 text-xs font-semibold text-[#1D1D1F] dark:border-white/[0.1] dark:text-[#F5F5F7]">{title}</h3>
      <div className={`grid items-center gap-2 border-b border-black/[0.08] px-2.5 py-1.5 text-[10px] font-semibold text-[#6E6E73] dark:border-white/[0.1] dark:text-[#A1A1AA] ${showAverage ? 'grid-cols-[minmax(0,1fr)_3rem_3.5rem]' : 'grid-cols-[minmax(0,1fr)_3.5rem]'}`}>
        <span>Player</span>
        {showAverage && <span className="text-right">Avg</span>}
        <span className="text-right">{valueLabel}</span>
      </div>
      <div className="divide-y divide-black/[0.08] dark:divide-white/[0.08]">
        {visiblePlayers.map((player, index) => {
          const profile = player.playerId ? playerById.get(player.playerId) : undefined;
          const row = (
            <div
              className={`grid min-h-[44px] items-stretch gap-2 px-2.5 ${showAverage ? 'grid-cols-[minmax(0,1fr)_3rem_3.5rem]' : 'grid-cols-[minmax(0,1fr)_3.5rem]'} ${index === 0 ? 'text-white' : 'text-[#1D1D1F] dark:text-[#F5F5F7]'}`}
              style={index === 0 ? { backgroundColor: accent } : undefined}
            >
              <div className="flex min-w-0 items-stretch gap-1.5">
                <span className="w-4 shrink-0 self-center text-center text-[10px] font-bold">{index + 1}</span>
                <span className="flex h-full shrink-0 items-end">
                  <PlayerAvatar
                    name={player.name}
                    imageUrl={profile?.card_image_url || profile?.image_url}
                    accentHex={accent}
                    size="sm"
                    bare
                    fallbackToPlayerPlaceholder
                  />
                </span>
                <span className="min-w-0 self-center text-[11px] font-semibold leading-tight">
                  <span className="block">{player.name}</span>
                  {player.recordLabel && <span className="block text-[9px] font-normal opacity-70">{player.recordLabel}</span>}
                </span>
              </div>
              {showAverage && (
                <span className="self-center text-right text-[10px] font-medium">
                  {player.dismissals > 0 ? (player.runs / player.dismissals).toFixed(1) : '—'}
                </span>
              )}
              <span className="self-center text-right font-display text-sm font-black">{getValue(player)}</span>
            </div>
          );
          return player.playerId ? (
            <Link key={player.key} to={`/players/${player.playerId}`} className="block hover:brightness-95 dark:hover:brightness-110">{row}</Link>
          ) : <div key={player.key}>{row}</div>;
        })}
        {players.length === 0 && <p className="px-2.5 py-3 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">No records available.</p>}
      </div>
      {(visibleCount > 5 || players.length > visibleCount) && (
        <div className="flex border-t border-black/[0.08] dark:border-white/[0.08]">
          {visibleCount > 5 && (
            <button
              type="button"
              onClick={() => setVisibleCount(5)}
              className="flex-1 px-2.5 py-2 text-xs font-semibold text-[#007AFF] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
            >
              View less
            </button>
          )}
          {visibleCount < players.length && (
            <button
              type="button"
              onClick={() => setVisibleCount((count) => count + 5)}
              className="flex-1 border-l border-black/[0.08] px-2.5 py-2 text-xs font-semibold text-[#007AFF] hover:bg-black/[0.03] dark:border-white/[0.08] dark:hover:bg-white/[0.04]"
            >
              View more
            </button>
          )}
        </div>
      )}
    </section>
  );
}

function SearchableYearSelect({
  value,
  options,
  onChange,
  label = 'Squad year',
}: {
  value: string;
  options: string[];
  onChange: (year: string) => void;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const filteredOptions = options.filter((option) =>
    option.toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <div className="relative w-full sm:w-56">
      <label className="mb-1.5 block text-[11px] font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
        {label}
      </label>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#86868B] pointer-events-none" />
        <input
          type="text"
          role="combobox"
          aria-label={`Search ${label.toLowerCase()}`}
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

type DetailTab = 'overview' | 'squad' | 'matchcards' | 'leaderboard';

export function TeamDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [selectedMatchCardYear, setSelectedMatchCardYear] = useState('');
  const {
    data: teams = [],
    isLoading: teamsLoading,
    isError: teamsError,
    error: teamsLoadError,
  } = useTeams(undefined, true);
  const { data: leagues = [] } = useLeagues(true);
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
  const playersById = useMemo(
    () => new Map(players.map((player) => [player.id, player])),
    [players]
  );
  const battingLeaderboards = useMemo(() => {
    const perInnings = (
      include: (innings: TeamLeaderboardPlayer['battingInnings'][number]) => boolean,
      compare: (a: TeamLeaderboardPlayer, b: TeamLeaderboardPlayer) => number
    ) => teamLeaderboardPlayers.flatMap((player) =>
      player.battingInnings.filter(include).map((innings) => ({
        ...player,
        key: `${player.key}:${innings.matchId}:${innings.inningsId}`,
        recordLabel: innings.date,
        runs: innings.runs,
        ballsFaced: innings.balls,
        highestRuns: innings.runs,
        highestNotOut: innings.isNotOut,
        fours: innings.fours,
        sixes: innings.sixes,
        fastestFiftyBalls: innings.runs >= 50 ? innings.balls : null,
        fastestHundredBalls: innings.runs >= 100 ? innings.balls : null,
      }))
    ).sort(compare);
    const byRuns = (a: TeamLeaderboardPlayer, b: TeamLeaderboardPlayer) =>
      b.runs - a.runs || a.name.localeCompare(b.name);
    const byAverage = (a: TeamLeaderboardPlayer, b: TeamLeaderboardPlayer) =>
      b.runs / b.dismissals - a.runs / a.dismissals || byRuns(a, b);
    const byHighestScore = (a: TeamLeaderboardPlayer, b: TeamLeaderboardPlayer) =>
      b.highestRuns - a.highestRuns || byRuns(a, b);
    const sorted = (
      test: (player: TeamLeaderboardPlayer) => boolean,
      compare: (a: TeamLeaderboardPlayer, b: TeamLeaderboardPlayer) => number
    ) => teamLeaderboardPlayers.filter(test).sort(compare);

    return [
      { title: 'Most Runs', players: perInnings((inn) => inn.runs > 0, byRuns), getValue: (p: TeamLeaderboardPlayer) => String(p.runs) },
      { title: 'Highest Average', players: sorted((p) => p.runs > 0 && p.dismissals > 0, byAverage), getValue: (p: TeamLeaderboardPlayer) => (p.runs / p.dismissals).toFixed(1) },
      { title: 'Highest Score', players: perInnings((inn) => inn.runs > 0, byHighestScore), getValue: (p: TeamLeaderboardPlayer) => `${p.highestRuns}${p.highestNotOut ? '*' : ''}` },
      { title: 'Most 100s', players: perInnings((inn) => inn.runs >= 100, byHighestScore), getValue: (p: TeamLeaderboardPlayer) => String(p.highestRuns) },
      { title: 'Most 50s', players: perInnings((inn) => inn.runs >= 50 && inn.runs < 100, byHighestScore), getValue: (p: TeamLeaderboardPlayer) => String(p.highestRuns) },
      { title: 'Fastest 50', players: perInnings((inn) => inn.runs >= 50 && inn.balls > 0, (a, b) => a.ballsFaced - b.ballsFaced || byRuns(a, b)), getValue: (p: TeamLeaderboardPlayer) => `${p.ballsFaced} balls` },
      { title: 'Fastest 100', players: perInnings((inn) => inn.runs >= 100 && inn.balls > 0, (a, b) => a.ballsFaced - b.ballsFaced || byRuns(a, b)), getValue: (p: TeamLeaderboardPlayer) => `${p.ballsFaced} balls` },
      { title: 'Most 4s', players: perInnings((inn) => inn.fours > 0, (a, b) => b.fours - a.fours || byRuns(a, b)), getValue: (p: TeamLeaderboardPlayer) => String(p.fours) },
      { title: 'Most 6s', players: perInnings((inn) => inn.sixes > 0, (a, b) => b.sixes - a.sixes || byRuns(a, b)), getValue: (p: TeamLeaderboardPlayer) => String(p.sixes) },
    ];
  }, [teamLeaderboardPlayers]);
  const bowlingLeaderboards = useMemo(() => {
    const perSpell = (
      include: (innings: TeamLeaderboardPlayer['bowlingInnings'][number]) => boolean,
      compare: (a: TeamLeaderboardPlayer, b: TeamLeaderboardPlayer) => number
    ) => teamLeaderboardPlayers.flatMap((player) =>
      player.bowlingInnings.filter(include).map((innings) => ({
        ...player,
        key: `${player.key}:${innings.matchId}:${innings.inningsId}`,
        recordLabel: innings.date,
        wickets: innings.wickets,
        runsConceded: innings.runsConceded,
        ballsBowled: innings.balls,
        bestBowlingWickets: innings.wickets,
        bestBowlingRuns: innings.runsConceded,
        bestBowlingOvers: innings.overs,
      }))
    ).sort(compare);
    const byWickets = (a: TeamLeaderboardPlayer, b: TeamLeaderboardPlayer) =>
      b.wickets - a.wickets || a.runsConceded - b.runsConceded || a.name.localeCompare(b.name);
    const byAverage = (a: TeamLeaderboardPlayer, b: TeamLeaderboardPlayer) =>
      a.runsConceded / a.wickets - b.runsConceded / b.wickets || byWickets(a, b);
    const byEconomy = (a: TeamLeaderboardPlayer, b: TeamLeaderboardPlayer) =>
      (a.runsConceded * 6) / a.ballsBowled - (b.runsConceded * 6) / b.ballsBowled || byWickets(a, b);
    const byStrikeRate = (a: TeamLeaderboardPlayer, b: TeamLeaderboardPlayer) =>
      a.ballsBowled / a.wickets - b.ballsBowled / b.wickets || byWickets(a, b);
    return [
      { title: 'Most Wickets', players: perSpell((inn) => inn.wickets > 0, byWickets), getValue: (p: TeamLeaderboardPlayer) => String(p.wickets) },
      { title: 'Best Bowling', players: perSpell((inn) => inn.wickets > 0, (a, b) => b.bestBowlingWickets - a.bestBowlingWickets || a.bestBowlingRuns - b.bestBowlingRuns), getValue: (p: TeamLeaderboardPlayer) => `${p.bestBowlingWickets}/${p.bestBowlingRuns}` },
      { title: 'Best Average', players: perSpell((inn) => inn.wickets > 0, byAverage), getValue: (p: TeamLeaderboardPlayer) => (p.runsConceded / p.wickets).toFixed(2) },
      { title: 'Best Economy', players: perSpell((inn) => inn.balls > 0, byEconomy), getValue: (p: TeamLeaderboardPlayer) => ((p.runsConceded * 6) / p.ballsBowled).toFixed(2) },
      { title: 'Best Strike Rate', players: perSpell((inn) => inn.wickets > 0, byStrikeRate), getValue: (p: TeamLeaderboardPlayer) => (p.ballsBowled / p.wickets).toFixed(1) },
    ];
  }, [teamLeaderboardPlayers]);
  const roster =
    displaySquadYear === CURRENT_SQUAD ? currentRoster : historicalRoster;
  const rosterGroups = ROLES_ORDER.map((role) => ({
    role,
    players: roster.filter((player) => player.role === role),
  })).filter((group) => group.players.length > 0);
  const accent = team?.color_hex && /^#[\da-f]{6}$/i.test(team.color_hex)
    ? team.color_hex
    : '#2563EB';
  const leagueTeams = useMemo(
    () => teams.filter((t) => t.league_id === team?.league_id && t.id !== team?.id),
    [teams, team]
  );
  const matchCardsByYear = useMemo(() => {
    if (!team) return [];
    const groups = new Map<string, CricketMatch[]>();
    for (const match of allMatches.filter((item) => isTeamInMatch(item, team))) {
      const year = getMatchYear(match) || 'Unknown year';
      const group = groups.get(year) ?? [];
      group.push(match);
      groups.set(year, group);
    }
    return [...groups.entries()]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([year, matches]) => [
        year,
        matches.sort((a, b) => b.match_date.localeCompare(a.match_date)),
      ] as const);
  }, [allMatches, team]);
  const matchCardYearOptions = useMemo(
    () => matchCardsByYear.map(([year]) => year),
    [matchCardsByYear]
  );
  const displayedMatchCardYear = matchCardYearOptions.includes(selectedMatchCardYear)
    ? selectedMatchCardYear
    : matchCardYearOptions[0] ?? '';
  const visibleMatchCardsByYear = useMemo(
    () => {
      return displayedMatchCardYear
        ? matchCardsByYear.filter(([matchYear]) => matchYear === displayedMatchCardYear)
        : [];
    },
    [matchCardsByYear, displayedMatchCardYear]
  );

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

  const TABS: { id: DetailTab; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'squad', label: 'Squad' },
    { id: 'matchcards', label: 'Matchcards' },
    { id: 'leaderboard', label: 'Leaderboard' },
  ];

  return (
    <main className="max-w-7xl mx-auto">
      {/* League teams strip */}
      <div className="px-4 sm:px-6 py-2 overflow-x-auto">
        <div className="flex items-center gap-1 min-w-max">
          <Link to="/teams" className="mr-2 shrink-0">
            <ArrowLeft className="w-4 h-4 text-[#6E6E73]" />
          </Link>
          {/* Current team */}
          <div className="flex flex-col items-center gap-1 px-2 py-1 rounded-lg">
            <div className="w-9 h-9 flex items-center justify-center overflow-hidden">
              {team.logo_url
                ? <img src={team.logo_url} alt={team.name} className="w-full h-full object-contain" />
                : <span className="text-[10px] font-bold" style={{ color: accent }}>{team.short_code}</span>}
            </div>
          </div>
          {leagueTeams.map((lt) => {
            const ltColor = lt.color_hex?.startsWith('#') ? lt.color_hex : `#${lt.color_hex ?? '888'}`;
            return (
              <Link key={lt.id} to={`/teams/${lt.id}`} className="flex flex-col items-center gap-1 px-2 py-1 rounded-lg">
                <div className="w-9 h-9 flex items-center justify-center overflow-hidden">
                  {lt.logo_url
                    ? <img src={lt.logo_url} alt={lt.name} className="w-full h-full object-contain" />
                    : <span className="text-[10px] font-bold" style={{ color: ltColor }}>{lt.short_code}</span>}
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Hero banner */}
      <div
        className="relative overflow-hidden"
        style={{ backgroundColor: accent, minHeight: '160px' }}
      >
        {/* Sunburst */}
        <div className="absolute inset-0" style={{ background: `repeating-conic-gradient(from 0deg at 50% 50%, rgba(255,255,255,0.08) 0deg 9deg, transparent 9deg 18deg)` }} />
        <div className="absolute inset-0" style={{ background: `radial-gradient(ellipse at 70% 30%, rgba(255,255,255,0.18) 0%, transparent 55%)` }} />
        <div className="relative z-10 flex flex-col items-center justify-center py-5 px-4 text-center gap-2">
          <div className="w-16 h-16 sm:w-20 sm:h-20 flex items-center justify-center overflow-hidden">
            {team.logo_url
              ? <img src={team.logo_url} alt={team.name} className="w-full h-full object-contain drop-shadow-lg" />
              : <span className="text-2xl font-bold text-white">{team.short_code}</span>}
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-white drop-shadow">
            {team.name}
          </h1>
          {careerStats && careerStats.titleYears.length > 0 && (
            <div className="flex items-center gap-2 text-white/90 text-xs font-medium">
              <span>🏆</span>
              <span>{careerStats.titleYears.join(', ')}</span>
            </div>
          )}
        </div>
      </div>

      {/* Tab bar */}
      <div className="overflow-x-auto bg-white dark:bg-[#1C1C21] border-b border-black/[0.06] dark:border-white/[0.08] px-4 sm:px-6">
        <div className="flex w-max min-w-full gap-0">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 px-3 py-3 text-xs font-semibold border-b-2 transition-colors sm:px-4 sm:text-sm ${
                activeTab === tab.id
                  ? 'border-[#E03A3A] text-[#1D1D1F] dark:text-[#F5F5F7]'
                  : 'border-transparent text-[#6E6E73] dark:text-[#A1A1AA]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab content */}
      <div className="px-4 sm:px-6 py-6 space-y-6">

        {/* Overview tab */}
        {activeTab === 'overview' && (
          <section className="space-y-3">
            <h2 className="font-display text-lg font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">Team Stats</h2>
            {matchesError ? (
              <div className="apple-card rounded-2xl bg-white dark:bg-[#1C1C21] p-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
                  Could not load team results: {matchesLoadError instanceof Error ? matchesLoadError.message : 'Unexpected match data error'}
                </p>
                <button type="button" onClick={() => void refetchMatches()} className="apple-btn-secondary px-3 py-1.5 text-xs">Retry</button>
              </div>
            ) : matchesLoading || !careerStats ? (
              <div className="apple-card rounded-2xl bg-white dark:bg-[#1C1C21] p-5 text-sm text-[#6E6E73] dark:text-[#A1A1AA]">Loading team stats…</div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
                {[
                  { label: 'Matches', value: String(careerStats.matches) },
                  { label: 'Wins', value: String(careerStats.wins) },
                  { label: 'Losses', value: String(careerStats.losses) },
                  { label: 'Win %', value: `${careerStats.winPercentage}%` },
                  { label: 'Titles', value: String(careerStats.titles) },
                  { label: 'Title years', value: careerStats.titleYears.join(' · ') || '—', title: careerStats.titleYears.join(', ') },
                  { label: 'Times qualified', value: String(careerStats.qualifications) },
                  { label: 'Finals played', value: String(careerStats.finalsPlayed) },
                ].map((stat) => (
                  <div key={stat.label} title={stat.title} className="apple-card min-w-0 rounded-xl bg-white dark:bg-[#1C1C21] px-3 py-3 sm:px-4 sm:py-4">
                    <div className="text-[11px] sm:text-xs font-medium text-[#6E6E73] dark:text-[#A1A1AA]">{stat.label}</div>
                    <div className="mt-1 truncate font-display text-lg sm:text-xl font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">{stat.value}</div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Squad tab */}
        {activeTab === 'squad' && (
          <section className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">Squad</h2>
                <p className="mt-1 text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
                  {displaySquadYear === CURRENT_SQUAD
                    ? `Active players assigned to ${team.short_code}.`
                    : `Players who represented ${team.short_code} in ${displaySquadYear}.`}
                </p>
              </div>
              <div className="flex w-full flex-col gap-1 sm:w-auto sm:items-end">
                <SearchableYearSelect value={displaySquadYear} options={yearOptions} onChange={setSelectedSquadYear} />
              </div>
            </div>
            {activityError && (
              <p role="status" className="text-xs text-amber-700 dark:text-amber-400">
                Historical squad years are unavailable:{' '}
                {activityLoadError instanceof Error ? activityLoadError.message : 'match history could not be loaded'}
              </p>
            )}
            {roster.length === 0 ? (
              <div className="apple-card rounded-2xl bg-white dark:bg-[#1C1C21] p-8 text-center space-y-3">
                <Users className="mx-auto w-8 h-8 text-[#86868B]" />
                <h3 className="font-display text-lg font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  {displaySquadYear === CURRENT_SQUAD ? 'No active players assigned' : `No squad records for ${displaySquadYear}`}
                </h3>
                <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
                  {displaySquadYear === CURRENT_SQUAD
                    ? 'The squad will appear here when players are assigned to this team.'
                    : 'No linked player match appearances were found for this team and year.'}
                </p>
                <Link to="/players" className="inline-flex items-center gap-2 text-sm font-semibold text-[#007AFF] dark:text-[#64B5F6]">
                  Browse players <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            ) : (
              <div className="space-y-5">
                {rosterGroups.map((group) => (
                  <section key={group.role} className="space-y-2">
                    <h3 className="font-display text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {ROLE_META[group.role].fullName}
                    </h3>
                    <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 sm:gap-2 lg:grid-cols-6">
                      {group.players.map((player) => (
                        <Link
                          key={player.id}
                          to={`/players/${player.id}`}
                          className="rounded-md overflow-hidden shadow-sm bg-white dark:bg-[#1C1C21]"
                        >
                    {/* Card image area with sunburst */}
                    <div
                      className="relative overflow-hidden"
                      style={{
                        backgroundColor: accent,
                        background: `repeating-conic-gradient(from 0deg at 50% 50%, rgba(255,255,255,0.12) 0deg 9deg, transparent 9deg 18deg), ${accent}`,
                        height: '76px',
                      }}
                    >
                      {/* Overseas icon top-right */}
                      {player.is_overseas && (
                        <span className="absolute top-2 right-2 z-10 text-sm">✈️</span>
                      )}
                      {/* Player image */}
                      <img
                        src={player.card_image_url || player.image_url || DEFAULT_PLAYER_CARD_IMAGE}
                        alt={player.name}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const image = e.currentTarget;
                          if (image.dataset.usingFallback === 'true') {
                            image.style.display = 'none';
                            return;
                          }
                          image.dataset.usingFallback = 'true';
                          image.src = DEFAULT_PLAYER_CARD_IMAGE;
                        }}
                        className="absolute bottom-0 left-1/2 -translate-x-1/2 h-full object-contain object-bottom"
                      />
                    </div>
                    {/* Name + role */}
                    <div className="px-1.5 py-1">
                      <div className="break-words text-[10px] font-bold leading-tight text-[#1D1D1F] dark:text-[#F5F5F7]">{player.name}</div>
                      <div className="truncate text-[9px] leading-tight text-[#6E6E73] dark:text-[#A1A1AA]">{ROLE_META[player.role].fullName}</div>
                    </div>
                        </Link>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Leaderboard tab */}
        {activeTab === 'matchcards' && (
          <section className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">Matches by year</h2>
                <p className="mt-1 text-sm text-[#6E6E73] dark:text-[#A1A1AA]">Match results for {team.name}, grouped by season year.</p>
              </div>
              <SearchableYearSelect
                value={displayedMatchCardYear}
                options={matchCardYearOptions}
                onChange={setSelectedMatchCardYear}
                label="Match year"
              />
            </div>
            {matchesError ? (
              <div className="apple-card rounded-2xl bg-white dark:bg-[#1C1C21] p-4 text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
                Could not load matchcards: {matchesLoadError instanceof Error ? matchesLoadError.message : 'Unexpected match data error'}
              </div>
            ) : matchesLoading ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {[0, 1, 2].map((item) => <div key={item} className="apple-card h-44 animate-pulse rounded-xl bg-white dark:bg-[#1C1C21]" />)}
              </div>
            ) : matchCardsByYear.length === 0 ? (
              <div className="apple-card rounded-xl bg-white p-5 text-sm text-[#6E6E73] dark:bg-[#1C1C21] dark:text-[#A1A1AA]">No matchcards are available for this team.</div>
            ) : (
              visibleMatchCardsByYear.map(([year, matches]) => (
                <section key={year} className="space-y-2">
                  <h3 className="font-display text-base font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">{year}</h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {matches.map((match) => <MatchResultCard key={match.id} match={match} />)}
                  </div>
                </section>
              ))
            )}
          </section>
        )}

        {/* Leaderboard tab */}
        {activeTab === 'leaderboard' && (
          <section className="space-y-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">Team Leaderboard</h2>
              <p className="mt-1 text-sm text-[#6E6E73] dark:text-[#A1A1AA]">All-time records from completed matches across every season.</p>
            </div>
            {matchesError ? (
              <div className="apple-card rounded-2xl bg-white dark:bg-[#1C1C21] p-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">Team leaderboard match history is unavailable.</p>
                <button type="button" onClick={() => void refetchMatches()} className="apple-btn-secondary px-3 py-1.5 text-xs">Retry</button>
              </div>
            ) : leaderboardError ? (
              <div className="apple-card rounded-2xl bg-white dark:bg-[#1C1C21] p-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
                  Could not load team leaderboard:{' '}
                  {leaderboardLoadError instanceof Error ? leaderboardLoadError.message : 'Unexpected scorecard data error'}
                </p>
                <button type="button" onClick={() => void refetchLeaderboard()} className="apple-btn-secondary px-3 py-1.5 text-xs">Retry</button>
              </div>
            ) : leaderboardLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                {[...Array(6)].map((_, index) => (
                  <div key={index} className="apple-card h-52 rounded-2xl bg-white dark:bg-[#1C1C21] animate-pulse" />
                ))}
              </div>
            ) : leaderboardMatchIds.length === 0 ? (
              <div className="apple-card rounded-2xl bg-white dark:bg-[#1C1C21] p-6 text-center text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
                No completed matches are available for this leaderboard.
              </div>
            ) : (
              <div className="space-y-5">
                <section className="space-y-2">
                  <h3 className="font-display text-base font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">Batting</h3>
                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                    {battingLeaderboards.map((leaderboard) => (
                      <BattingLeaderboardTable
                        key={leaderboard.title}
                        title={leaderboard.title}
                        players={leaderboard.players}
                        getValue={leaderboard.getValue}
                        playerById={playersById}
                        accent={accent}
                        showAverage={'showAverage' in leaderboard && Boolean(leaderboard.showAverage)}
                      />
                    ))}
                  </div>
                </section>
                <section className="space-y-2">
                  <h3 className="font-display text-base font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">Bowling</h3>
                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                    {bowlingLeaderboards.map((leaderboard) => (
                      <BattingLeaderboardTable
                        key={leaderboard.title}
                        title={leaderboard.title}
                        players={leaderboard.players}
                        getValue={leaderboard.getValue}
                        playerById={playersById}
                        accent={accent}
                      />
                    ))}
                  </div>
                </section>
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
