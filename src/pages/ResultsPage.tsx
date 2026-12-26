import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Calendar,
  MapPin,
  Search,
  Trophy,
} from 'lucide-react';
import { SeasonLeaderboards } from '../components/results/SeasonLeaderboards';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { useAllMatchesForResults } from '../hooks/useMatchQueries';
import { useLeagues, usePlayers } from '../hooks/useQueries';
import { sanitizeUrl } from '../lib/constants';
import { oversToBalls } from '../lib/scorecardParsers';
import {
  buildResultsUrl,
  getCompetitionDisplayFormat,
  getDisplayCompetitionName,
  getMatchDisplayFormat,
  getMatchLeagueInfo,
  type MatchLeagueInfo,
} from '../lib/resultsLeague';
import type { CricketFormat, CricketMatch, MatchStatus } from '../types/database';

function getMatchYear(m: CricketMatch): string {
  const fromDate = (m.match_date ?? '').match(/^(\d{4})/);
  if (fromDate) return fromDate[1];
  const fromSeason = (m.season ?? '').match(/(\d{4})/);
  return fromSeason ? fromSeason[1] : 'Unknown';
}

function formatShortDate(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const d = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

function formatFullDate(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const d = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

interface ResultsTeamMeta {
  logoUrl: string | null;
  shortCode: string;
  colorHex: string;
}

function normalizeTeamName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function getTeamDisplayCode(name: string, meta?: ResultsTeamMeta): string {
  const shortCode = meta?.shortCode.trim();
  if (shortCode) return shortCode;
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
}

function teamMatchesWinner(
  winner: string,
  teamName: string,
  team: CricketMatch['home_team']
): boolean {
  const normalizedWinner = normalizeTeamName(winner);
  return [teamName, team?.name, team?.short_code].some(
    (candidate) => Boolean(candidate?.trim()) && normalizeTeamName(candidate ?? '') === normalizedWinner
  );
}

function getMatchWinnerName(match: CricketMatch): string | null {
  const winner = match.winning_team?.trim();
  if (!winner) return null;
  if (teamMatchesWinner(winner, match.home_team_name, match.home_team)) {
    return match.home_team?.name?.trim() || match.home_team_name.trim();
  }
  if (teamMatchesWinner(winner, match.away_team_name, match.away_team)) {
    return match.away_team?.name?.trim() || match.away_team_name.trim();
  }
  return winner;
}

function TeamMark({ name, meta }: { name: string; meta?: ResultsTeamMeta }) {
  if (meta?.logoUrl) {
    return (
      <img
        src={meta.logoUrl}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="w-4 h-4 object-contain shrink-0"
      />
    );
  }

  const initials = meta?.shortCode
    ? meta.shortCode.slice(0, 2).toUpperCase()
    : name
        .split(/\s+/)
        .filter(Boolean)
        .map((part) => part[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();

  return (
    <span
      aria-hidden="true"
      className="w-4 h-4 rounded flex items-center justify-center text-[7px] font-bold text-white shrink-0"
      style={{ backgroundColor: meta?.colorHex || '#475569' }}
    >
      {initials}
    </span>
  );
}

function buildTeamMetaByName(matches: CricketMatch[]): Map<string, ResultsTeamMeta> {
  const map = new Map<string, ResultsTeamMeta>();
  const register = (name: string, team: CricketMatch['home_team']) => {
    const key = normalizeTeamName(name);
    if (!key) return;
    const existing = map.get(key);
    map.set(key, {
      logoUrl: existing?.logoUrl || sanitizeUrl(team?.logo_url),
      shortCode: existing?.shortCode || team?.short_code?.trim() || '',
      colorHex: existing?.colorHex || team?.color_hex?.trim() || '',
    });
  };

  for (const match of matches) {
    register(match.home_team_name, match.home_team);
    register(match.away_team_name, match.away_team);
    if (match.home_team) register(match.home_team.name, match.home_team);
    if (match.away_team) register(match.away_team.name, match.away_team);
  }

  return map;
}

function getQualifiedTeamNames(matches: CricketMatch[]): string[] {
  const standings = new Map<
    string,
    { name: string; played: number; wins: number; losses: number }
  >();
  const ensureTeam = (name: string) => {
    const clean = name.trim();
    const key = normalizeTeamName(clean);
    if (!key) return null;
    let team = standings.get(key);
    if (!team) {
      team = { name: clean, played: 0, wins: 0, losses: 0 };
      standings.set(key, team);
    }
    return team;
  };

  for (const match of matches) {
    const home = ensureTeam(match.home_team_name);
    const away = ensureTeam(match.away_team_name);
    if (match.status !== 'Completed') continue;
    if (home) home.played += 1;
    if (away) away.played += 1;

    const winner = match.winning_team?.trim() ?? '';
    if (winner && home && teamMatchesWinner(winner, match.home_team_name, match.home_team)) {
      home.wins += 1;
      if (away) away.losses += 1;
    } else if (winner && away && teamMatchesWinner(winner, match.away_team_name, match.away_team)) {
      away.wins += 1;
      if (home) home.losses += 1;
    }
  }

  return [...standings.values()]
    .filter((team) => team.played > 0)
    .sort((a, b) => b.wins - a.wins || a.losses - b.losses || a.name.localeCompare(b.name))
    .slice(0, 4)
    .map((team) => team.name);
}

function getFinalMatchWinner(matches: CricketMatch[]): string | null {
  const finalMatches = matches
    .filter(
      (match) =>
        match.status === 'Completed' &&
        Boolean(match.winning_team?.trim()) &&
        /\bfinals?\b/i.test(`${match.match_number} ${match.title}`)
    )
    .sort((a, b) => (a.match_date ?? '').localeCompare(b.match_date ?? ''));
  const finalMatch = finalMatches[finalMatches.length - 1];
  return finalMatch ? getMatchWinnerName(finalMatch) : null;
}

interface YearLeagueBucket {
  info: MatchLeagueInfo;
  matches: CricketMatch[];
  completedCount: number;
  formats: string[];
  firstDate: string | null;
  lastDate: string | null;
}

interface YearSummary {
  year: string;
  matches: CricketMatch[];
  leagues: YearLeagueBucket[];
  completedCount: number;
  formats: string[];
  tournaments: string[];
  firstDate: string | null;
  lastDate: string | null;
  topTeam: { name: string; wins: number } | null;
}

export function ResultsPage() {
  const { year } = useParams<{ year?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { data: matches = [], isLoading, error } = useAllMatchesForResults();
  const { data: dbLeagues = [] } = useLeagues(false);
  const { data: players = [] } = usePlayers(undefined, false);

  const [search, setSearch] = useState('');
  const [formatFilter, setFormatFilter] = useState<CricketFormat | ''>('');
  const [teamFilter, setTeamFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<MatchStatus | ''>('');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [visibleLimit, setVisibleLimit] = useState(50);

  const yearSummaries = useMemo<YearSummary[]>(() => {
    const groups = new Map<string, CricketMatch[]>();
    for (const m of matches) {
      const yr = getMatchYear(m);
      const list = groups.get(yr) ?? [];
      list.push(m);
      groups.set(yr, list);
    }

    return [...groups.entries()]
      .map(([yr, list]) => {
        const sortedDates = list
          .map((m) => m.match_date)
          .filter((d): d is string => Boolean(d))
          .sort();
        const formats = [...new Set(list.map((m) => getMatchDisplayFormat(m)).filter(Boolean))];
        const tournaments = [
          ...new Set(
            list
              .map((m) => getDisplayCompetitionName(m.tournament?.name || m.series_name || ''))
              .filter(Boolean)
          ),
        ];
        const wins = new Map<string, number>();
        let completedCount = 0;
        for (const m of list) {
          if (m.status === 'Completed') completedCount += 1;
          const winner = getMatchWinnerName(m);
          if (winner) wins.set(winner, (wins.get(winner) ?? 0) + 1);
        }
        const topEntry = [...wins.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;

        const leagueMap = new Map<string, { info: MatchLeagueInfo; matches: CricketMatch[] }>();
        for (const m of list) {
          const info = getMatchLeagueInfo(m);
          const existing = leagueMap.get(info.key);
          if (existing) {
            existing.matches.push(m);
          } else {
            leagueMap.set(info.key, { info, matches: [m] });
          }
        }
        const leagues: YearLeagueBucket[] = [...leagueMap.values()]
          .map(({ info, matches: lMatches }) => {
            const lDates = lMatches
              .map((m) => m.match_date)
              .filter((d): d is string => Boolean(d))
              .sort();
            return {
              info,
              matches: lMatches,
              completedCount: lMatches.filter((m) => m.status === 'Completed').length,
              formats: [...new Set(lMatches.map((m) => getMatchDisplayFormat(m)).filter(Boolean))],
              firstDate: lDates[0] ?? null,
              lastDate: lDates[lDates.length - 1] ?? null,
            };
          })
          .sort((a, b) => b.matches.length - a.matches.length || a.info.label.localeCompare(b.info.label));

        return {
          year: yr,
          matches: list,
          leagues,
          completedCount,
          formats,
          tournaments,
          firstDate: sortedDates[0] ?? null,
          lastDate: sortedDates[sortedDates.length - 1] ?? null,
          topTeam: topEntry ? { name: topEntry[0], wins: topEntry[1] } : null,
        };
      })
      .sort((a, b) => {
        if (a.year === 'Unknown') return 1;
        if (b.year === 'Unknown') return -1;
        return b.year.localeCompare(a.year);
      });
  }, [matches]);

  const requestedLeagueKey = (searchParams.get('league') ?? '').trim().toLowerCase();

  const leagueLogosByKey = useMemo(() => {
    const map = new Map<string, string>();
    for (const lg of dbLeagues) {
      const logo = sanitizeUrl(lg.logo_url);
      if (!logo) continue;
      const codeKey = lg.code.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      const nameKey = lg.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      if (codeKey) map.set(codeKey, logo);
      if (nameKey) map.set(nameKey, logo);
    }
    return map;
  }, [dbLeagues]);

  const overviewLeagues = useMemo(() => {
    const map = new Map<string, { info: MatchLeagueInfo; matches: CricketMatch[]; completedCount: number }>();
    for (const m of matches) {
      const info = getMatchLeagueInfo(m);
      let entry = map.get(info.key);
      if (!entry) {
        entry = { info, matches: [], completedCount: 0 };
        map.set(info.key, entry);
      }
      entry.matches.push(m);
      if (m.status === 'Completed') entry.completedCount += 1;
    }
    return [...map.values()].sort(
      (a, b) => b.matches.length - a.matches.length || a.info.label.localeCompare(b.info.label)
    );
  }, [matches]);

  const activeOverviewLeague = useMemo(() => {
    if (overviewLeagues.length === 0) return null;
    if (requestedLeagueKey) {
      const exact = overviewLeagues.find((l) => l.info.key === requestedLeagueKey);
      if (exact) return exact;
      const byCodeOrLabel = overviewLeagues.find(
        (l) =>
          l.info.shortCode.toLowerCase() === requestedLeagueKey ||
          l.info.label.toLowerCase() === requestedLeagueKey
      );
      if (byCodeOrLabel) return byCodeOrLabel;
    }
    return overviewLeagues[0];
  }, [overviewLeagues, requestedLeagueKey]);

  const overviewYearSummaries = useMemo(() => {
    if (!activeOverviewLeague) return [];
    const groups = new Map<string, CricketMatch[]>();
    for (const m of activeOverviewLeague.matches) {
      const yr = getMatchYear(m);
      const list = groups.get(yr) ?? [];
      list.push(m);
      groups.set(yr, list);
    }
    return [...groups.entries()]
      .map(([yr, list]) => {
        const sortedDates = list
          .map((m) => m.match_date)
          .filter((d): d is string => Boolean(d))
          .sort();
        const formats = [...new Set(list.map((m) => getMatchDisplayFormat(m)).filter(Boolean))];
        const wins = new Map<string, number>();
        let completedCount = 0;
        for (const m of list) {
          if (m.status === 'Completed') completedCount += 1;
          const winner = getMatchWinnerName(m);
          if (winner) wins.set(winner, (wins.get(winner) ?? 0) + 1);
        }
        const topEntry = [...wins.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;
        return {
          year: yr,
          matches: list,
          completedCount,
          formats,
          firstDate: sortedDates[0] ?? null,
          lastDate: sortedDates[sortedDates.length - 1] ?? null,
          topTeam: topEntry ? { name: topEntry[0], wins: topEntry[1] } : null,
          winner: getFinalMatchWinner(list),
          qualifiedTeams: getQualifiedTeamNames(list),
          teamMetaByName: buildTeamMetaByName(list),
        };
      })
      .sort((a, b) => {
        if (a.year === 'Unknown') return 1;
        if (b.year === 'Unknown') return -1;
        return b.year.localeCompare(a.year);
      });
  }, [activeOverviewLeague]);

  const activeYearSummary = useMemo(
    () => (year ? yearSummaries.find((s) => s.year === year) ?? null : null),
    [year, yearSummaries]
  );

  const activeLeague = useMemo<YearLeagueBucket | null>(() => {
    if (!activeYearSummary || activeYearSummary.leagues.length === 0) return null;
    if (requestedLeagueKey) {
      const exact = activeYearSummary.leagues.find((l) => l.info.key === requestedLeagueKey);
      if (exact) return exact;
      const byCodeOrLabel = activeYearSummary.leagues.find(
        (l) =>
          l.info.shortCode.toLowerCase() === requestedLeagueKey ||
          l.info.label.toLowerCase() === requestedLeagueKey
      );
      if (byCodeOrLabel) return byCodeOrLabel;
    }
    return activeYearSummary.leagues[0];
  }, [activeYearSummary, requestedLeagueKey]);

  const teamMetaByName = useMemo(
    () => buildTeamMetaByName(activeLeague?.matches ?? []),
    [activeLeague]
  );

  const playersByName = useMemo(() => {
    const map = new Map<string, (typeof players)[number]>();
    for (const player of players) {
      const key = player.name.trim().toLowerCase().replace(/\s+/g, ' ');
      if (key && !map.has(key)) map.set(key, player);
    }
    return map;
  }, [players]);

  const yearAnalytics = useMemo(() => {
    if (!activeLeague) return null;
    const list = activeLeague.matches;

    const winsMap = new Map<
      string,
      {
        played: number;
        wins: number;
        losses: number;
        runsFor: number;
        ballsFaced: number;
        runsAgainst: number;
        ballsBowled: number;
      }
    >();
    const ensureTeam = (name: string) => {
      const clean = name.trim();
      if (!clean) return null;
      let rec = winsMap.get(clean);
      if (!rec) {
        rec = {
          played: 0,
          wins: 0,
          losses: 0,
          runsFor: 0,
          ballsFaced: 0,
          runsAgainst: 0,
          ballsBowled: 0,
        };
        winsMap.set(clean, rec);
      }
      return rec;
    };

    const potmMap = new Map<
      string,
      { count: number; teams: Map<string, number> }
    >();
    let firstInnSum = 0;
    let firstInnCount = 0;
    let decidedLimitedOversMatches = 0;
    let battingFirstWins = 0;
    let chasingWins = 0;
    let winningFirstInnSum = 0;
    let winningFirstInnCount = 0;
    let highestSuccessfulChase: number | null = null;
    let lowestSuccessfulDefense: number | null = null;
    let batterRunsFromScorecards = 0;
    let teamRunsFromScorecards = 0;
    let highestTotal: {
      runs: number;
      wickets: number;
      overs: string;
      team: string;
      matchId: string;
      opponent: string;
    } | null = null;

    for (const m of list) {
      const home = ensureTeam(m.home_team_name);
      const away = ensureTeam(m.away_team_name);
      if (m.status === 'Completed') {
        if (home) home.played += 1;
        if (away) away.played += 1;
        for (const inn of m.innings ?? []) {
          if (inn.super_over) continue;
          const balls = oversToBalls(inn.overs);
          const battingTeam = ensureTeam(inn.batting_team_name);
          const bowlingTeam = ensureTeam(inn.bowling_team_name);
          if (battingTeam) {
            battingTeam.runsFor += inn.total_runs;
            battingTeam.ballsFaced += balls;
          }
          if (bowlingTeam) {
            bowlingTeam.runsAgainst += inn.total_runs;
            bowlingTeam.ballsBowled += balls;
          }
          if ((inn.batting ?? []).length > 0) {
            batterRunsFromScorecards += (inn.batting ?? [])
              .filter((entry) => !entry.did_not_bat)
              .reduce((sum, entry) => sum + entry.runs, 0);
            teamRunsFromScorecards += inn.total_runs;
          }
        }
        const winner = m.winning_team?.trim() ?? '';
        if (winner && home && teamMatchesWinner(winner, m.home_team_name, m.home_team)) {
          home.wins += 1;
          if (away) away.losses += 1;
        } else if (winner && away && teamMatchesWinner(winner, m.away_team_name, m.away_team)) {
          away.wins += 1;
          if (home) home.losses += 1;
        }
      }

      const potm = m.player_of_match_name?.trim();
      if (potm) {
        const potmRecord = potmMap.get(potm) ?? { count: 0, teams: new Map<string, number>() };
        potmRecord.count += 1;

        let potmTeamName = '';
        const potmId = m.player_of_match_player_id;
        for (const innings of m.innings ?? []) {
          const inBatting = (innings.batting ?? []).some(
            (entry) =>
              (potmId && entry.player_id === potmId) ||
              entry.player_name.trim().toLowerCase() === potm.toLowerCase()
          );
          if (inBatting) {
            potmTeamName = innings.batting_team_name.trim();
            break;
          }
          const inBowling = (innings.bowling ?? []).some(
            (entry) =>
              (potmId && entry.player_id === potmId) ||
              entry.player_name.trim().toLowerCase() === potm.toLowerCase()
          );
          if (inBowling) {
            potmTeamName = innings.bowling_team_name.trim();
            break;
          }
        }

        if (potmTeamName) {
          potmRecord.teams.set(
            potmTeamName,
            (potmRecord.teams.get(potmTeamName) ?? 0) + 1
          );
        }
        potmMap.set(potm, potmRecord);
      }

      const sortedInnings = [...(m.innings ?? [])].sort(
        (a, b) => a.innings_number - b.innings_number
      );
      const regularInnings = sortedInnings.filter((inn) => !inn.super_over);
      if (regularInnings[0] && regularInnings[0].total_runs > 0) {
        firstInnSum += regularInnings[0].total_runs;
        firstInnCount += 1;
      }
      for (const inn of regularInnings) {
        if (!highestTotal || inn.total_runs > highestTotal.runs) {
          highestTotal = {
            runs: inn.total_runs,
            wickets: inn.total_wickets,
            overs: inn.overs,
            team: inn.batting_team_name,
            opponent: inn.bowling_team_name,
            matchId: m.id,
          };
        }
      }

      const winner = m.winning_team?.trim() ?? '';
      if (
        m.status === 'Completed' &&
        winner &&
        m.format.toLowerCase() !== 'test' &&
        !sortedInnings.some((inn) => inn.super_over) &&
        regularInnings.length === 2
      ) {
        const [firstInnings, secondInnings] = regularInnings;
        if (
          teamMatchesWinner(winner, firstInnings.batting_team_name, null)
        ) {
          decidedLimitedOversMatches += 1;
          battingFirstWins += 1;
          winningFirstInnSum += firstInnings.total_runs;
          winningFirstInnCount += 1;
          lowestSuccessfulDefense =
            lowestSuccessfulDefense === null
              ? firstInnings.total_runs
              : Math.min(lowestSuccessfulDefense, firstInnings.total_runs);
        } else if (
          teamMatchesWinner(winner, secondInnings.batting_team_name, null)
        ) {
          decidedLimitedOversMatches += 1;
          chasingWins += 1;
          highestSuccessfulChase =
            highestSuccessfulChase === null
              ? secondInnings.total_runs
              : Math.max(highestSuccessfulChase, secondInnings.total_runs);
        }
      }
    }

    const teamStandings = [...winsMap.entries()]
      .map(([name, rec]) => {
        const runRateFor =
          rec.ballsFaced > 0 ? rec.runsFor / (rec.ballsFaced / 6) : null;
        const runRateAgainst =
          rec.ballsBowled > 0 ? rec.runsAgainst / (rec.ballsBowled / 6) : null;
        const netRunRate =
          runRateFor !== null && runRateAgainst !== null
            ? Number((runRateFor - runRateAgainst).toFixed(3))
            : null;
        return { name, ...rec, netRunRate };
      })
      .sort((a, b) => b.wins - a.wins || a.losses - b.losses || a.name.localeCompare(b.name));

    const topPotm = [...potmMap.entries()]
      .map(([name, record]) => ({
        name,
        count: record.count,
        teamName:
          [...record.teams.entries()].sort(
            (a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
          )[0]?.[0] ?? null,
      }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      .slice(0, 5);

    const avgFirstInnings =
      firstInnCount > 0 ? Math.round(firstInnSum / firstInnCount) : null;
    const avgWinningFirstInningsScore =
      winningFirstInnCount > 0
        ? Math.round(winningFirstInnSum / winningFirstInnCount)
        : null;
    const battingContributionPercentage =
      teamRunsFromScorecards > 0
        ? (batterRunsFromScorecards / teamRunsFromScorecards) * 100
        : null;

    const availableTeams = [...winsMap.keys()].sort((a, b) => a.localeCompare(b));
    const availableFormats = [...new Set(list.map((m) => m.format))].sort();

    return {
      teamStandings,
      topPotm,
      avgFirstInnings,
      battingFirstWinPercentage:
        decidedLimitedOversMatches > 0
          ? (battingFirstWins / decidedLimitedOversMatches) * 100
          : null,
      chaseWinPercentage:
        decidedLimitedOversMatches > 0
          ? (chasingWins / decidedLimitedOversMatches) * 100
          : null,
      avgWinningFirstInningsScore,
      highestSuccessfulChase,
      lowestSuccessfulDefense,
      battingContributionPercentage,
      decidedLimitedOversMatches,
      highestTotal,
      availableTeams,
      availableFormats,
    };
  }, [activeLeague]);

  const filteredYearMatches = useMemo(() => {
    if (!activeLeague) return [];
    const term = search.trim().toLowerCase();
    return activeLeague.matches
      .filter((m) => {
        if (formatFilter && m.format !== formatFilter) return false;
        if (statusFilter && m.status !== statusFilter) return false;
        if (
          teamFilter &&
          m.home_team_name.trim() !== teamFilter &&
          m.away_team_name.trim() !== teamFilter
        ) {
          return false;
        }
        if (term) {
          const hay = `${m.title} ${m.home_team_name} ${m.away_team_name} ${m.venue} ${m.match_result} ${m.player_of_match_name} ${m.match_number} ${getDisplayCompetitionName(m.series_name)} ${getDisplayCompetitionName(m.tournament?.name)}`.toLowerCase();
          if (!hay.includes(term)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const cmp = (a.match_date || '').localeCompare(b.match_date || '');
        if (cmp !== 0) return sortOrder === 'desc' ? -cmp : cmp;
        const numA = parseInt(a.match_number || '0', 10) || 0;
        const numB = parseInt(b.match_number || '0', 10) || 0;
        return sortOrder === 'desc' ? numB - numA : numA - numB;
      });
  }, [activeLeague, search, formatFilter, teamFilter, statusFilter, sortOrder]);

  if (isLoading) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <div className="py-12 text-center text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
          Loading results…
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <div className="apple-card p-8 text-sm text-[#1D1D1F] dark:text-[#F5F5F7]">
          Unable to load match results: {error instanceof Error ? error.message : 'Unknown error'}
        </div>
      </main>
    );
  }

  // ---------------------------------------------------------------------------
  // YEAR OVERVIEW (/results)
  // ---------------------------------------------------------------------------
  if (!year) {
    const activeLeagueMatches = activeOverviewLeague?.matches ?? [];
    const totalMatches = activeLeagueMatches.length;
    const totalSeasons = overviewYearSummaries.filter((y) => y.year !== 'Unknown').length;
    const totalCompleted = activeOverviewLeague?.completedCount ?? 0;

    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="space-y-4 border-b border-black/[0.06] dark:border-white/10 pb-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-[#1D1D1F]">Match Archive</div>
              <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#1D1D1F] dark:text-white">
                {activeOverviewLeague ? `${activeOverviewLeague.info.shortCode} Results by Year` : 'Results by Year'}
              </h1>
              <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
                {activeOverviewLeague
                  ? `${activeOverviewLeague.info.label} seasons — select a year for standings, Top 10 leaderboards, and scorecards.`
                  : 'Select a year to explore detailed season standings, top performers, and full match scorecards.'}
              </p>
            </div>
            {totalMatches > 0 && (
              <div className="flex items-center gap-4 text-xs text-[#6E6E73] dark:text-[#A1A1AA] ">
                <span>
                  <strong className="text-[#1D1D1F] dark:text-white">{totalMatches}</strong> matches
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="text-[#1D1D1F] dark:text-white">{totalSeasons}</strong>{' '}
                  {totalSeasons === 1 ? 'year' : 'years'}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="text-[#1D1D1F] dark:text-white">{totalCompleted}</strong> completed
                </span>
              </div>
            )}
          </div>

          {/* League Switcher Tabs */}
          {overviewLeagues.length > 0 && (
            <div
              role="tablist"
              aria-label="Filter results by league"
              className="apple-segmented inline-flex flex-wrap items-center gap-1"
            >
              {overviewLeagues.map((l) => {
                const selected = activeOverviewLeague?.info.key === l.info.key;
                const logoUrl = leagueLogosByKey.get(l.info.key);
                return (
                  <button
                    key={l.info.key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setSearchParams({ league: l.info.key }, { replace: true })}
                    className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      selected
                        ? 'apple-segment-active'
                        : 'text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                    }`}
                  >
                    {logoUrl && (
                      <img
                        src={logoUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-4 h-4 object-contain shrink-0 select-none"
                      />
                    )}
                    <span>{l.info.code || l.info.shortCode}</span>
                    <span
                      className={` text-[11px] ${
                        selected
                          ? 'text-[#6E6E73] dark:text-[#A1A1AA]'
                          : 'text-[#8E8E93] dark:text-[#71717A]'
                      }`}
                    >
                      {l.matches.length}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {overviewYearSummaries.length === 0 ? (
          <div className="apple-card p-10 text-center space-y-3">
            <Trophy className="w-8 h-8 text-[#6E6E73] mx-auto" />
            <h2 className="font-display text-xl font-semibold text-[#1D1D1F] dark:text-white">
              No Match Results Yet
            </h2>
            <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA] max-w-md mx-auto">
              Import scorecards in the Admin Console to browse season-by-season results and detailed match cards.
            </p>
            <div className="pt-2">
              <Link to="/admin" className="apple-btn-primary inline-flex items-center gap-1.5 px-5 py-2 text-xs">
                <span>Open Admin Importer</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {overviewYearSummaries.map((summary) => (
              <Link
                key={`${activeOverviewLeague?.info.key ?? 'league'}-${summary.year}`}
                to={buildResultsUrl(summary.year, activeOverviewLeague?.info.key)}
                className="apple-card group h-full p-5 flex flex-col gap-4 hover:border-[#007AFF]/40 dark:hover:border-[#0A84FF]/50 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-display text-3xl font-semibold tracking-tight text-[#1D1D1F] dark:text-white ">
                      {summary.year}
                    </div>
                    <div className="text-xs text-[#6E6E73] dark:text-[#A1A1AA] mt-0.5 ">
                      {summary.matches.length} {summary.matches.length === 1 ? 'match' : 'matches'}
                      {summary.completedCount !== summary.matches.length
                        ? ` · ${summary.completedCount} completed`
                        : ''}
                    </div>
                  </div>
                  <span className="rounded-md border border-black/[0.08] dark:border-white/[0.08] bg-[#F6F7F6] dark:bg-[#222523] px-2 py-1 text-[11px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                    {summary.formats.join(', ')}
                  </span>
                </div>

                <div className="flex-1 space-y-1.5 text-xs border-t border-black/[0.06] dark:border-white/[0.08] pt-3">
                  {summary.firstDate && summary.lastDate && (
                    <div className="flex items-center gap-1.5 text-[#6E6E73] dark:text-[#A1A1AA]">
                      <Calendar className="w-3.5 h-3.5 shrink-0" />
                      <span className=" truncate">
                        {formatShortDate(summary.firstDate)} – {formatShortDate(summary.lastDate)}
                      </span>
                    </div>
                  )}
                  {summary.topTeam && (
                    <div className="flex items-center gap-1.5 text-[#1D1D1F] dark:text-[#E5E5EA]">
                      <Trophy className="w-3.5 h-3.5 text-[#1D1D1F] shrink-0" />
                      <span className="min-w-0 truncate">
                        Most wins: <strong className="font-semibold">{summary.topTeam.name}</strong>{' '}
                        <span className="text-[#6E6E73] dark:text-[#A1A1AA] ">
                          ({summary.topTeam.wins})
                        </span>
                      </span>
                    </div>
                  )}
                  <div className="grid grid-cols-[14px_48px_minmax(0,1fr)] items-center gap-1.5 text-[#1D1D1F] dark:text-[#E5E5EA]">
                    <Award className="w-3.5 h-3.5" />
                    <span className="text-[#6E6E73] dark:text-[#A1A1AA]">Winner:</span>
                    {summary.winner ? (
                      <span className="inline-flex items-center gap-1.5 w-fit max-w-full min-w-0 rounded-md border border-black/[0.08] dark:border-white/[0.08] bg-[#F6F7F6] dark:bg-[#222523] px-2 py-1">
                        <TeamMark
                          name={summary.winner}
                          meta={summary.teamMetaByName.get(normalizeTeamName(summary.winner))}
                        />
                        <strong className="font-semibold truncate">{summary.winner}</strong>
                      </span>
                    ) : (
                      <span className="text-[#6E6E73] dark:text-[#A1A1AA]">Not recorded</span>
                    )}
                  </div>
                  <div className="space-y-1.5 text-[#1D1D1F] dark:text-[#E5E5EA]">
                    <span className="block text-[#6E6E73] dark:text-[#A1A1AA]">
                      Qualified
                    </span>
                    {summary.qualifiedTeams.length > 0 ? (
                      <div className="grid grid-cols-2 gap-1.5 min-w-0">
                        {summary.qualifiedTeams.map((team) => (
                          <span key={team} title={team} className="inline-flex items-center gap-1 max-w-full min-w-0 rounded-md border border-black/[0.08] dark:border-white/[0.08] bg-[#F6F7F6] dark:bg-[#222523] px-2 py-1">
                            <TeamMark
                              name={team}
                              meta={summary.teamMetaByName.get(normalizeTeamName(team))}
                            />
                            <span className="truncate">{team}</span>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-[#6E6E73] dark:text-[#A1A1AA]">No standings</span>
                    )}
                  </div>
                </div>

                <div className="mt-auto space-y-2.5">
                  {activeOverviewLeague && (
                    <div className="text-[11px] text-[#6E6E73] dark:text-[#A1A1AA] truncate">
                      {activeOverviewLeague.info.label}
                    </div>
                  )}
                  <div className="flex items-center justify-between text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                    <span>View detailed results</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    );
  }

  // ---------------------------------------------------------------------------
  // DETAILED YEAR RESULTS (/results/:year)
  // ---------------------------------------------------------------------------
  if (!activeYearSummary || !activeLeague || !yearAnalytics) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-5">
        <Link
          to="/results"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>All Years</span>
        </Link>
        <div className="apple-card p-10 text-center space-y-2">
          <h1 className="font-display text-2xl font-semibold text-[#1D1D1F] dark:text-white">
            No Results Found for {year}
          </h1>
          <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
            There are no imported matches recorded for this year yet.
          </p>
        </div>
      </main>
    );
  }

  const seasonWinner = getFinalMatchWinner(activeLeague.matches);
  const qualifiedTeams = yearAnalytics.teamStandings
    .filter((team) => team.played > 0)
    .slice(0, 4);
  const mostWinsTeam = yearAnalytics.teamStandings[0];
  const mostWinsTeamMeta = mostWinsTeam
    ? teamMetaByName.get(normalizeTeamName(mostWinsTeam.name))
    : undefined;
  const mostWinsTeamCode = mostWinsTeam
    ? getTeamDisplayCode(mostWinsTeam.name, mostWinsTeamMeta)
    : '—';

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Top Breadcrumb + Quick Year Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={`/results?league=${encodeURIComponent(activeLeague.info.key)}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>All {activeLeague.info.shortCode} Years</span>
        </Link>

        <div className="flex items-center gap-2 text-xs">
          <label htmlFor="results-year-switcher" className="text-[#6E6E73] dark:text-[#A1A1AA] font-medium">
            Jump to year
          </label>
          <select
            id="results-year-switcher"
            value={activeYearSummary.year}
            onChange={(e) => {
              const nextYear = e.target.value;
              const nextSummary = yearSummaries.find((s) => s.year === nextYear);
              const matchingLeague = nextSummary?.leagues.find(
                (l) => l.info.key === activeLeague.info.key
              );
              const nextLeagueKey =
                matchingLeague?.info.key ?? nextSummary?.leagues[0]?.info.key;
              setTeamFilter('');
              setFormatFilter('');
              setStatusFilter('');
              setSearch('');
              setVisibleLimit(50);
              navigate(buildResultsUrl(nextYear, nextLeagueKey));
            }}
            className="rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#141418] px-3 py-1.5 font-semibold text-[#1D1D1F] dark:text-white"
          >
            {yearSummaries
              .filter((s) => s.leagues.some((l) => l.info.key === activeLeague.info.key))
              .map((s) => {
                const leagueCount =
                  s.leagues.find((l) => l.info.key === activeLeague.info.key)?.matches.length ?? 0;
                return (
                  <option key={s.year} value={s.year}>
                    {s.year} ({leagueCount})
                  </option>
                );
              })}
          </select>
        </div>
      </div>

      {/* Year & League Header */}
      <div className="space-y-3">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            {activeLeague.info.shortCode}
            {activeLeague.formats.length > 0 ? ` · ${activeLeague.formats.join(', ')}` : ''}
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#1D1D1F] dark:text-white">
            {activeLeague.info.shortCode} {activeYearSummary.year} Results
          </h1>
          {activeLeague.firstDate && activeLeague.lastDate && (
            <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA] ">
              {formatFullDate(activeLeague.firstDate)} – {formatFullDate(activeLeague.lastDate)}
            </p>
          )}
        </div>

        {activeYearSummary.leagues.length > 1 && (
          <div
            role="tablist"
            aria-label="Select league"
            className="inline-flex flex-wrap items-center gap-1.5"
          >
            {activeYearSummary.leagues.map((l) => {
              const selected = l.info.key === activeLeague.info.key;
              return (
                <button
                  key={l.info.key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => {
                    setTeamFilter('');
                    setFormatFilter('');
                    setStatusFilter('');
                    setSearch('');
                    setVisibleLimit(50);
                    setSearchParams({ league: l.info.key }, { replace: true });
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#1D1D1F] border-[#1D1D1F] text-white dark:bg-white dark:border-white dark:text-[#111111]'
                      : 'bg-white dark:bg-[#0A0A0A] border-black/10 dark:border-white/15 text-[#1D1D1F] dark:text-[#E5E5EA] hover:border-[#007AFF]/50'
                  }`}
                >
                  <span>{l.info.code || l.info.shortCode}</span>
                  <span
                    className={` ${
                      selected ? 'text-white/80' : 'text-[#6E6E73] dark:text-[#A1A1AA]'
                    }`}
                  >
                    {l.matches.length}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Season KPI Strip */}
      <div className="apple-card grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-black/[0.06] dark:divide-white/[0.08] overflow-hidden rounded-2xl dark:bg-[#0A0A0A]">
        <div className="p-4 sm:p-5">
          <div className="text-[11px] font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
            Total Matches
          </div>
          <div className="font-display text-2xl sm:text-3xl font-semibold text-[#1D1D1F] dark:text-white mt-1">
            {activeLeague.matches.length}
          </div>
          <div className="text-[11px] text-[#6E6E73] dark:text-[#A1A1AA] mt-0.5">
            {activeLeague.completedCount} completed
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <div className="text-[11px] font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
            Avg 1st Innings Score
          </div>
          <div className="font-display text-2xl sm:text-3xl font-semibold text-[#1D1D1F] dark:text-white mt-1">
            {yearAnalytics.avgFirstInnings ?? '—'}
          </div>
          <div className="text-[11px] text-[#6E6E73] dark:text-[#A1A1AA] mt-0.5">
            Across recorded matches
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <div className="text-[11px] font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
            Highest Team Total
          </div>
          {yearAnalytics.highestTotal ? (
            <>
              <Link
                to={`/matches/${yearAnalytics.highestTotal.matchId}`}
                className="font-display text-2xl sm:text-3xl font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] hover:underline mt-1 inline-block"
              >
                {yearAnalytics.highestTotal.runs}/{yearAnalytics.highestTotal.wickets}
              </Link>
              <div className="flex items-center gap-1 text-[11px] text-[#6E6E73] dark:text-[#A1A1AA] mt-0.5 min-w-0">
                <TeamMark
                  name={yearAnalytics.highestTotal.team}
                  meta={teamMetaByName.get(normalizeTeamName(yearAnalytics.highestTotal.team))}
                />
                <span className="min-w-0 truncate">
                  {getTeamDisplayCode(
                    yearAnalytics.highestTotal.team,
                    teamMetaByName.get(normalizeTeamName(yearAnalytics.highestTotal.team))
                  )}
                </span>
                <span className="shrink-0">vs</span>
                <TeamMark
                  name={yearAnalytics.highestTotal.opponent}
                  meta={teamMetaByName.get(normalizeTeamName(yearAnalytics.highestTotal.opponent))}
                />
                <span className="min-w-0 truncate">
                  {getTeamDisplayCode(
                    yearAnalytics.highestTotal.opponent,
                    teamMetaByName.get(normalizeTeamName(yearAnalytics.highestTotal.opponent))
                  )}
                </span>
              </div>
            </>
          ) : (
            <div className="font-display text-2xl sm:text-3xl font-semibold text-[#1D1D1F] dark:text-white mt-1">
              —
            </div>
          )}
        </div>

        <div className="p-4 sm:p-5">
          <div className="text-[11px] font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
            Most Wins
          </div>
          <div className="flex items-center gap-1.5 font-display text-2xl sm:text-3xl font-semibold text-[#1D1D1F] dark:text-white mt-1 min-w-0">
            {mostWinsTeam && (
              <TeamMark
                name={mostWinsTeam.name}
                meta={mostWinsTeamMeta}
              />
            )}
            <span className="truncate">{mostWinsTeamCode}</span>
          </div>
          <div className="text-[11px] text-[#6E6E73] dark:text-[#A1A1AA] mt-0.5">
            {mostWinsTeam
              ? `${mostWinsTeam.wins}W · ${mostWinsTeam.losses}L`
              : 'No results yet'}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="apple-card p-4 dark:bg-[#0A0A0A]">
          <div className="text-[11px] font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
            Bat 1st vs Chase Wins
          </div>
          <div className="mt-1 flex items-baseline gap-2 font-semibold proportional-nums text-[#1D1D1F] dark:text-white">
            <span>
              {yearAnalytics.battingFirstWinPercentage === null
                ? '—'
                : `${yearAnalytics.battingFirstWinPercentage.toFixed(1)}%`}
            </span>
            <span className="text-[10px] font-normal text-[#6E6E73] dark:text-[#A1A1AA]">
              /
            </span>
            <span>
              {yearAnalytics.chaseWinPercentage === null
                ? '—'
                : `${yearAnalytics.chaseWinPercentage.toFixed(1)}%`}
            </span>
          </div>
          <div className="mt-0.5 text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">
            Bat first / chase · {yearAnalytics.decidedLimitedOversMatches} decided
          </div>
        </div>

        <div className="apple-card p-4 dark:bg-[#0A0A0A]">
          <div className="text-[11px] font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
            Avg Winning 1st Innings
          </div>
          <div className="mt-1 font-display text-xl font-semibold proportional-nums text-[#1D1D1F] dark:text-white">
            {yearAnalytics.avgWinningFirstInningsScore ?? '—'}
          </div>
          <div className="mt-0.5 text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">
            Bat-first wins only
          </div>
        </div>

        <div className="apple-card p-4 dark:bg-[#0A0A0A]">
          <div className="text-[11px] font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
            Highest Chase
          </div>
          <div className="mt-1 font-display text-xl font-semibold proportional-nums text-[#1D1D1F] dark:text-white">
            {yearAnalytics.highestSuccessfulChase ?? '—'}
          </div>
          <div className="mt-0.5 text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">
            Successful second innings
          </div>
        </div>

        <div className="apple-card p-4 dark:bg-[#0A0A0A]">
          <div className="text-[11px] font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
            Lowest Defended
          </div>
          <div className="mt-1 font-display text-xl font-semibold proportional-nums text-[#1D1D1F] dark:text-white">
            {yearAnalytics.lowestSuccessfulDefense ?? '—'}
          </div>
          <div className="mt-0.5 text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">
            Successful bat-first total
          </div>
        </div>

        <div
          className="apple-card p-4 dark:bg-[#0A0A0A]"
          title="Batter runs divided by team runs across completed innings with recorded batting scorecards."
        >
          <div className="text-[11px] font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
            Batting Contribution
          </div>
          <div className="mt-1 font-display text-xl font-semibold proportional-nums text-[#1D1D1F] dark:text-white">
            {yearAnalytics.battingContributionPercentage === null
              ? '—'
              : `${yearAnalytics.battingContributionPercentage.toFixed(1)}%`}
          </div>
          <div className="mt-0.5 text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">
            Batter runs / team runs
          </div>
        </div>
      </div>

      <div className="apple-card rounded-2xl dark:bg-[#0A0A0A] p-5 grid grid-cols-1 sm:grid-cols-2 gap-5">
        <div className="space-y-1.5 min-w-0">
          <h2 className="text-[13px] font-semibold text-[#6E6E73] dark:text-[#A1A1AA]">
            Season Winner
          </h2>
          {seasonWinner ? (
            <div className="inline-flex items-center gap-2 min-w-0 text-sm font-semibold text-[#1D1D1F] dark:text-white">
              <TeamMark
                name={seasonWinner}
                meta={teamMetaByName.get(normalizeTeamName(seasonWinner))}
              />
              <span className="truncate">{seasonWinner}</span>
            </div>
          ) : (
            <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
              Final winner not recorded
            </p>
          )}
        </div>
        <div className="space-y-1.5 min-w-0">
          <h2 className="text-[13px] font-semibold text-[#6E6E73] dark:text-[#A1A1AA]">
            Qualified Teams
          </h2>
          {qualifiedTeams.length > 0 ? (
            <div className="grid grid-cols-1 gap-y-2">
              {qualifiedTeams.map((team) => (
                <span
                  key={team.name}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1D1D1F] dark:text-white"
                >
                  <TeamMark
                    name={team.name}
                    meta={teamMetaByName.get(normalizeTeamName(team.name))}
                  />
                  <span>{team.name}</span>
                </span>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
              No standings available
            </p>
          )}
        </div>
      </div>

      {/* Standings */}
      <section className="apple-card p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-[#1D1D1F] dark:text-white">
              Standings ({activeLeague.info.shortCode} {activeYearSummary.year})
            </h2>
            {teamFilter && (
              <button
                type="button"
                onClick={() => setTeamFilter('')}
                className="text-xs font-semibold text-[#1D1D1F] hover:underline cursor-pointer"
              >
                Clear team filter
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px]">
              <thead>
                <tr className="border-b border-black/[0.06] dark:border-white/[0.08] text-[#6E6E73] dark:text-[#A1A1AA]">
                  <th className="py-1.5 pr-2 font-semibold">Team</th>
                  <th className="py-1.5 px-1.5 font-semibold text-right">P</th>
                  <th className="py-1.5 px-1.5 font-semibold text-right">W</th>
                  <th className="py-1.5 px-1.5 font-semibold text-right">L</th>
                  <th className="py-1.5 pl-1.5 font-semibold text-right">NRR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                {yearAnalytics.teamStandings.slice(0, 12).map((row) => {
                  const selected = teamFilter === row.name;
                  return (
                    <tr
                      key={row.name}
                      className={`transition-colors ${
                        selected
                          ? 'bg-[#EEF5FF] dark:bg-[#0A84FF]/15'
                          : 'hover:bg-[#F5F5F7]/60 dark:hover:bg-white/[0.04]'
                      }`}
                    >
                      <td className="py-1.5 pr-2 font-semibold text-[#1D1D1F] dark:text-white">
                        <span className="flex items-center gap-1.5 min-w-0">
                          <TeamMark
                            name={row.name}
                            meta={teamMetaByName.get(normalizeTeamName(row.name))}
                          />
                          <span className="truncate">{row.name}</span>
                        </span>
                      </td>
                      <td className="py-1.5 px-1.5 text-right text-[#6E6E73] dark:text-[#A1A1AA]">
                        {row.played}
                      </td>
                      <td className="py-1.5 px-1.5 text-right font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                        {row.wins}
                      </td>
                      <td className="py-1.5 px-1.5 text-right text-[#6E6E73] dark:text-[#A1A1AA]">
                        {row.losses}
                      </td>
                      <td className="py-1.5 pl-1.5 text-right font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                        {row.netRunRate === null
                          ? '—'
                          : `${row.netRunRate > 0 ? '+' : ''}${row.netRunRate.toFixed(3)}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
      </section>

      <section className="apple-card p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-[#1D1D1F] dark:text-white">
            Most POTM Awards
          </h2>
          {yearAnalytics.topPotm.length === 0 ? (
            <div className="text-xs text-[#6E6E73] dark:text-[#A1A1AA] py-4">
              No Player of the Match awards recorded for {activeLeague.info.shortCode} {activeYearSummary.year}.
            </div>
          ) : (
            <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06] text-xs">
              {yearAnalytics.topPotm.map((item) => {
                const player = playersByName.get(item.name.trim().toLowerCase().replace(/\s+/g, ' '));
                const photoUrl = sanitizeUrl(player?.image_url);
                const seasonTeamMeta = item.teamName
                  ? teamMetaByName.get(normalizeTeamName(item.teamName))
                  : undefined;

                return (
                  <li
                    key={item.name}
                    className="py-2.5 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => setSearch(item.name)}
                      className="min-w-0 flex-1 flex items-center gap-2 text-left cursor-pointer"
                    >
                      <PlayerAvatar
                        name={item.name}
                        imageUrl={photoUrl}
                        size="sm"
                        accentHex={seasonTeamMeta?.colorHex}
                        fallbackToPlayerPlaceholder
                      />
                      {seasonTeamMeta?.logoUrl ? (
                        <img
                          src={seasonTeamMeta.logoUrl}
                          alt=""
                          aria-hidden="true"
                          referrerPolicy="no-referrer"
                          className="w-5 h-5 shrink-0 object-contain"
                        />
                      ) : item.teamName ? (
                        <TeamMark
                          name={item.teamName}
                          meta={seasonTeamMeta}
                        />
                      ) : null}
                      <span className="min-w-0 truncate font-medium text-[#1D1D1F] dark:text-white">
                        {item.name}
                      </span>
                    </button>
                    <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] shrink-0">
                      {item.count} {item.count === 1 ? 'award' : 'awards'}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
      </section>

      {/* Season Top 10 Leaderboards */}
      <SeasonLeaderboards
        year={activeYearSummary.year}
        matches={activeLeague.matches}
        leagueKey={activeLeague.info.key}
        leagueLabel={activeLeague.info.shortCode}
      />

      {/* Filters & Match Results List */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-semibold text-[#1D1D1F] dark:text-white">
            Match Results ({filteredYearMatches.length})
          </h2>
          <div className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
            Click any match to view the full detailed scorecard.
          </div>
        </div>

        <div className="apple-card p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
          <div className="relative lg:col-span-2">
            <Search className="w-3.5 h-3.5 text-[#6E6E73] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setVisibleLimit(50);
              }}
              placeholder="Search team, venue, player, or result…"
              className="w-full rounded-xl border border-black/10 dark:border-white/12 bg-[#F5F5F7] dark:bg-[#1A1A20] pl-8 pr-3 py-2 text-[#1D1D1F] dark:text-white placeholder:text-[#86868B]"
            />
          </div>

          <select
            value={teamFilter}
            onChange={(e) => {
              setTeamFilter(e.target.value);
              setVisibleLimit(50);
            }}
            aria-label="Filter by team"
            className="rounded-xl border border-black/10 dark:border-white/12 bg-[#F5F5F7] dark:bg-[#1A1A20] px-3 py-2 text-[#1D1D1F] dark:text-white"
          >
            <option value="">All Teams</option>
            {yearAnalytics.availableTeams.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            value={formatFilter}
            onChange={(e) => {
              setFormatFilter(e.target.value as CricketFormat | '');
              setVisibleLimit(50);
            }}
            aria-label="Filter by format"
            className="rounded-xl border border-black/10 dark:border-white/12 bg-[#F5F5F7] dark:bg-[#1A1A20] px-3 py-2 text-[#1D1D1F] dark:text-white"
          >
            <option value="">All Formats</option>
            {yearAnalytics.availableFormats.map((f) => (
              <option key={f} value={f}>
                {getCompetitionDisplayFormat(f, activeLeague.info.label)}
              </option>
            ))}
          </select>

          <div className="flex gap-2">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as MatchStatus | '');
                setVisibleLimit(50);
              }}
              aria-label="Filter by status"
              className="flex-1 rounded-xl border border-black/10 dark:border-white/12 bg-[#F5F5F7] dark:bg-[#1A1A20] px-2.5 py-2 text-[#1D1D1F] dark:text-white"
            >
              <option value="">All Status</option>
              <option value="Completed">Completed</option>
              <option value="Live">Live</option>
              <option value="Scheduled">Scheduled</option>
              <option value="Abandoned">Abandoned</option>
            </select>

            <button
              type="button"
              onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
              className="rounded-xl border border-black/10 dark:border-white/12 bg-[#F5F5F7] dark:bg-[#1A1A20] px-3 py-2 font-semibold text-[#1D1D1F] dark:text-white whitespace-nowrap cursor-pointer"
              title="Toggle date sort order"
            >
              {sortOrder === 'desc' ? 'Newest' : 'Oldest'}
            </button>
          </div>
        </div>

        {filteredYearMatches.length === 0 ? (
          <div className="apple-card p-8 text-center text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
            No matches match the current filters.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredYearMatches.slice(0, visibleLimit).map((m) => {
              const sortedInnings = [...(m.innings ?? [])].sort(
                (a, b) => a.innings_number - b.innings_number
              );
              const homeInn = sortedInnings.find(
                (i) => i.batting_team_name.trim().toLowerCase() === m.home_team_name.trim().toLowerCase()
              );
              const awayInn = sortedInnings.find(
                (i) => i.batting_team_name.trim().toLowerCase() === m.away_team_name.trim().toLowerCase()
              );
              const homeWon = Boolean(
                m.winning_team && teamMatchesWinner(m.winning_team, m.home_team_name, m.home_team)
              );
              const awayWon = Boolean(
                m.winning_team && teamMatchesWinner(m.winning_team, m.away_team_name, m.away_team)
              );
              const homeMeta = teamMetaByName.get(normalizeTeamName(m.home_team_name));
              const awayMeta = teamMetaByName.get(normalizeTeamName(m.away_team_name));

              return (
                <Link
                  key={m.id}
                  to={`/matches/${m.id}`}
                  className="group flex flex-col overflow-hidden rounded-xl border border-[#D8DEE5] bg-white transition-colors hover:border-[#007AFF]/40 dark:border-white/[0.12] dark:bg-[#0A0A0A] dark:hover:border-[#0A84FF]/50"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-[#E6E9ED] bg-[#F7F9FA] px-3 py-2 text-[10px] leading-tight text-[#6E6E73] dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-[#A1A1AA]">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                        {getMatchDisplayFormat(m)}
                      </span>
                      {m.match_number && (
                        <>
                          <span>·</span>
                          <span>Match {m.match_number}</span>
                        </>
                      )}
                      <span>·</span>
                      <span className="">{formatFullDate(m.match_date)}</span>
                    </div>
                    <span
                      className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                        m.status === 'Completed' || m.status === 'Live'
                          ? 'border-[#15803D]/20 bg-[#ECFDF3] text-[#15803D] dark:border-[#4CC38A]/20 dark:bg-[#14251C] dark:text-[#4CC38A]'
                          : m.status === 'Abandoned'
                          ? 'border-[#B42318]/20 bg-[#FEECEE] text-[#B42318] dark:border-[#E5484D]/20 dark:bg-[#2B1115] dark:text-[#E98A8E]'
                          : 'border-black/[0.08] bg-[#F6F7F6] text-[#6E6E73] dark:border-white/[0.08] dark:bg-[#222523] dark:text-[#A1A1AA]'
                      }`}
                    >
                      {m.status}
                    </span>
                  </div>

                  {/* Teams & Scores */}
                  <div className="space-y-1 px-3 py-2">
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <TeamMark name={m.home_team_name} meta={homeMeta} />
                        <span className={`truncate text-[13px] leading-tight ${
                          homeWon
                            ? 'font-semibold text-[#15803D] dark:text-[#4CC38A]'
                            : 'font-medium text-[#3A3A3C] dark:text-[#D1D1D6]'
                        }`}>
                          {m.home_team_name}
                        </span>
                      </span>
                      <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold proportional-nums text-[#1D1D1F] dark:text-white">
                        {homeInn
                          ? <>{homeInn.total_runs}/{homeInn.total_wickets} <span className="font-normal text-[#6E6E73] dark:text-[#A1A1AA]">({homeInn.overs})</span></>
                          : '—'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-2">
                        <TeamMark name={m.away_team_name} meta={awayMeta} />
                        <span className={`truncate text-[13px] leading-tight ${
                          awayWon
                            ? 'font-semibold text-[#15803D] dark:text-[#4CC38A]'
                            : 'font-medium text-[#3A3A3C] dark:text-[#D1D1D6]'
                        }`}>
                          {m.away_team_name}
                        </span>
                      </span>
                      <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold proportional-nums text-[#1D1D1F] dark:text-white">
                        {awayInn
                          ? <>{awayInn.total_runs}/{awayInn.total_wickets} <span className="font-normal text-[#6E6E73] dark:text-[#A1A1AA]">({awayInn.overs})</span></>
                          : '—'}
                      </span>
                    </div>
                  </div>

                  {/* Result & Footer */}
                  <div className="mt-auto border-t border-[#E6E9ED] px-3 py-2 dark:border-white/[0.08] text-[11px] leading-tight">
                    {m.match_result && (
                      <div className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                        {m.match_result}
                      </div>
                    )}
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        {m.venue && (
                          <span className="inline-flex items-center gap-1 truncate">
                            <MapPin className="w-3 h-3 shrink-0" />
                            <span className="truncate">{m.venue}</span>
                          </span>
                        )}
                        {m.player_of_match_name && (
                          <span className="inline-flex items-center gap-1 shrink-0">
                            <Award className="w-3 h-3 text-[#6E6E73] dark:text-[#A1A1AA] shrink-0" />
                            <span>{m.player_of_match_name}</span>
                          </span>
                        )}
                      </div>
                      <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] inline-flex items-center gap-1 shrink-0 text-[11px]">
                        <span>Scorecard</span>
                        <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}

        {filteredYearMatches.length > visibleLimit && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() => setVisibleLimit((prev) => prev + 50)}
              className="apple-btn-secondary px-5 py-2 text-xs"
            >
              Show more ({filteredYearMatches.length - visibleLimit} remaining)
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
