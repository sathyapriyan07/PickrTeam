import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Award, ChevronDown, ChevronRight, ExternalLink } from 'lucide-react';
import { NationalityFlag } from '../components/NationalityFlag';
import { expandPlayerStyleLabel } from '../components/PlayerRoleStats';
import { SetupBanner } from '../components/SetupBanner';
import { usePlayerMatchScores, type PlayerMatchScoreEntry } from '../hooks/useMatchQueries';
import { useLeagues, usePlayerById } from '../hooks/useQueries';
import { ROLE_META, sanitizeUrl } from '../lib/constants';
import { getAvailablePlayerFormats, getPlayerFormatStats } from '../lib/formatStats';
import {
  calculatePlayerMatchAnalytics,
  type PlayerMatchAnalyticsSplit,
} from '../lib/playerMatchAnalytics';
import {
  buildResultsUrl,
  getCompetitionDisplayFormat,
  getDisplayCompetitionName,
  getMatchDisplayFormat,
  getMatchLeagueInfo,
} from '../lib/resultsLeague';
import { isSupabaseConfigured } from '../lib/supabase';
import type { CricketFormat, CricketMatch, League, PlayerTeamSummary } from '../types/database';

const TEAM_SHORT_CODES: Record<string, string> = {
  'chennai super kings': 'CSK',
  'mumbai indians': 'MI',
  'royal challengers bengaluru': 'RCB',
  'royal challengers bangalore': 'RCB',
  'kolkata knight riders': 'KKR',
  'sunrisers hyderabad': 'SRH',
  'rajasthan royals': 'RR',
  'delhi capitals': 'DC',
  'delhi daredevils': 'DD',
  'punjab kings': 'PBKS',
  'kings xi punjab': 'KXIP',
  'lucknow super giants': 'LSG',
  'gujarat titans': 'GT',
  'gujarat lions': 'GL',
  'rising pune supergiant': 'RPS',
  'rising pune supergiants': 'RPS',
  'deccan chargers': 'DEC',
  'kochi tuskers kerala': 'KTK',
  'pune warriors': 'PWI',
  'melbourne stars': 'MLS',
  'melbourne renegades': 'MLR',
  'brisbane heat': 'BRH',
  'adelaide strikers': 'ADS',
  'sydney sixers': 'SYS',
  'sydney thunder': 'SYT',
  'perth scorchers': 'PRS',
  'hobart hurricanes': 'HBH',
};

const SERIES_BADGE_THEMES = [
  'from-[#1E3A8A] to-[#2563EB] text-white',
  'from-[#0F766E] to-[#14B8A6] text-white',
  'from-[#312E81] to-[#6366F1] text-white',
  'from-[#1F2937] to-[#4B5563] text-white',
  'from-[#9A3412] to-[#EA580C] text-white',
  'from-[#581C87] to-[#9333EA] text-white',
];

function getMatchYear(m: CricketMatch): string {
  const fromDate = (m.match_date ?? '').match(/^(\d{4})/);
  if (fromDate) return fromDate[1];
  const fromSeason = (m.season ?? '').match(/(\d{4})/);
  return fromSeason ? fromSeason[1] : 'Unknown';
}

function toShortTeamCode(name?: string | null): string {
  const clean = (name ?? '').trim();
  if (!clean) return 'TBD';
  if (clean.length <= 4 && clean === clean.toUpperCase()) return clean;
  const known = TEAM_SHORT_CODES[clean.toLowerCase()];
  if (known) return known;
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return words
      .map((w) => w[0])
      .join('')
      .slice(0, 4)
      .toUpperCase();
  }
  return clean.slice(0, 3).toUpperCase();
}

function formatDayMonth(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const d = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function formatBirthDate(dateOfBirth?: string | null): string | null {
  if (!dateOfBirth) return null;
  const [year, month, day] = dateOfBirth.slice(0, 10).split('-').map(Number);
  const date = new Date(year, month - 1, day);
  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  const today = new Date();
  let age = today.getFullYear() - year;
  if (
    today.getMonth() < month - 1 ||
    (today.getMonth() === month - 1 && today.getDate() < day)
  ) {
    age -= 1;
  }
  const formattedDate = date.toLocaleDateString('en-US', {
    month: 'long',
    day: '2-digit',
    year: 'numeric',
  });
  return `${formattedDate} (${age} ${age === 1 ? 'year' : 'years'})`;
}

interface RecentFormTableRow {
  id: string;
  href: string;
  figure: string;
  opponent: string;
  format: string;
  date: string;
}

function RecentFormTable({
  heading,
  figureHeading,
  rows,
}: {
  heading: string;
  figureHeading: string;
  rows: RecentFormTableRow[];
}) {
  if (rows.length === 0) return null;

  const columns =
    'minmax(120px, 1.5fr) minmax(56px, 0.6fr) minmax(68px, 0.7fr) minmax(76px, 0.8fr) 24px';

  return (
    <section className="space-y-2">
      <h3 className="text-sm font-medium text-[#ededed]">{heading}</h3>
      <div className="overflow-x-auto rounded-md border border-border bg-card">
        <div
          className="grid min-w-[500px] items-center border-b border-border bg-[#ECEBEB] px-3 py-1.5 text-[10px] uppercase text-[#666666] dark:bg-[#1C211E] dark:text-[#9AA5A0]"
          style={{ gridTemplateColumns: columns }}
        >
          <span>{figureHeading}</span>
          <span>Oppn.</span>
          <span>Format</span>
          <span>Date</span>
          <span aria-hidden="true" />
        </div>
        {rows.map((row) => (
          <Link
            key={row.id}
            to={row.href}
            className="grid min-h-8 min-w-[500px] items-center border-b border-border px-3 py-1.5 text-xs last:border-b-0 hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
            style={{ gridTemplateColumns: columns }}
          >
            <span className="font-semibold tabular-nums text-foreground">{row.figure}</span>
            <span className="text-foreground">{row.opponent}</span>
            <span className="text-secondary-foreground">{row.format}</span>
            <span className="text-secondary-foreground">{row.date}</span>
            <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          </Link>
        ))}
      </div>
    </section>
  );
}

function formatMonthDay(dateStr?: string | null): string {
  if (!dateStr) return '';
  const d = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatMatchOrdinal(matchNumber?: string | null, format?: string): string {
  const raw = (matchNumber ?? '').trim();
  if (!raw) return format || 'Match';
  if (/^\d+$/.test(raw)) {
    const n = Number(raw);
    const mod100 = n % 100;
    const suffix =
      mod100 >= 11 && mod100 <= 13
        ? 'th'
        : n % 10 === 1
        ? 'st'
        : n % 10 === 2
        ? 'nd'
        : n % 10 === 3
        ? 'rd'
        : 'th';
    return `${n}${suffix} ${format || 'Match'}`;
  }
  return raw;
}

function parseOversToBalls(overs: number | string | null | undefined, ballsBowled?: number | null): number {
  if (typeof ballsBowled === 'number' && ballsBowled > 0) return ballsBowled;
  const num = Number(overs ?? 0);
  if (!Number.isFinite(num) || num <= 0) return 0;
  const whole = Math.floor(num);
  const rem = Math.round((num - whole) * 10);
  return whole * 6 + Math.min(rem, 5);
}

function formatBallsAsOvers(balls: number): string {
  const whole = Math.floor(balls / 6);
  const rem = balls % 6;
  return `${whole}.${rem}`;
}

function formatAnalyticsValue(value: number | null, suffix = ''): string {
  return value === null || !Number.isFinite(value) ? '—' : `${value.toFixed(2)}${suffix}`;
}

function getMatchCompetitionFilter(match: CricketMatch): { value: string; label: string } {
  const tournamentCode = match.tournament?.short_code?.trim();
  const tournamentName = match.tournament?.name?.trim();
  const leagueCode = match.league?.code?.trim();
  const leagueName = match.league?.name?.trim();
  const rawLabel =
    tournamentCode ||
    tournamentName ||
    leagueCode ||
    leagueName ||
    match.series_name?.trim() ||
    'Other';
  const label = getDisplayCompetitionName(rawLabel);
  const value = match.tournament_id
    ? `tournament:${match.tournament_id}`
    : match.league_id
    ? `league:${match.league_id}`
    : `label:${label.toLowerCase()}`;
  return { value, label };
}

function getMatchSeasonLabel(match: CricketMatch): string {
  return match.tournament?.season?.trim() || match.season?.trim() || getMatchYear(match);
}

function buildMatchContextBreakdowns(
  entries: PlayerMatchScoreEntry[],
  getLabel: (entry: PlayerMatchScoreEntry) => string
): MatchContextBreakdown[] {
  const contextMap = new Map<string, Omit<MatchContextBreakdown, 'battingAverage' | 'strikeRate' | 'bowlingAverage' | 'economy'>>();

  for (const entry of entries) {
    const label = getLabel(entry).trim() || 'Unknown';
    const key = label.toLowerCase();
    let stats = contextMap.get(key);
    if (!stats) {
      stats = {
        label,
        matches: 0,
        innings: 0,
        runs: 0,
        dismissals: 0,
        ballsFaced: 0,
        wickets: 0,
        runsConceded: 0,
        ballsBowled: 0,
      };
      contextMap.set(key, stats);
    }

    stats.matches += 1;
    for (const batting of entry.battingEntries) {
      if (batting.did_not_bat || batting.innings?.super_over) continue;
      stats.innings += 1;
      stats.runs += Number(batting.runs) || 0;
      stats.ballsFaced += Number(batting.balls) || 0;
      if (!batting.is_not_out) stats.dismissals += 1;
    }
    for (const bowling of entry.bowlingEntries) {
      if (bowling.innings?.super_over) continue;
      stats.wickets += Number(bowling.wickets) || 0;
      stats.runsConceded += Number(bowling.runs_conceded) || 0;
      stats.ballsBowled += parseOversToBalls(bowling.overs, bowling.balls_bowled);
    }
  }

  return [...contextMap.values()]
    .map((stats) => ({
      ...stats,
      battingAverage:
        stats.dismissals > 0
          ? stats.runs / stats.dismissals
          : stats.innings > 0
          ? stats.runs
          : 0,
      strikeRate: stats.ballsFaced > 0 ? (stats.runs / stats.ballsFaced) * 100 : 0,
      bowlingAverage: stats.wickets > 0 ? stats.runsConceded / stats.wickets : 0,
      economy:
        stats.ballsBowled > 0 ? stats.runsConceded / (stats.ballsBowled / 6) : 0,
    }))
    .sort((a, b) => b.matches - a.matches || a.label.localeCompare(b.label));
}

function getPlayerMatchResult(entry: PlayerMatchScoreEntry): 'W' | 'L' | null {
  const winner = entry.match.winning_team.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!winner) return null;
  const playerTeam = entry.playerTeamName.trim().toLowerCase().replace(/\s+/g, ' ');
  const opponent = entry.opponentName.trim().toLowerCase().replace(/\s+/g, ' ');
  if (winner === playerTeam) return 'W';
  if (winner === opponent) return 'L';
  return null;
}

function getDismissalLabel(entry: { dismissal_kind: string; dismissal_text: string }): string {
  const raw = entry.dismissal_kind.trim() || entry.dismissal_text.trim();
  if (!raw) return 'Unspecified';
  return raw
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function buildSeriesTitle(baseName: string, season: string, year: string): string {
  const cleanName = baseName.trim() || 'Matches';
  const cleanSeason = season.trim();
  if (cleanSeason) {
    if (cleanName.toLowerCase().includes(cleanSeason.toLowerCase())) return cleanName;
    if (year !== 'Unknown' && cleanName.includes(year)) return cleanName;
    return `${cleanName} ${cleanSeason}`;
  }
  if (year !== 'Unknown' && !cleanName.includes(year)) {
    return `${cleanName} ${year}`;
  }
  return cleanName;
}

function getSeriesBadgeMeta(shortCode: string | null | undefined, title: string) {
  const label = (shortCode || '').trim().toUpperCase() ||
    title
      .replace(/\b\d{4}(?:-\d{2,4})?\b/g, '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w[0])
      .join('')
      .slice(0, 3)
      .toUpperCase() ||
    'CR';
  let hash = 0;
  for (let i = 0; i < title.length; i += 1) {
    hash = (hash * 31 + title.charCodeAt(i)) | 0;
  }
  const theme = SERIES_BADGE_THEMES[Math.abs(hash) % SERIES_BADGE_THEMES.length];
  return { label: label.slice(0, 4), theme };
}

function findLeagueLogoUrl(
  leagues: League[],
  shortCode: string | null | undefined,
  baseName: string,
  title: string,
  badgeLabel: string
): string | null {
  const leaguesWithLogo = leagues
    .map((league) => ({ league, logo: sanitizeUrl(league.logo_url) }))
    .filter((item): item is { league: League; logo: string } => Boolean(item.logo));

  if (leaguesWithLogo.length === 0) return null;

  const stripYear = (s: string) =>
    s.replace(/\b\d{4}(?:-\d{2,4})?\b/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

  const cleanCode = stripYear(shortCode || '');
  const cleanBase = stripYear(baseName);
  const cleanTitle = stripYear(title);
  const cleanBadge = badgeLabel.trim().toLowerCase();

  // 1. Exact code match
  for (const { league, logo } of leaguesWithLogo) {
    const code = league.code.trim().toLowerCase();
    if (!code) continue;
    if ((cleanCode && code === cleanCode) || (cleanBadge && code === cleanBadge)) {
      return logo;
    }
  }

  // 2. Exact name match
  for (const { league, logo } of leaguesWithLogo) {
    const name = stripYear(league.name);
    if (!name) continue;
    if (name === cleanBase || name === cleanTitle) {
      return logo;
    }
  }

  // 3. Name contains / word-boundary code match
  for (const { league, logo } of leaguesWithLogo) {
    const name = stripYear(league.name);
    const code = league.code.trim().toLowerCase();
    if (name.length >= 3 && (cleanBase.includes(name) || cleanTitle.includes(name))) {
      return logo;
    }
    if (code.length >= 2) {
      const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`\\b${escaped}\\b`, 'i');
      if (re.test(shortCode || '') || re.test(title)) {
        return logo;
      }
    }
  }

  return null;
}

interface SeriesMatchGroup {
  key: string;
  title: string;
  year: string;
  leagueKey: string;
  dateSpan: string;
  teamPlayedFor: string;
  logoUrl: string | null;
  badgeLabel: string;
  badgeTheme: string;
  latestDate: string;
  matches: PlayerMatchScoreEntry[];
  runs: number;
  batInns: number;
  batAvg: string;
  strikeRate: string;
  wickets: number;
  ballsBowled: number;
  overs: string;
  economy: string;
  bowlAvg: string;
  showBowlingSummary: boolean;
}

interface MatchContextBreakdown {
  label: string;
  matches: number;
  innings: number;
  runs: number;
  dismissals: number;
  ballsFaced: number;
  wickets: number;
  runsConceded: number;
  ballsBowled: number;
  battingAverage: number;
  strikeRate: number;
  bowlingAverage: number;
  economy: number;
}

interface LeagueCareerGroup {
  key: string;
  label: string;
  shortCode: string;
  logoUrl: string | null;
  matches: number;
  innings: number;
  bowlingInnings: number;
  runs: number;
  notOuts: number;
  ducks: number;
  thirties: number;
  highest: string;
  avg: number;
  strikeRate: number;
  fifties: number;
  hundreds: number;
  fours: number;
  sixes: number;
  wickets: number;
  threeWickets: number;
  fiveWickets: number;
  ballsBowled: number;
  runsConceded: number;
  bestBowling: string;
  economy: number;
  bowlingAvg: number;
  bowlingStrikeRate: number;
  hasBowling: boolean;
}

interface CareerFormatRow {
  key: string;
  label: string;
  matches: number;
  battingInnings: number;
  runs: number;
  notOuts: number;
  ducks: number | null;
  thirties: number | null;
  fours: number;
  sixes: number;
  hundreds: number;
  fifties: number;
  highest: string;
  strikeRate: number;
  battingAvg: number;
  bowlingInnings: number;
  wickets: number;
  economy: number;
  bowlingAvg: number;
  bestBowling: string;
  threeWickets: number;
  fiveWickets: number;
  bowlingStrikeRate: number;
}

interface PlayerBattingColumn {
  key: string;
  label: string;
  matches: number;
  innings: number;
  runs: number;
  balls: number | '—';
  highest: string;
  average: string;
  strikeRate: string;
  notOuts: number;
  fours: number;
  sixes: number;
  ducks: number | null;
  fifties: number;
  hundreds: number;
}

function hasCareerBowlingStats(row: CareerFormatRow): boolean {
  return (
    row.bowlingInnings > 0 ||
    row.wickets > 0 ||
    row.economy > 0 ||
    row.bowlingAvg > 0 ||
    row.bowlingStrikeRate > 0 ||
    row.threeWickets > 0 ||
    row.fiveWickets > 0 ||
    !['', '0/0', '-'].includes(row.bestBowling.trim())
  );
}

function CareerStatsTable({
  title,
  rows,
  columns,
}: {
  title: string;
  rows: CareerFormatRow[];
  columns: { header: string; value: (row: CareerFormatRow) => string | number }[];
}) {
  return (
    <section className="space-y-2">
      <h2 className="font-display text-sm font-semibold text-[#1D1D1F] dark:text-white">
        {title}
      </h2>
      <div className="overflow-x-auto rounded-xl border border-black/[0.08] bg-white dark:border-white/[0.08] dark:bg-[#1A1C1B]">
        <table className="w-full min-w-[760px] border-collapse text-xs sm:text-[13px]">
          <thead className="bg-[#F4F4F2] text-[#6E6E73] dark:bg-[#202321] dark:text-[#A1A1AA]">
            <tr>
              {columns.map((column, index) => (
                <th
                  key={column.header}
                  scope="col"
                  className={`whitespace-nowrap px-3 py-3 font-medium ${
                    index === 0 ? 'text-left' : 'text-right'
                  }`}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.key}
                className="border-t border-black/[0.06] text-[#1D1D1F] hover:bg-[#F8F8F6] dark:border-white/[0.06] dark:text-[#E5E5EA] dark:hover:bg-white/[0.03]"
              >
                {columns.map((column, index) => (
                  <td
                    key={column.header}
                    className={`whitespace-nowrap px-3 py-3 proportional-nums ${
                      index === 0
                        ? 'text-left font-medium'
                        : 'text-right'
                    }`}
                  >
                    {column.value(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function MatchContextBreakdownTable({
  title,
  rows,
}: {
  title: string;
  rows: MatchContextBreakdown[];
}) {
  return (
    <div className="min-w-0 space-y-2">
      <h3 className="text-sm font-semibold text-[#1D1D1F] dark:text-white">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">No match data available.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] border-collapse text-xs">
            <thead>
              <tr className="border-b border-black/[0.08] dark:border-white/[0.08] text-[#6E6E73] dark:text-[#A1A1AA]">
                {['Opponent / Venue', 'Mat', 'Runs', 'Avg', 'SR', 'Wkts', 'Bowl Avg', 'Econ'].map(
                  (label) => (
                    <th key={label} className="px-2 py-2 text-right first:text-left font-medium">
                      {label}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.label}
                  className="border-b border-black/[0.05] dark:border-white/[0.06] text-[#1D1D1F] dark:text-[#E5E5EA]"
                >
                  <td className="px-2 py-2 font-medium">{row.label}</td>
                  <td className="px-2 py-2 text-right">{row.matches}</td>
                  <td className="px-2 py-2 text-right">{row.runs}</td>
                  <td className="px-2 py-2 text-right">
                    {row.innings > 0 ? row.battingAverage.toFixed(2) : '—'}
                  </td>
                  <td className="px-2 py-2 text-right">
                    {row.ballsFaced > 0 ? row.strikeRate.toFixed(2) : '—'}
                  </td>
                  <td className="px-2 py-2 text-right">{row.wickets}</td>
                  <td className="px-2 py-2 text-right">
                    {row.wickets > 0 ? row.bowlingAverage.toFixed(2) : '—'}
                  </td>
                  <td className="px-2 py-2 text-right">
                    {row.ballsBowled > 0 ? row.economy.toFixed(2) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function MatchCategoryCountTable({ title, rows }: { title: string; rows: { label: string; count: number }[] }) {
  return (
    <div className="min-w-0 space-y-2">
      <h3 className="text-sm font-semibold text-[#1D1D1F] dark:text-white">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">No dismissal data available.</p>
      ) : (
        <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
          {rows.map((row) => (
            <div
              key={row.label}
              className="flex items-center justify-between gap-3 py-1.5 text-xs text-[#1D1D1F] dark:text-[#E5E5EA]"
            >
              <span>{row.label}</span>
              <span className="font-semibold">{row.count}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AnalyticsMetricGroup({
  title,
  metrics,
}: {
  title: string;
  metrics: { label: string; value: string }[];
}) {
  return (
    <section className="space-y-1.5">
      <h3 className="text-sm font-semibold text-[#1D1D1F] dark:text-white">{title}</h3>
      <dl className="grid grid-cols-2 sm:grid-cols-3 gap-px bg-black/[0.06] dark:bg-white/[0.08]">
        {metrics.map((metric) => (
          <div
            key={metric.label}
            className="min-w-0 px-2.5 py-2 bg-white dark:bg-[#1A1C1B]"
          >
            <dt className="text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">{metric.label}</dt>
            <dd className="text-sm font-semibold proportional-nums text-[#1D1D1F] dark:text-[#F5F5F7]">
              {metric.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function PerformanceSplitTable({
  title,
  rows,
}: {
  title: string;
  rows: PlayerMatchAnalyticsSplit[];
}) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold text-[#1D1D1F] dark:text-white">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">No match-log data available.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-xs">
            <thead>
              <tr className="border-b border-black/[0.08] dark:border-white/[0.08] text-[#6E6E73] dark:text-[#A1A1AA]">
                {['Split', 'Mat', 'Runs', 'Avg', 'SR', 'HS', 'Wkts', 'Bowl Avg', 'Econ', 'BBI'].map(
                  (label) => (
                    <th key={label} className="px-2 py-2 text-right first:text-left font-medium">
                      {label}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.label}
                  className="border-b border-black/[0.05] dark:border-white/[0.06] text-[#1D1D1F] dark:text-[#E5E5EA]"
                >
                  <td className="px-2 py-2 font-medium">{row.label}</td>
                  <td className="px-2 py-2 text-right proportional-nums">{row.matches}</td>
                  <td className="px-2 py-2 text-right proportional-nums">{row.runs}</td>
                  <td className="px-2 py-2 text-right proportional-nums">{row.battingAverage?.toFixed(2) ?? '—'}</td>
                  <td className="px-2 py-2 text-right proportional-nums">{row.strikeRate?.toFixed(2) ?? '—'}</td>
                  <td className="px-2 py-2 text-right">{row.highestScore ?? '—'}</td>
                  <td className="px-2 py-2 text-right proportional-nums">{row.wickets}</td>
                  <td className="px-2 py-2 text-right proportional-nums">
                    {row.bowlingAverage?.toFixed(2) ?? '—'}
                  </td>
                  <td className="px-2 py-2 text-right proportional-nums">{row.economy?.toFixed(2) ?? '—'}</td>
                  <td className="px-2 py-2 text-right">{row.bestBowling ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function PlayerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data: player, isLoading, isError, error } = usePlayerById(id);
  const { data: matchScores = [] } = usePlayerMatchScores(id);
  const { data: leagues = [] } = useLeagues(false);
  const [selectedFormat, setSelectedFormat] = useState<CricketFormat>('T20');
  const [selectedCareerStatsKey, setSelectedCareerStatsKey] = useState<string | null>(null);
  const [activePageTab, setActivePageTab] = useState<
    'info' | 'batting' | 'bowling' | 'career'
  >('info');
  const [tournamentTabs, setTournamentTabs] = useState<Record<string, 'batting' | 'bowling'>>({});
  const [seriesCraftTabs, setSeriesCraftTabs] = useState<Record<string, 'batting' | 'bowling'>>({});
  const [expandedSeries, setExpandedSeries] = useState<Record<string, boolean>>({});
  const [failedPlayerImageUrl, setFailedPlayerImageUrl] = useState<string | null>(null);
  const [matchLeagueFilter, setMatchLeagueFilter] = useState('all');
  const [matchSeasonFilter, setMatchSeasonFilter] = useState('all');
  const [matchOpponentFilter, setMatchOpponentFilter] = useState('all');
  const [matchVenueFilter, setMatchVenueFilter] = useState('all');

  const availableFormats = useMemo(() => {
    const base = player ? getAvailablePlayerFormats(player) : [];
    const set = new Set<CricketFormat>(base);
    for (const ms of matchScores) {
      if (ms.match.format) set.add(ms.match.format);
    }
    return set.size > 0 ? [...set] : base;
  }, [player, matchScores]);

  useEffect(() => {
    if (player && availableFormats.length > 0 && !availableFormats.includes(selectedFormat)) {
      setSelectedFormat(availableFormats[0]);
    }
  }, [player?.id, availableFormats.join(',')]);

  const activeFormat = availableFormats.includes(selectedFormat)
    ? selectedFormat
    : availableFormats[0] ?? 'T20';

  const formatMatchScores = useMemo(
    () => matchScores.filter((entry) => entry.match.format === activeFormat),
    [matchScores, activeFormat]
  );

  const matchFilterOptions = useMemo(() => {
    const competitions = new Map<string, string>();
    const seasons = new Set<string>();
    const opponents = new Map<string, string>();
    const venues = new Map<string, string>();

    for (const entry of matchScores) {
      const competition = getMatchCompetitionFilter(entry.match);
      competitions.set(competition.value, competition.label);
      seasons.add(getMatchSeasonLabel(entry.match));
      const opponent = entry.opponentName.trim();
      if (opponent) opponents.set(opponent.toLowerCase(), opponent);
      const venue = entry.match.venue.trim();
      if (venue) venues.set(venue.toLowerCase(), venue);
    }

    const sortOptions = (options: Map<string, string>) =>
      [...options.entries()]
        .map(([value, label]) => ({ value, label }))
        .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));

    return {
      competitions: sortOptions(competitions),
      seasons: [...seasons].sort((a, b) => b.localeCompare(a, undefined, { numeric: true })),
      opponents: sortOptions(opponents),
      venues: sortOptions(venues),
    };
  }, [matchScores]);

  const filteredFormatMatchScores = useMemo(
    () =>
      formatMatchScores.filter((entry) => {
        const competition = getMatchCompetitionFilter(entry.match);
        const season = getMatchSeasonLabel(entry.match);
        const opponent = entry.opponentName.trim().toLowerCase();
        const venue = entry.match.venue.trim().toLowerCase();
        return (
          (matchLeagueFilter === 'all' || competition.value === matchLeagueFilter) &&
          (matchSeasonFilter === 'all' || season === matchSeasonFilter) &&
          (matchOpponentFilter === 'all' || opponent === matchOpponentFilter) &&
          (matchVenueFilter === 'all' || venue === matchVenueFilter)
        );
      }),
    [
      formatMatchScores,
      matchLeagueFilter,
      matchOpponentFilter,
      matchSeasonFilter,
      matchVenueFilter,
    ]
  );
  const matchAnalytics = useMemo(
    () => calculatePlayerMatchAnalytics(filteredFormatMatchScores),
    [filteredFormatMatchScores]
  );

  const groupedMatchScores = useMemo<SeriesMatchGroup[]>(() => {
    const map = new Map<string, PlayerMatchScoreEntry[]>();

    for (const entry of formatMatchScores) {
      const m = entry.match;
      const baseName = getDisplayCompetitionName(
        m.tournament?.name?.trim() ||
        m.series_name?.trim() ||
        m.tournament?.short_code?.trim() ||
        `${getMatchDisplayFormat(m)} Matches`
      );
      const season = (m.tournament?.season || m.season || '').trim();
      const year = getMatchYear(m);
      const seasonKey = season || year;
      const key = `${baseName.toLowerCase()}::${seasonKey.toLowerCase()}`;
      const list = map.get(key);
      if (list) {
        list.push(entry);
      } else {
        map.set(key, [entry]);
      }
    }

    const groups: SeriesMatchGroup[] = [];
    for (const [key, list] of map.entries()) {
      const sorted = [...list].sort((a, b) =>
        (b.match.match_date || '').localeCompare(a.match.match_date || '')
      );
      const sample = sorted[0].match;
      const baseName = getDisplayCompetitionName(
        sample.tournament?.name?.trim() ||
        sample.series_name?.trim() ||
        sample.tournament?.short_code?.trim() ||
        `${getMatchDisplayFormat(sample)} Matches`
      );
      const season = (sample.tournament?.season || sample.season || '').trim();
      const year = getMatchYear(sample);
      const title = buildSeriesTitle(baseName, season, year);
      const badge = getSeriesBadgeMeta(sample.tournament?.short_code, title);
      const logoUrl = findLeagueLogoUrl(
        leagues,
        sample.tournament?.short_code,
        baseName,
        title,
        badge.label
      );

      const dated = sorted
        .map((e) => e.match.match_date)
        .filter((d): d is string => Boolean(d))
        .sort();
      const minDate = dated[0] ?? '';
      const maxDate = dated[dated.length - 1] ?? '';
      const dateSpan =
        minDate && maxDate
          ? minDate === maxDate
            ? formatMonthDay(minDate)
            : `${formatMonthDay(minDate)} - ${formatMonthDay(maxDate)}`
          : '';

      const teamCounts = new Map<string, number>();
      for (const e of sorted) {
        const code = toShortTeamCode(e.playerTeamName);
        if (code && code !== 'TBD') {
          teamCounts.set(code, (teamCounts.get(code) ?? 0) + 1);
        }
      }
      const teamPlayedFor =
        [...teamCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';

      let runs = 0;
      let ballsFaced = 0;
      let batInns = 0;
      let dismissals = 0;
      let wickets = 0;
      let runsConceded = 0;
      let ballsBowled = 0;

      for (const e of sorted) {
        for (const b of e.battingEntries) {
          if (b.did_not_bat) continue;
          batInns += 1;
          runs += Number(b.runs) || 0;
          ballsFaced += Number(b.balls) || 0;
          if (!b.is_not_out) dismissals += 1;
        }
        for (const bw of e.bowlingEntries) {
          wickets += Number(bw.wickets) || 0;
          runsConceded += Number(bw.runs_conceded) || 0;
          ballsBowled += parseOversToBalls(bw.overs, bw.balls_bowled);
        }
      }

      const batAvg =
        dismissals > 0 ? (runs / dismissals).toFixed(2) : batInns > 0 ? runs.toFixed(2) : '0.00';
      const strikeRate = ballsFaced > 0 ? ((runs / ballsFaced) * 100).toFixed(2) : '0.00';
      const overs = formatBallsAsOvers(ballsBowled);
      const economy = ballsBowled > 0 ? (runsConceded / (ballsBowled / 6)).toFixed(2) : '0.00';
      const bowlAvg = wickets > 0 ? (runsConceded / wickets).toFixed(2) : '0.00';

      const showBowlingSummary =
        player?.role === 'BOWL' &&
        batInns <= 1 &&
        runs < 10 &&
        (wickets > 0 || ballsBowled > 0);

      const leagueInfo = getMatchLeagueInfo(sample);

      groups.push({
        key,
        title,
        year,
        leagueKey: leagueInfo.key,
        dateSpan,
        teamPlayedFor,
        logoUrl,
        badgeLabel: badge.label,
        badgeTheme: badge.theme,
        latestDate: maxDate,
        matches: sorted,
        runs,
        batInns,
        batAvg,
        strikeRate,
        wickets,
        ballsBowled,
        overs,
        economy,
        bowlAvg,
        showBowlingSummary,
      });
    }

    return groups.sort((a, b) => b.latestDate.localeCompare(a.latestDate));
  }, [formatMatchScores, leagues, player?.role]);

  const careerContextBreakdowns = useMemo(
    () => ({
      opponents: buildMatchContextBreakdowns(
        filteredFormatMatchScores,
        (entry) => entry.opponentName
      ),
      venues: buildMatchContextBreakdowns(
        filteredFormatMatchScores,
        (entry) => entry.match.venue
      ),
    }),
    [filteredFormatMatchScores]
  );

  const dismissalBreakdowns = useMemo(() => {
    const battingKinds = new Map<string, number>();
    const bowlingKinds = new Map<string, number>();
    const batterHands = new Map<string, number>();

    for (const entry of filteredFormatMatchScores) {
      for (const batting of entry.battingEntries) {
        if (batting.did_not_bat || batting.is_not_out || batting.innings?.super_over) continue;
        const label = getDismissalLabel(batting);
        battingKinds.set(label, (battingKinds.get(label) ?? 0) + 1);
      }

      for (const wicket of entry.bowlingWicketEntries) {
        if (wicket.innings?.super_over) continue;
        const label = getDismissalLabel(wicket);
        bowlingKinds.set(label, (bowlingKinds.get(label) ?? 0) + 1);
        const style = wicket.battingStyle?.toLowerCase() ?? '';
        const hand = style.includes('left')
          ? 'Left-hand batter'
          : style.includes('right')
          ? 'Right-hand batter'
          : '';
        if (hand) batterHands.set(hand, (batterHands.get(hand) ?? 0) + 1);
      }
    }

    const toRows = (counts: Map<string, number>) =>
      [...counts.entries()]
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

    return {
      batting: toRows(battingKinds),
      bowling: toRows(bowlingKinds),
      batterHands: toRows(batterHands),
    };
  }, [filteredFormatMatchScores]);

  const leagueCareerGroups = useMemo<LeagueCareerGroup[]>(() => {
    const map = new Map<
      string,
      {
        label: string;
        shortCode: string;
        entries: PlayerMatchScoreEntry[];
      }
    >();

    for (const entry of formatMatchScores) {
      const info = getMatchLeagueInfo(entry.match);
      const existing = map.get(info.key);
      if (existing) {
        existing.entries.push(entry);
      } else {
        map.set(info.key, {
          label: info.label,
          shortCode: info.shortCode,
          entries: [entry],
        });
      }
    }

    const result: LeagueCareerGroup[] = [];
    for (const [key, group] of map.entries()) {
      const uniqueMatchIds = new Set<string>();
      let innings = 0;
      let bowlingInnings = 0;
      let notOuts = 0;
      let ducks = 0;
      let thirties = 0;
      let runs = 0;
      let ballsFaced = 0;
      let fours = 0;
      let sixes = 0;
      let fifties = 0;
      let hundreds = 0;
      let highestRuns = -1;
      let highestNotOut = false;

      let wickets = 0;
      let threeWickets = 0;
      let fiveWickets = 0;
      let runsConceded = 0;
      let ballsBowled = 0;
      let bestWickets = -1;
      let bestRuns = Number.POSITIVE_INFINITY;

      for (const entry of group.entries) {
        uniqueMatchIds.add(entry.match.id);

        for (const b of entry.battingEntries) {
          if (b.did_not_bat || b.innings?.super_over) continue;
          const r = Number(b.runs) || 0;
          innings += 1;
          runs += r;
          ballsFaced += Number(b.balls) || 0;
          fours += Number(b.fours) || 0;
          sixes += Number(b.sixes) || 0;
          if (b.is_not_out) notOuts += 1;
          else if (r === 0) ducks += 1;
          if (r >= 100) hundreds += 1;
          else if (r >= 50) fifties += 1;
          else if (r >= 30) thirties += 1;
          if (r > highestRuns || (r === highestRuns && b.is_not_out && !highestNotOut)) {
            highestRuns = r;
            highestNotOut = Boolean(b.is_not_out);
          }
        }

        for (const bw of entry.bowlingEntries) {
          if (bw.innings?.super_over) continue;
          const w = Number(bw.wickets) || 0;
          const rc = Number(bw.runs_conceded) || 0;
          bowlingInnings += 1;
          wickets += w;
          if (w >= 5) fiveWickets += 1;
          else if (w === 3) threeWickets += 1;
          runsConceded += rc;
          ballsBowled += parseOversToBalls(bw.overs, bw.balls_bowled);
          if (w > bestWickets || (w === bestWickets && rc < bestRuns)) {
            bestWickets = w;
            bestRuns = rc;
          }
        }
      }

      const dismissals = innings - notOuts;
      const avg = dismissals > 0 ? runs / dismissals : innings > 0 ? runs : 0;
      const strikeRate = ballsFaced > 0 ? (runs / ballsFaced) * 100 : 0;
      const highest = highestRuns >= 0 ? `${highestRuns}${highestNotOut ? '*' : ''}` : '0';
      const bestBowling = bestWickets >= 0 && Number.isFinite(bestRuns) ? `${bestWickets}/${bestRuns}` : '0/0';
      const economy = ballsBowled > 0 ? runsConceded / (ballsBowled / 6) : 0;
      const bowlingAvg = wickets > 0 ? runsConceded / wickets : 0;
      const hasBowling = wickets > 0 || ballsBowled > 0;
      const logoUrl = findLeagueLogoUrl(
        leagues,
        group.shortCode,
        group.label,
        group.label,
        group.shortCode
      );

      result.push({
        key,
        label: group.label,
        shortCode: group.shortCode,
        logoUrl,
        matches: uniqueMatchIds.size,
        innings,
        bowlingInnings,
        runs,
        notOuts,
        ducks,
        thirties,
        highest,
        avg,
        strikeRate,
        fifties,
        hundreds,
        fours,
        sixes,
        wickets,
        threeWickets,
        fiveWickets,
        ballsBowled,
        runsConceded,
        bestBowling,
        economy,
        bowlingAvg,
        bowlingStrikeRate: wickets > 0 ? ballsBowled / wickets : 0,
        hasBowling,
      });
    }

    return result.sort((a, b) => b.matches - a.matches);
  }, [formatMatchScores, leagues]);

  const careerFormatRows = useMemo<CareerFormatRow[]>(() => {
    if (!player) return [];

    const formatRows = availableFormats.flatMap((format) => {
      const stats = getPlayerFormatStats(player, format);
      const hasLeagueBreakdown = format === activeFormat && leagueCareerGroups.length > 0;
      if (
        hasLeagueBreakdown ||
        (stats.matches === 0 && stats.runs === 0 && stats.wickets === 0)
      ) {
        return [];
      }

      const provenance = player.stats_provenance?.[format];
      const battingEntries = matchScores
        .filter((entry) => entry.match.format === format)
        .flatMap((entry) =>
          entry.battingEntries.filter(
            (batting) => !batting.did_not_bat && !batting.innings?.super_over
          )
        );
      const bowlingInnings = matchScores.reduce(
        (count, entry) =>
          entry.match.format === format
            ? count + entry.bowlingEntries.filter((bowling) => !bowling.innings?.super_over).length
            : count,
        0
      );

      return [{
        key: format,
        label: format === 'TEST' ? 'Test' : format,
        matches: stats.matches,
        battingInnings: stats.innings,
        runs: stats.runs,
        notOuts: stats.not_outs,
        ducks: battingEntries.length
          ? battingEntries.filter((batting) => !batting.is_not_out && Number(batting.runs) === 0).length
          : null,
        thirties: battingEntries.length
          ? battingEntries.filter((batting) => Number(batting.runs) >= 30 && Number(batting.runs) < 50).length
          : null,
        fours: stats.fours,
        sixes: stats.sixes,
        hundreds: stats.hundreds,
        fifties: stats.fifties,
        highest: stats.highest,
        strikeRate: stats.strike_rate,
        battingAvg: stats.avg,
        bowlingInnings,
        wickets: stats.wickets,
        economy: stats.economy,
        bowlingAvg: stats.bowling_avg,
        bestBowling: stats.best_bowling,
        threeWickets: provenance?.three_wickets ?? 0,
        fiveWickets: provenance?.five_wickets ?? 0,
        bowlingStrikeRate: provenance?.bowling_strike_rate ?? 0,
      }];
    });

    const leagueRows = leagueCareerGroups.map((group) => ({
      key: `${activeFormat}-${group.key}`,
      label: group.shortCode || group.label,
      matches: group.matches,
      battingInnings: group.innings,
      runs: group.runs,
      notOuts: group.notOuts,
      ducks: group.ducks,
      thirties: group.thirties,
      fours: group.fours,
      sixes: group.sixes,
      hundreds: group.hundreds,
      fifties: group.fifties,
      highest: group.highest,
      strikeRate: group.strikeRate,
      battingAvg: group.avg,
      bowlingInnings: group.bowlingInnings,
      wickets: group.wickets,
      economy: group.economy,
      bowlingAvg: group.bowlingAvg,
      bestBowling: group.bestBowling,
      threeWickets: group.threeWickets,
      fiveWickets: group.fiveWickets,
      bowlingStrikeRate: group.bowlingStrikeRate,
    }));

    return [...leagueRows, ...formatRows];
  }, [activeFormat, availableFormats, leagueCareerGroups, matchScores, player]);
  const activeCareerStatsKey = careerFormatRows.some((row) => row.key === selectedCareerStatsKey)
    ? selectedCareerStatsKey
    : null;
  const visibleCareerFormatRows = activeCareerStatsKey
    ? careerFormatRows.filter((row) => row.key === activeCareerStatsKey)
    : careerFormatRows;
  const careerBowlingRows = visibleCareerFormatRows.filter(hasCareerBowlingStats);

  if (!isSupabaseConfigured) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <SetupBanner />
      </main>
    );
  }

  if (isLoading) {
    return (
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="h-9 w-40 rounded-xl bg-black/[0.05] dark:bg-white/[0.06]" />
        <div className="apple-card bg-white h-56" />
        <div className="apple-card bg-white h-64" />
      </main>
    );
  }

  if (isError || !player) {
    return (
      <main className="max-w-2xl mx-auto px-4 sm:px-6 py-12">
        <div className="apple-card bg-[#FEECEE] border-[#FF3B30]/20 p-8 space-y-4">
          <h1 className="font-display text-2xl text-[#1D1D1F]">Player Not Found</h1>
          <p className="text-sm text-[#1D1D1F]">
            {isError && error instanceof Error
              ? error.message
              : 'This player record does not exist or could not be loaded.'}
          </p>
          <Link to="/players" className="inline-block apple-btn-white px-5 py-2.5 text-xs">
            Back to Players
          </Link>
        </div>
      </main>
    );
  }

  const playerImageUrl = sanitizeUrl(player.image_url);
  const playerImageFailed = Boolean(playerImageUrl && failedPlayerImageUrl === playerImageUrl);
  const roleMeta = ROLE_META[player.role];
  const assignedTeams: PlayerTeamSummary[] =
    player.teams && player.teams.length > 0
      ? player.teams
      : player.team
      ? [player.team]
      : [];
  const leagueCodes = Array.from(
    new Set(
      [player.league?.code, ...assignedTeams.map((t) => t.league?.code)].filter(
        (code): code is string => Boolean(code)
      )
    )
  );
  const builderLeagueCode = player.league?.code ?? leagueCodes[0] ?? 'IPL';
  const isBowler = player.role === 'BOWL';
  const isBatterOrWicketKeeper = player.role === 'BAT' || player.role === 'WK';

  const formatStats = getPlayerFormatStats(player, activeFormat);
  const battingFormatOrder: CricketFormat[] = ['TEST', 'ODI', 'T20', 'T20I', 'T10'];
  const battingFormatColumns: PlayerBattingColumn[] = battingFormatOrder
    .filter((format) => availableFormats.includes(format))
    .map((format) => {
      const stats = getPlayerFormatStats(player, format);
      const formatEntries = matchScores.filter((entry) => entry.match.format === format);
      const battingEntries = formatEntries.flatMap((entry) =>
        entry.battingEntries.filter(
          (batting) => !batting.did_not_bat && !batting.innings?.super_over
        )
      );
      const hasCompleteBattingDetails = battingEntries.length === stats.innings;

      return {
        key: format,
        label: format,
        matches: stats.matches,
        innings: stats.innings,
        runs: stats.runs,
        balls: hasCompleteBattingDetails
          ? battingEntries.reduce((total, batting) => total + (Number(batting.balls) || 0), 0)
          : '—',
        highest: stats.highest || '0',
        average: stats.avg.toFixed(2),
        strikeRate: stats.strike_rate.toFixed(2),
        notOuts: stats.not_outs,
        fours: stats.fours,
        sixes: stats.sixes,
        ducks: hasCompleteBattingDetails
          ? battingEntries.filter((batting) => !batting.is_not_out && Number(batting.runs) === 0)
              .length
          : null,
        fifties: stats.fifties,
        hundreds: stats.hundreds,
      };
    });
  const scorecardLeagueGroups = new Map<string, PlayerMatchScoreEntry[]>();
  for (const entry of matchScores) {
    const leagueCode = getMatchLeagueInfo(entry.match).shortCode.toUpperCase();
    if (leagueCode === 'OTHER') continue;
    const entries = scorecardLeagueGroups.get(leagueCode) ?? [];
    entries.push(entry);
    scorecardLeagueGroups.set(leagueCode, entries);
  }
  const leagueBattingColumns: PlayerBattingColumn[] = [...scorecardLeagueGroups.entries()].map(
    ([leagueCode, entries]) => {
      const battingEntries = entries.flatMap((entry) =>
        entry.battingEntries.filter(
          (batting) => !batting.did_not_bat && !batting.innings?.super_over
        )
      );
      const runs = battingEntries.reduce(
        (total, batting) => total + (Number(batting.runs) || 0),
        0
      );
      const balls = battingEntries.reduce(
        (total, batting) => total + (Number(batting.balls) || 0),
        0
      );
      const dismissals = battingEntries.filter((batting) => !batting.is_not_out).length;
      const highest = battingEntries.reduce(
        (best, batting) => {
          const score = Number(batting.runs) || 0;
          return score > best.score || (score === best.score && batting.is_not_out)
            ? { score, notOut: Boolean(batting.is_not_out) }
            : best;
        },
        { score: 0, notOut: false }
      );

      return {
        key: `league-${leagueCode}`,
        label: leagueCode,
        matches: new Set(entries.map((entry) => entry.match.id)).size,
        innings: battingEntries.length,
        runs,
        balls,
        highest: `${highest.score}${highest.notOut ? '*' : ''}`,
        average: (dismissals > 0 ? runs / dismissals : runs).toFixed(2),
        strikeRate: (balls > 0 ? (runs / balls) * 100 : 0).toFixed(2),
        notOuts: battingEntries.filter((batting) => batting.is_not_out).length,
        fours: battingEntries.reduce(
          (total, batting) => total + (Number(batting.fours) || 0),
          0
        ),
        sixes: battingEntries.reduce(
          (total, batting) => total + (Number(batting.sixes) || 0),
          0
        ),
        ducks: battingEntries.filter(
          (batting) => !batting.is_not_out && Number(batting.runs) === 0
        ).length,
        fifties: battingEntries.filter(
          (batting) => Number(batting.runs) >= 50 && Number(batting.runs) < 100
        ).length,
        hundreds: battingEntries.filter((batting) => Number(batting.runs) >= 100).length,
      };
    }
  );
  const tournamentLeagueGroups = new Map<
    string,
    NonNullable<typeof player.recent_tournaments>
  >();
  for (const tournamentStats of player.recent_tournaments ?? []) {
    const leagueCode = tournamentStats.tournament?.short_code?.trim().toUpperCase();
    if (!leagueCode || scorecardLeagueGroups.has(leagueCode)) continue;
    const stats = tournamentLeagueGroups.get(leagueCode) ?? [];
    stats.push(tournamentStats);
    tournamentLeagueGroups.set(leagueCode, stats);
  }
  const tournamentBattingColumns: PlayerBattingColumn[] = [
    ...tournamentLeagueGroups.entries(),
  ].map(([leagueCode, tournamentStats]) => {
    const innings = tournamentStats.reduce((total, stats) => total + stats.innings, 0);
    const runs = tournamentStats.reduce((total, stats) => total + stats.runs, 0);
    const estimatedBalls = tournamentStats.reduce(
      (total, stats) =>
        total + (stats.strike_rate > 0 ? (stats.runs * 100) / stats.strike_rate : 0),
      0
    );
    const notOuts = tournamentStats.reduce((total, stats) => total + stats.not_outs, 0);
    const highest = tournamentStats.reduce(
      (best, stats) => {
        const score = Number.parseInt(stats.highest, 10) || 0;
        return score > best.score ? { score, value: stats.highest } : best;
      },
      { score: 0, value: '0' }
    );

    return {
      key: `league-${leagueCode}`,
      label: leagueCode,
      matches: tournamentStats.reduce((total, stats) => total + (stats.matches ?? 0), 0),
      innings,
      runs,
      balls: '—',
      highest: highest.value,
      average: (notOuts < innings ? runs / (innings - notOuts) : runs).toFixed(2),
      strikeRate: (estimatedBalls > 0 ? (runs / estimatedBalls) * 100 : 0).toFixed(2),
      notOuts,
      fours: tournamentStats.reduce((total, stats) => total + stats.fours, 0),
      sixes: tournamentStats.reduce((total, stats) => total + stats.sixes, 0),
      ducks: null,
      fifties: tournamentStats.reduce((total, stats) => total + stats.fifties, 0),
      hundreds: tournamentStats.reduce((total, stats) => total + stats.hundreds, 0),
    };
  });
  const battingCareerColumns = [
    ...battingFormatColumns,
    ...leagueBattingColumns,
    ...tournamentBattingColumns,
  ];
  const battingTableRows = [
    { label: 'Matches', key: 'matches' },
    { label: 'Innings', key: 'innings' },
    { label: 'Runs', key: 'runs' },
    { label: 'Balls', key: 'balls' },
    { label: 'Highest', key: 'highest' },
    { label: 'Average', key: 'average' },
    { label: 'SR', key: 'strikeRate' },
    { label: 'Not Out', key: 'notOuts' },
    { label: 'Fours', key: 'fours' },
    { label: 'Sixes', key: 'sixes' },
    { label: 'Ducks', key: 'ducks' },
    { label: '50s', key: 'fifties' },
    { label: '100s', key: 'hundreds' },
  ] as const;
  const showCareerBowling =
    !isBatterOrWicketKeeper ||
    formatStats.wickets > 0 ||
    formatStats.economy > 0 ||
    formatStats.bowling_avg > 0 ||
    (formatStats.best_bowling !== '0/0' && formatStats.best_bowling !== '-');
  const recentTournamentsForFormat = (player.recent_tournaments ?? []).filter(
    (t) => t.format === activeFormat
  );

  const battingStats = [
    { label: 'Innings', value: formatStats.innings },
    { label: 'Runs', value: formatStats.runs },
    {
      label: 'Runs/Match',
      value:
        formatStats.matches > 0
          ? (formatStats.runs / formatStats.matches).toFixed(2)
          : '—',
    },
    { label: 'Not Outs', value: formatStats.not_outs },
    { label: 'Highest Score', value: formatStats.highest || '0' },
    { label: 'Batting Avg', value: formatStats.avg.toFixed(2) },
    { label: 'Strike Rate', value: formatStats.strike_rate.toFixed(2) },
    { label: '50s', value: formatStats.fifties },
    { label: '100s', value: formatStats.hundreds },
    { label: '4s', value: formatStats.fours },
    { label: '6s', value: formatStats.sixes },
    {
      label: 'Boundary %',
      value:
        formatStats.runs > 0
          ? `${(
              ((formatStats.fours * 4 + formatStats.sixes * 6) /
                formatStats.runs) *
              100
            ).toFixed(1)}%`
          : '—',
    },
  ];

  const bowlingStats = [
    { label: 'Wickets', value: formatStats.wickets },
    { label: 'Best Bowling', value: formatStats.best_bowling || '0/0' },
    { label: 'Economy', value: formatStats.economy.toFixed(2) },
    { label: 'Bowling Avg', value: formatStats.bowling_avg.toFixed(2) },
  ];

  const overviewRows: Array<{
    label: string;
    value: string | number;
  }> = isBowler
    ? [
        { label: 'Wickets', value: formatStats.wickets },
        { label: 'Economy', value: formatStats.economy.toFixed(2) },
        { label: 'Total Runs', value: formatStats.runs },
        { label: 'Strike Rate', value: formatStats.strike_rate.toFixed(2) },
      ]
    : [
        { label: 'Total Runs', value: formatStats.runs },
        { label: 'Strike Rate', value: formatStats.strike_rate.toFixed(2) },
        { label: 'Wickets', value: formatStats.wickets },
        { label: 'Economy', value: formatStats.economy.toFixed(2) },
      ];

  const BattingBreakdownCard = (
    <section
      key="batting-career"
      className={`apple-card bg-white overflow-hidden ${
        showCareerBowling ? 'lg:col-span-7' : 'lg:col-span-12'
      }`}
    >
      <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-3.5 py-2 flex items-center justify-between gap-2">
        <h2 className="font-display text-xs font-medium text-[#1D1D1F]">
          {activeFormat} Batting Career
        </h2>
        {!isBowler && (
          <span className="text-[10px] font-medium text-[#6E6E73]">Primary Craft</span>
        )}
      </div>
      <dl className="grid grid-cols-2 sm:grid-cols-3 gap-px bg-black/[0.06] dark:bg-white/[0.08]">
        {battingStats.map((stat) => (
          <div
            key={stat.label}
            className="min-w-0 px-3.5 py-2.5 flex flex-col gap-0.5 bg-white dark:bg-[#1A1C1B] hover:bg-[#FAFAFC] dark:hover:bg-white/[0.03] transition-colors"
          >
            <dt className="text-[10px] font-normal text-[#6E6E73]">{stat.label}</dt>
            <dd className="text-[14px] font-semibold proportional-nums text-[#1D1D1F] dark:text-[#F5F5F7]">
              {stat.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );

  const BowlingBreakdownCard = (
    <section
      key="bowling-career"
      className="lg:col-span-5 apple-card bg-white overflow-hidden"
    >
      <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-3.5 py-2 flex items-center justify-between gap-2">
        <h2 className="font-display text-xs font-medium text-[#1D1D1F]">
          {activeFormat} Bowling Career
        </h2>
        {isBowler && (
          <span className="text-[10px] font-medium text-[#6E6E73]">Primary Craft</span>
        )}
      </div>
      <dl className="grid grid-cols-2 gap-px bg-black/[0.06] dark:bg-white/[0.08]">
        {bowlingStats.map((stat) => (
          <div
            key={stat.label}
            className="min-w-0 px-3.5 py-2.5 flex flex-col gap-0.5 bg-white dark:bg-[#1A1C1B] hover:bg-[#FAFAFC] dark:hover:bg-white/[0.03] transition-colors"
          >
            <dt className="text-[10px] font-normal text-[#6E6E73]">{stat.label}</dt>
            <dd className="text-[14px] font-semibold proportional-nums text-[#1D1D1F] dark:text-[#F5F5F7]">
              {stat.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );


  const recentFormMatches = [...formatMatchScores]
    .sort((a, b) => (b.match.match_date || '').localeCompare(a.match.match_date || ''))
    .slice(0, 6);
  const recentBattingForm = recentFormMatches.flatMap((entry) => {
    const activeBattingEntries = entry.battingEntries.filter((batting) => !batting.did_not_bat);
    const latestBattingEntry = activeBattingEntries[activeBattingEntries.length - 1];
    const didNotBat = entry.battingEntries.some((batting) => batting.did_not_bat);
    if (!latestBattingEntry && !didNotBat) return [];

    return [{
      ...entry,
      figureText: latestBattingEntry
        ? `${latestBattingEntry.runs}${latestBattingEntry.is_not_out ? '*' : ''} (${latestBattingEntry.balls})`
        : 'DNB',
    }];
  });
  const recentBowlingForm = recentFormMatches.flatMap((entry) => {
    const latestBowlingEntry = entry.bowlingEntries[entry.bowlingEntries.length - 1];
    if (!latestBowlingEntry) return [];

    return [{
      ...entry,
      figureText: `${latestBowlingEntry.wickets}/${latestBowlingEntry.runs_conceded} (${latestBowlingEntry.overs})`,
    }];
  });
  const recentBattingRows: RecentFormTableRow[] = recentBattingForm.slice(0, 5).map((entry) => ({
    id: entry.match.id,
    href: `/matches/${entry.match.id}`,
    figure: entry.figureText,
    opponent: toShortTeamCode(entry.opponentName),
    format: getMatchDisplayFormat(entry.match),
    date: formatDayMonth(entry.match.match_date),
  }));
  const recentBowlingRows: RecentFormTableRow[] = recentBowlingForm.slice(0, 5).map((entry) => ({
    id: entry.match.id,
    href: `/matches/${entry.match.id}`,
    figure: entry.figureText,
    opponent: toShortTeamCode(entry.opponentName),
    format: getMatchDisplayFormat(entry.match),
    date: formatDayMonth(entry.match.match_date),
  }));

  const roleChipLabel =
    player.role === 'WK' ? 'WicketKeeper Batter' : roleMeta.fullName;

  const secondChipLabel =
    player.overall_rating !== null && player.overall_rating !== undefined
      ? `OVR ${player.overall_rating} · ${activeFormat}`
      : assignedTeams.length > 0
      ? `${assignedTeams.map((t) => t.short_code).join(' · ')} · ${activeFormat}`
      : `${builderLeagueCode} · ${activeFormat}`;

  const playerFullName = player.full_name?.trim() || player.name;
  const bornValue = formatBirthDate(player.date_of_birth);

  const FormatSelector =
    availableFormats.length > 1 ? (
      <div className="inline-flex flex-wrap items-center gap-0.5 rounded-lg bg-black/[0.05] dark:bg-white/[0.08] p-0.5">
        {availableFormats.map((fmt) => (
          <button
            key={fmt}
            type="button"
            onClick={() => setSelectedFormat(fmt)}
            className={`px-2.5 py-0.5 rounded-md text-[10px] font-medium transition-colors cursor-pointer ${
              activeFormat === fmt
                ? 'apple-segment-active'
                : 'text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
            }`}
          >
            {fmt}
          </button>
        ))}
      </div>
    ) : null;

  return (
    <main className="min-h-screen w-full bg-background pb-8 font-normal text-foreground">
      <section className="bg-card text-card-foreground">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-3 py-2.5 sm:px-6 sm:py-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-secondary text-sm font-medium text-foreground sm:h-14 sm:w-14">
            {playerImageUrl && !playerImageFailed ? (
              <img
                src={playerImageUrl}
                alt={player.name}
                loading="eager"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setFailedPlayerImageUrl(playerImageUrl)}
                className="h-full w-full object-cover"
              />
            ) : (
              playerFullName
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((part) => part[0])
                .join('')
                .toUpperCase()
            )}
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-lg font-semibold leading-tight text-foreground sm:text-xl">
              {playerFullName}
            </h1>
            <div className="mt-1 inline-flex items-center gap-1.5 rounded-sm bg-[#009270] px-2 py-0.5 text-xs text-white dark:bg-[#007A5E]">
              <NationalityFlag nationality={player.nationality} size="sm" />
              <span>{player.nationality || 'Nationality not listed'}</span>
            </div>
            <p className="mt-1 text-xs text-secondary-foreground">{roleChipLabel}</p>
          </div>
        </div>
      </section>

      <div className="border-b border-border bg-[#F4F5F4] dark:bg-[#1F2623]">
        <div
          role="tablist"
          aria-label="Player sections"
          className="mx-auto flex max-w-7xl items-center overflow-x-auto px-4 sm:px-8"
        >
          {(
            [
              { key: 'info', label: 'Info' },
              { key: 'batting', label: 'Batting' },
              { key: 'bowling', label: 'Bowling' },
              { key: 'career', label: 'Career' },
            ] as const
          ).map((tab) => {
            const isActive = activePageTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActivePageTab(tab.key)}
                className={`relative min-w-20 flex-1 shrink-0 py-2 text-xs font-medium transition-colors ${
                  isActive
                    ? 'text-primary'
                    : 'text-secondary-foreground hover:text-foreground dark:hover:text-white'
                }`}
              >
                {tab.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-[#009270] dark:bg-[#4DA3FF]"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div
        className={`mx-auto w-full ${
          activePageTab === 'batting'
            ? 'w-full space-y-3 p-0'
            : 'max-w-5xl space-y-4 px-3 py-3 sm:px-6 sm:py-4'
        }`}
      >

      {activePageTab === 'batting' && (
        <section className="w-full">
          <div className="w-full overflow-x-auto bg-background">
              <table
                className="w-full table-fixed border-collapse bg-white text-xs dark:bg-[#3A3A3A]"
                style={{
                  minWidth: `${Math.max(440, 152 + battingCareerColumns.length * 72)}px`,
                }}
              >
                <colgroup>
                  <col className="w-[32%]" />
                  {battingCareerColumns.map((column) => (
                    <col key={column.key} />
                  ))}
                </colgroup>
                <thead>
                  <tr className="border-b border-[#EAEAEA] bg-[#F4F5F4] dark:border-[#292929] dark:bg-[#333333]">
                    <th
                      scope="col"
                      className="sticky left-0 z-10 bg-[#F4F5F4] px-2 py-2 text-left text-xs font-medium text-foreground dark:bg-[#333333] dark:text-[#E0E0E0]"
                    >
                      Batting
                    </th>
                    {battingCareerColumns.map((column) => (
                      <th
                        key={column.key}
                        scope="col"
                        className="whitespace-nowrap px-1.5 py-2 text-right text-xs font-medium text-secondary-foreground dark:text-[#BDBDBD]"
                      >
                        {column.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {battingTableRows.map((row) => (
                    <tr
                      key={row.label}
                      className="border-b border-[#EAEAEA] last:border-b-0 dark:border-[#292929]"
                    >
                      <th
                        scope="row"
                        className="sticky left-0 z-10 whitespace-nowrap bg-white px-2 py-2.5 text-left text-xs font-normal text-foreground dark:bg-[#3A3A3A] dark:text-[#E0E0E0]"
                      >
                        {row.label}
                      </th>
                      {battingCareerColumns.map((column) => (
                        <td
                          key={column.key}
                          className="whitespace-nowrap px-1.5 py-2.5 text-right text-xs text-secondary-foreground dark:text-[#BDBDBD]"
                        >
                          {column[row.key] ?? '—'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-secondary-foreground">Recent form format</span>
            {FormatSelector}
          </div>
          <RecentFormTable
            heading="Recent form"
            figureHeading="Score"
            rows={recentBattingRows}
          />
        </section>
      )}

      {activePageTab === 'bowling' && (
        <section className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-foreground">
              {activeFormat} bowling
            </h2>
            {FormatSelector}
          </div>
          <section className="overflow-hidden rounded-md border border-border bg-card">
            <dl className="grid grid-cols-2 gap-px bg-white/[0.08] sm:grid-cols-4">
              {bowlingStats.map((stat) => (
                <div
                  key={stat.label}
                  className="flex min-h-16 flex-col justify-center gap-1 bg-card px-3 py-2.5"
                >
                  <dt className="text-xs text-secondary-foreground">{stat.label}</dt>
                  <dd className="text-[13px] font-semibold tabular-nums text-foreground">
                    {stat.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
          <RecentFormTable
            heading="Recent form"
            figureHeading="Wickets"
            rows={recentBowlingRows}
          />
        </section>
      )}

      {/* CAREER TAB */}
      {activePageTab === 'career' && (
        <div className="space-y-5">
          {/* Overall rating */}
          {player.overall_rating !== null && player.overall_rating !== undefined && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-md border border-black/[0.08] bg-white px-3 py-2 text-[12px] font-medium text-[#1D1D1F] dark:border-white/[0.08] dark:bg-[#1A1C1B] dark:text-[#F5F5F7]">
                {secondChipLabel}
              </span>
            </div>
          )}

          {/* Career stats by format */}
          {careerFormatRows.length > 0 ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-sm font-semibold text-[#1D1D1F] dark:text-white">
                  Career Stats
                </h2>
                {careerFormatRows.length > 1 && (
                  <div
                    role="group"
                    aria-label="Filter career stats by format"
                    className="apple-segmented inline-flex max-w-full flex-nowrap items-center gap-0.5 overflow-x-auto rounded-full"
                  >
                    <span className="shrink-0 px-2 text-[10px] font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
                      Format
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedCareerStatsKey(null)}
                      aria-pressed={activeCareerStatsKey === null}
                      className={`shrink-0 cursor-pointer rounded-full px-3 py-1 text-[10px] font-medium transition-colors ${
                        activeCareerStatsKey === null
                          ? 'apple-segment-active'
                          : 'text-[#6E6E73] hover:bg-black/[0.04] hover:text-[#1D1D1F] dark:text-[#A1A1AA] dark:hover:bg-white/[0.05] dark:hover:text-white'
                      }`}
                    >
                      All
                    </button>
                    {careerFormatRows.map((row) => (
                      <button
                        key={row.key}
                        type="button"
                        onClick={() => setSelectedCareerStatsKey(row.key)}
                        aria-pressed={activeCareerStatsKey === row.key}
                        className={`shrink-0 cursor-pointer rounded-full px-3 py-1 text-[10px] font-medium transition-colors ${
                          activeCareerStatsKey === row.key
                            ? 'apple-segment-active'
                            : 'text-[#6E6E73] hover:bg-black/[0.04] hover:text-[#1D1D1F] dark:text-[#A1A1AA] dark:hover:bg-white/[0.05] dark:hover:text-white'
                        }`}
                      >
                        {row.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <CareerStatsTable
                title="Batting"
                rows={visibleCareerFormatRows}
                columns={[
                  { header: 'Format', value: (row) => row.label },
                  { header: 'Mat', value: (row) => row.matches },
                  { header: 'Inn', value: (row) => row.battingInnings },
                  { header: 'R', value: (row) => row.runs },
                  { header: '100s', value: (row) => row.hundreds },
                  { header: '50s', value: (row) => row.fifties },
                  { header: '30s', value: (row) => row.thirties ?? '—' },
                  { header: 'Ducks', value: (row) => row.ducks ?? '—' },
                  { header: '4s / 6s', value: (row) => `${row.fours} / ${row.sixes}` },
                  { header: 'Not Outs', value: (row) => row.notOuts },
                  { header: 'HS', value: (row) => row.highest },
                  { header: 'SR', value: (row) => row.strikeRate.toFixed(2) },
                  { header: 'Avg', value: (row) => row.battingAvg.toFixed(2) },
                ]}
              />
              {(!isBatterOrWicketKeeper || careerBowlingRows.length > 0) && (
                <CareerStatsTable
                  title="Bowling"
                  rows={isBatterOrWicketKeeper ? careerBowlingRows : visibleCareerFormatRows}
                  columns={[
                    { header: 'Format', value: (row) => row.label },
                    { header: 'Mat', value: (row) => row.matches },
                    { header: 'Inn', value: (row) => row.bowlingInnings },
                    { header: 'W', value: (row) => row.wickets },
                    { header: 'Econ', value: (row) => row.economy.toFixed(2) },
                    { header: 'Avg', value: (row) => row.bowlingAvg.toFixed(2) },
                    { header: 'Best', value: (row) => row.bestBowling },
                    { header: '3W', value: (row) => row.threeWickets },
                    { header: '5W', value: (row) => row.fiveWickets },
                    { header: 'SR', value: (row) => row.bowlingStrikeRate.toFixed(2) },
                  ]}
                />
              )}
            </div>
          ) : leagueCareerGroups.length > 0 ? (
            <div className="space-y-6">
              <div className="flex justify-end px-0.5">
                {FormatSelector}
              </div>

              {leagueCareerGroups.map((lg) => {
                const leagueBattingStats = [
                  { label: 'Innings', value: lg.innings },
                  { label: 'Runs', value: lg.runs },
                  { label: 'Not Outs', value: lg.notOuts },
                  { label: 'Highest Score', value: lg.highest },
                  { label: 'Batting Avg', value: lg.avg.toFixed(2) },
                  { label: 'Strike Rate', value: lg.strikeRate.toFixed(2) },
                  { label: '50s', value: lg.fifties },
                  { label: '100s', value: lg.hundreds },
                  { label: '4s', value: lg.fours },
                  { label: '6s', value: lg.sixes },
                ];

                const leagueBowlingStats = [
                  { label: 'Wickets', value: lg.wickets },
                  { label: 'Best Bowling', value: lg.bestBowling },
                  { label: 'Economy', value: lg.economy.toFixed(2) },
                  { label: 'Bowling Avg', value: lg.bowlingAvg.toFixed(2) },
                ];

                const leagueOverviewRows: Array<{ label: string; value: string | number }> =
                  isBowler
                    ? [
                        { label: 'Wickets', value: lg.wickets },
                        { label: 'Economy', value: lg.economy.toFixed(2) },
                        { label: 'Total Runs', value: lg.runs },
                        { label: 'Strike Rate', value: lg.strikeRate.toFixed(2) },
                      ]
                    : lg.hasBowling
                    ? [
                        { label: 'Total Runs', value: lg.runs },
                        { label: 'Strike Rate', value: lg.strikeRate.toFixed(2) },
                        { label: 'Wickets', value: lg.wickets },
                        { label: 'Economy', value: lg.economy.toFixed(2) },
                      ]
                    : [
                        { label: 'Total Runs', value: lg.runs },
                        { label: 'Batting Avg', value: lg.avg.toFixed(2) },
                        { label: 'Strike Rate', value: lg.strikeRate.toFixed(2) },
                        { label: 'Highest Score', value: lg.highest },
                      ];

                const showBowlingCard = lg.hasBowling || isBowler;
                const headingPrefix =
                  lg.shortCode && lg.shortCode !== activeFormat
                    ? `${lg.shortCode} ${activeFormat}`
                    : `${lg.label}`;

                const LeagueBattingCard = (
                  <section
                    key={`${lg.key}-batting`}
                    className={`${
                      showBowlingCard ? 'lg:col-span-7' : 'lg:col-span-12'
                    } apple-card bg-white overflow-hidden`}
                  >
                    <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-3.5 py-2 flex items-center justify-between gap-2">
                      <h3 className="font-display text-xs font-medium text-[#1D1D1F]">
                        {headingPrefix} Batting Career
                      </h3>
                      {!isBowler && (
                        <span className="text-[10px] font-medium text-[#6E6E73]">
                          Primary Craft
                        </span>
                      )}
                    </div>
                    <dl className="grid grid-cols-2 sm:grid-cols-3 gap-px bg-black/[0.06] dark:bg-white/[0.08]">
                      {leagueBattingStats.map((stat) => (
                        <div
                          key={stat.label}
                          className="min-w-0 px-3.5 py-2.5 flex flex-col gap-0.5 bg-white dark:bg-[#1A1C1B] hover:bg-[#FAFAFC] dark:hover:bg-white/[0.03] transition-colors"
                        >
                          <dt className="text-[10px] font-normal text-[#6E6E73]">
                            {stat.label}
                          </dt>
                          <dd className="text-[14px] font-semibold proportional-nums text-[#1D1D1F] dark:text-[#F5F5F7]">
                            {stat.value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                );

                const LeagueBowlingCard = (
                  <section
                    key={`${lg.key}-bowling`}
                    className="lg:col-span-5 apple-card bg-white overflow-hidden"
                  >
                    <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-3.5 py-2 flex items-center justify-between gap-2">
                      <h3 className="font-display text-xs font-medium text-[#1D1D1F]">
                        {headingPrefix} Bowling Career
                      </h3>
                      {isBowler && (
                        <span className="text-[10px] font-medium text-[#6E6E73]">
                          Primary Craft
                        </span>
                      )}
                    </div>
                    <dl className="grid grid-cols-2 gap-px bg-black/[0.06] dark:bg-white/[0.08]">
                      {leagueBowlingStats.map((stat) => (
                        <div
                          key={stat.label}
                          className="min-w-0 px-3.5 py-2.5 flex flex-col gap-0.5 bg-white dark:bg-[#1A1C1B] hover:bg-[#FAFAFC] dark:hover:bg-white/[0.03] transition-colors"
                        >
                          <dt className="text-[10px] font-normal text-[#6E6E73]">
                            {stat.label}
                          </dt>
                          <dd className="text-[14px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                            {stat.value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                );

                return (
                  <div key={lg.key} className="space-y-4">
                    {/* League Header */}
                    <div className="flex items-center justify-between gap-3 px-0.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {lg.logoUrl && (
                          <img
                            src={lg.logoUrl}
                            alt={lg.label}
                            referrerPolicy="no-referrer"
                            className="w-7 h-7 sm:w-8 sm:h-8 shrink-0 object-contain select-none"
                          />
                        )}
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
                          <h3 className="font-display text-[13px] sm:text-[14px] font-semibold text-[#1D1D1F] dark:text-white truncate">
                            {lg.label}
                          </h3>
                          <span className="text-[11px] font-normal text-[#6E6E73] dark:text-[#8E9EAE]  shrink-0">
                            {lg.matches} {lg.matches === 1 ? 'Match' : 'Matches'}
                          </span>
                        </div>
                      </div>
                      <Link
                        to={`/results?league=${encodeURIComponent(lg.key)}`}
                        className="text-[11px] sm:text-[12px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7] hover:underline shrink-0 inline-flex items-center gap-0.5"
                      >
                        <span>Results</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>

                    {/* League Overview Card */}
                    <section className="apple-card bg-white overflow-hidden">
                      <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-3.5 py-2 flex items-center justify-end gap-2">
                        <span className="text-[10px] font-normal text-[#6E6E73] ">
                          {lg.matches} {lg.matches === 1 ? 'Match' : 'Matches'}
                        </span>
                      </div>
                      <dl className="grid grid-cols-2 gap-px bg-black/[0.06] dark:bg-white/[0.08]">
                        {leagueOverviewRows.map((item) => (
                          <div
                            key={item.label}
                            className="min-w-0 px-3.5 py-2.5 flex flex-col gap-0.5 bg-white dark:bg-[#1A1C1B] hover:bg-[#FAFAFC] dark:hover:bg-white/[0.03] transition-colors"
                          >
                            <dt className="text-[10px] font-normal text-[#6E6E73]">
                              {item.label}
                            </dt>
                            <dd className="text-[14px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                              {item.value}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </section>

                    {/* League Career Breakdown Lists (role-prioritized order) */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                      {showBowlingCard ? (
                        isBowler ? (
                          <>
                            {LeagueBowlingCard}
                            {LeagueBattingCard}
                          </>
                        ) : (
                          <>
                            {LeagueBattingCard}
                            {LeagueBowlingCard}
                          </>
                        )
                      ) : (
                        LeagueBattingCard
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <>
              {/* Headline Format Summary */}
              <section className="apple-card bg-white overflow-hidden">
                <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-xs font-medium text-[#1D1D1F]">
                    {activeFormat} Overview
                  </h2>
                  {FormatSelector}
                </div>
                <dl className="grid grid-cols-2 gap-px bg-black/[0.06] dark:bg-white/[0.08]">
                  {overviewRows.map((item) => (
                    <div
                      key={item.label}
                      className="min-w-0 px-3.5 py-2.5 flex flex-col gap-0.5 bg-white dark:bg-[#1A1C1B] hover:bg-[#FAFAFC] dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <dt className="text-[10px] font-normal text-[#6E6E73]">{item.label}</dt>
                      <dd className="text-[14px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                        {item.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>

              {/* Full Career Breakdown Lists (role-prioritized order) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {isBowler ? (
                  <>
                    {BowlingBreakdownCard}
                    {BattingBreakdownCard}
                  </>
                ) : (
                  <>
                    {BattingBreakdownCard}
                    {showCareerBowling && BowlingBreakdownCard}
                  </>
                )}
              </div>
            </>
          )}

      {/* Recent Tournaments for Active Format */}
      {recentTournamentsForFormat.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 px-1">
            <h2 className="font-display text-xs font-medium text-[#1D1D1F]">
              {activeFormat} Recent Tournaments
            </h2>
            <span className="text-[10px] font-normal text-[#6E6E73] ">
              {recentTournamentsForFormat.length}{' '}
              {recentTournamentsForFormat.length === 1 ? 'Tournament' : 'Tournaments'}
            </span>
          </div>

          <div className="space-y-3">
            {recentTournamentsForFormat.map((tEntry) => {
              const entryKey = tEntry.id ?? tEntry.tournament_id;
              const activeCraftTab: 'batting' | 'bowling' =
                tournamentTabs[entryKey] ?? (isBowler ? 'bowling' : 'batting');
              const tName = getDisplayCompetitionName(tEntry.tournament?.name ?? 'Tournament');
              const tShortCode = getDisplayCompetitionName(tEntry.tournament?.short_code);
              const tSeason = tEntry.tournament?.season;

              const tBattingList = [
                { label: 'Innings', value: tEntry.innings },
                { label: 'Runs', value: tEntry.runs },
                { label: 'Not Outs', value: tEntry.not_outs },
                { label: 'Highest Score', value: tEntry.highest || '0' },
                { label: 'Batting Avg', value: tEntry.avg.toFixed(2) },
                { label: 'Strike Rate', value: tEntry.strike_rate.toFixed(2) },
                { label: '50s / 100s', value: `${tEntry.fifties} / ${tEntry.hundreds}` },
                { label: '4s', value: tEntry.fours },
                { label: '6s', value: tEntry.sixes },
              ];

              const tBowlingList = [
                { label: 'Wickets', value: tEntry.wickets },
                { label: 'Best Bowling', value: tEntry.best_bowling || '0/0' },
                { label: 'Bowling Avg', value: tEntry.bowling_avg.toFixed(2) },
                { label: 'Economy', value: tEntry.economy.toFixed(2) },
                { label: 'Strike Rate', value: tEntry.bowling_strike_rate.toFixed(2) },
              ];

              const activeStatList =
                activeCraftTab === 'batting' ? tBattingList : tBowlingList;

              const filteredPerformances = (tEntry.performances ?? []).filter((perf) =>
                activeCraftTab === 'batting'
                  ? Boolean(perf.batting_figure.trim())
                  : Boolean(perf.bowling_figure.trim())
              );

              const tournamentScorecards = formatMatchScores.filter(
                (ms) => ms.match.tournament_id === tEntry.tournament_id
              );

              return (
                <div
                  key={entryKey}
                  className="apple-card bg-white overflow-hidden"
                >
                  <div className="border-b border-black/[0.06] bg-[#FAFAFC] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <h3 className="font-display text-xs font-medium text-[#1D1D1F] truncate">
                        {tName}
                      </h3>
                      {(tShortCode || tSeason) && (
                        <span className="text-[10px] font-normal text-[#6E6E73]  shrink-0">
                          {[tShortCode, tSeason].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </div>

                    <div className="inline-flex items-center gap-0.5 rounded-lg bg-black/[0.05] dark:bg-white/[0.08] p-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          setTournamentTabs((prev) => ({
                            ...prev,
                            [entryKey]: 'batting',
                          }))
                        }
                        className={`px-2.5 py-0.5 rounded-md text-[10px] font-medium transition-colors cursor-pointer ${
                          activeCraftTab === 'batting'
                            ? 'apple-segment-active'
                            : 'text-[#6E6E73] hover:text-[#1D1D1F] dark:hover:text-white'
                        }`}
                      >
                        Batting
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setTournamentTabs((prev) => ({
                            ...prev,
                            [entryKey]: 'bowling',
                          }))
                        }
                        className={`px-2.5 py-0.5 rounded-md text-[10px] font-medium transition-colors cursor-pointer ${
                          activeCraftTab === 'bowling'
                            ? 'apple-segment-active'
                            : 'text-[#6E6E73] hover:text-[#1D1D1F] dark:hover:text-white'
                        }`}
                      >
                        Bowling
                      </button>
                    </div>
                  </div>

                  <dl className="grid grid-cols-2 sm:grid-cols-3 gap-px bg-black/[0.06] dark:bg-white/[0.08]">
                    {activeStatList.map((stat) => (
                      <div
                        key={stat.label}
                        className="min-w-0 px-3.5 py-2.5 flex flex-col gap-0.5 bg-white dark:bg-[#1A1C1B] hover:bg-[#FAFAFC] dark:hover:bg-white/[0.03] transition-colors"
                      >
                        <dt className="text-[10px] font-normal text-[#6E6E73]">
                          {stat.label}
                        </dt>
                        <dd className="text-[14px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                          {stat.value}
                        </dd>
                      </div>
                    ))}
                  </dl>

                  {filteredPerformances.length > 0 && (
                    <div className="border-t border-black/[0.06] bg-white dark:bg-[#111114]">
                      <div className="border-b border-black/[0.06] bg-[#FAFAFC] dark:bg-[#18181D] px-3.5 py-1.5 text-[10px] font-medium text-[#6E6E73]">
                        {activeCraftTab === 'batting' ? 'Batting' : 'Bowling'} Figures vs Teams
                      </div>
                      <div className="flex overflow-x-auto divide-x divide-black/[0.08] dark:divide-white/[0.08]">
                        {filteredPerformances.map((perf, idx) => {
                          const teamLabel = perf.team?.short_code || perf.team?.name || 'Team';
                          const figure =
                            activeCraftTab === 'batting'
                              ? perf.batting_figure.trim()
                              : perf.bowling_figure.trim();

                          return (
                            <div
                              key={perf.id ?? `${perf.tournament_team_id}-${idx}`}
                              className="flex-1 min-w-[88px] px-3 py-2 flex flex-col items-center justify-center text-center gap-0.5"
                            >
                              <div className="text-[12px] font-medium  text-[#1D1D1F] whitespace-nowrap">
                                {figure}
                              </div>
                              <div className="text-[10px] font-normal text-[#6E6E73] whitespace-nowrap">
                                vs {teamLabel}, {getCompetitionDisplayFormat(tEntry.format, tName)}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  {tournamentScorecards.length > 0 && (
                    <div className="border-t border-black/[0.06] bg-white dark:bg-[#111114]">
                      <div className="border-b border-black/[0.06] bg-[#FAFAFC] dark:bg-[#18181D] px-3.5 py-1.5 flex items-center justify-between gap-2 text-[10px] font-medium text-[#6E6E73]">
                        <span>Match Scorecards</span>
                        <span className="">{tournamentScorecards.length}</span>
                      </div>
                      <div className="flex overflow-x-auto divide-x divide-black/[0.08] dark:divide-white/[0.08]">
                        {tournamentScorecards.map((ms) => {
                          const battingSummary = ms.battingEntries
                            .filter((b) => !b.did_not_bat)
                            .map((b) => `${b.runs}${b.is_not_out ? '*' : ''} (${b.balls})`)
                            .join(' & ');
                          const bowlingSummary = ms.bowlingEntries
                            .map((bw) => `${bw.wickets}/${bw.runs_conceded} (${bw.overs})`)
                            .join(' & ');
                          const primaryFigure =
                            activeCraftTab === 'batting'
                              ? battingSummary || (ms.battingEntries.some((b) => b.did_not_bat) ? 'DNB' : '—')
                              : bowlingSummary || '—';

                          return (
                            <Link
                              key={ms.match.id}
                              to={`/matches/${ms.match.id}`}
                              className="flex-1 min-w-[120px] px-3 py-2 flex flex-col items-center justify-center text-center gap-0.5 hover:bg-[#F5F5F7] dark:hover:bg-white/[0.04] transition-colors group"
                            >
                              <div className="text-[12px] font-medium  text-[#1D1D1F] group-hover:text-[#1D1D1F] whitespace-nowrap">
                                {primaryFigure}
                              </div>
                              <div className="text-[10px] font-normal text-[#6E6E73] whitespace-nowrap">
                                vs {ms.opponentName}
                              </div>
                              <div className="inline-flex items-center gap-1 text-[10px] font-medium text-[#1D1D1F] mt-0.5">
                                <span>Scorecard</span>
                                <ExternalLink className="w-2.5 h-2.5" />
                              </div>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
        </div>
      )}

      {activePageTab === 'career' && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <h2 className="font-display text-sm font-semibold text-[#1D1D1F] dark:text-white">
                Detailed Performance
              </h2>
              {FormatSelector}
            </div>
            <span className="text-[11px] text-[#6E6E73] dark:text-[#A1A1AA]">
              {filteredFormatMatchScores.length}{' '}
              {filteredFormatMatchScores.length === 1 ? 'match' : 'matches'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-4">
            <label className="flex flex-col gap-0.5 text-[10px] font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
              League / Tournament
              <select
                aria-label="Filter matches by league or tournament"
                value={matchLeagueFilter}
                onChange={(event) => setMatchLeagueFilter(event.target.value)}
                className="apple-input w-full px-2.5 py-1.5 text-[11px]"
              >
                <option value="all">All leagues / tournaments</option>
                {matchFilterOptions.competitions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-0.5 text-[10px] font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
              Year / Season
              <select
                aria-label="Filter matches by year or season"
                value={matchSeasonFilter}
                onChange={(event) => setMatchSeasonFilter(event.target.value)}
                className="apple-input w-full px-2.5 py-1.5 text-[11px]"
              >
                <option value="all">All years / seasons</option>
                {matchFilterOptions.seasons.map((season) => (
                  <option key={season} value={season}>
                    {season}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-0.5 text-[10px] font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
              Opponent
              <select
                aria-label="Filter matches by opponent"
                value={matchOpponentFilter}
                onChange={(event) => setMatchOpponentFilter(event.target.value)}
                className="apple-input w-full px-2.5 py-1.5 text-[11px]"
              >
                <option value="all">All opponents</option>
                {matchFilterOptions.opponents.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-0.5 text-[10px] font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
              Venue
              <select
                aria-label="Filter matches by venue"
                value={matchVenueFilter}
                onChange={(event) => setMatchVenueFilter(event.target.value)}
                className="apple-input w-full px-2.5 py-1.5 text-[11px]"
              >
                <option value="all">All venues</option>
                {matchFilterOptions.venues.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {filteredFormatMatchScores.length === 0 && (
            <div className="apple-card bg-white p-5 text-center text-xs text-[#6E6E73] dark:bg-[#1C1C21] dark:text-[#A1A1AA]">
              {formatMatchScores.length === 0
                ? `No ${activeFormat} match data is available for detailed performance.`
                : 'No matches match the selected filters.'}
            </div>
          )}

          <details className="apple-card overflow-hidden bg-white dark:bg-[#1C1C21]">
            <summary className="cursor-pointer px-3 py-2.5 text-sm font-semibold text-[#1D1D1F] dark:text-white">
              Opponent &amp; venue career breakdown
            </summary>
            <div className="grid grid-cols-1 gap-4 border-t border-black/[0.06] p-3 dark:border-white/[0.08] xl:grid-cols-2">
              <MatchContextBreakdownTable
                title="Career vs. opponent"
                rows={careerContextBreakdowns.opponents}
              />
              <MatchContextBreakdownTable
                title="Career by venue"
                rows={careerContextBreakdowns.venues}
              />
            </div>
          </details>

          <details className="apple-card overflow-hidden bg-white dark:bg-[#1C1C21]">
            <summary className="cursor-pointer px-3 py-2.5 text-sm font-semibold text-[#1D1D1F] dark:text-white">
              Dismissal &amp; wicket types
            </summary>
            <div className="grid grid-cols-1 gap-4 border-t border-black/[0.06] p-3 dark:border-white/[0.08] sm:grid-cols-2 xl:grid-cols-3">
              <MatchCategoryCountTable
                title="Dismissal types (batting)"
                rows={dismissalBreakdowns.batting}
              />
              <MatchCategoryCountTable
                title="Wicket types (bowling)"
                rows={dismissalBreakdowns.bowling}
              />
              <MatchCategoryCountTable
                title="Batsmen dismissed by hand"
                rows={dismissalBreakdowns.batterHands}
              />
            </div>
          </details>

          {filteredFormatMatchScores.length > 0 && (
            <section className="space-y-3">
              <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                <AnalyticsMetricGroup
                  title="Batting insights"
                  metrics={[
                    {
                      label: 'Boundary runs %',
                      value: formatAnalyticsValue(matchAnalytics.batting.boundaryPercentage, '%'),
                    },
                    {
                      label: 'Balls per boundary',
                      value: formatAnalyticsValue(matchAnalytics.batting.ballsPerBoundary),
                    },
                    {
                      label: 'Non-boundary SR',
                      value: formatAnalyticsValue(matchAnalytics.batting.nonBoundaryStrikeRate),
                    },
                    {
                      label: 'Runs per match',
                      value: formatAnalyticsValue(matchAnalytics.batting.runsPerMatch),
                    },
                    {
                      label: '30+ innings',
                      value: formatAnalyticsValue(matchAnalytics.batting.thirtyPlusRate, '%'),
                    },
                    {
                      label: '50+ innings',
                      value: formatAnalyticsValue(matchAnalytics.batting.fiftyPlusRate, '%'),
                    },
                    {
                      label: '30→50 conversion',
                      value: formatAnalyticsValue(
                        matchAnalytics.batting.thirtyToFiftyConversion,
                        '%'
                      ),
                    },
                    {
                      label: '50→100 conversion',
                      value: formatAnalyticsValue(
                        matchAnalytics.batting.fiftyToHundredConversion,
                        '%'
                      ),
                    },
                    {
                      label: 'Balls per innings',
                      value: formatAnalyticsValue(matchAnalytics.batting.ballsPerInnings),
                    },
                    {
                      label: 'Median score',
                      value: formatAnalyticsValue(matchAnalytics.batting.medianScore),
                    },
                    {
                      label: 'Score std. dev.',
                      value: formatAnalyticsValue(
                        matchAnalytics.batting.scoreStandardDeviation
                      ),
                    },
                    {
                      label: 'Longest 20+ streak',
                      value: `${matchAnalytics.batting.longestTwentyRunStreak} matches`,
                    },
                    {
                      label: 'Longest 30+ streak',
                      value: `${matchAnalytics.batting.longestThirtyRunStreak} matches`,
                    },
                  ]}
                />
                <AnalyticsMetricGroup
                  title="Bowling insights"
                  metrics={[
                    {
                      label: 'Wickets per match',
                      value: formatAnalyticsValue(matchAnalytics.bowling.wicketsPerMatch),
                    },
                    {
                      label: 'Wickets per innings',
                      value: formatAnalyticsValue(matchAnalytics.bowling.wicketsPerInnings),
                    },
                    {
                      label: 'Overs per match',
                      value: formatAnalyticsValue(matchAnalytics.bowling.oversPerMatch),
                    },
                    {
                      label: 'Runs conceded / innings',
                      value: formatAnalyticsValue(
                        matchAnalytics.bowling.runsConcededPerInnings
                      ),
                    },
                    {
                      label: '2+ wicket haul rate',
                      value: formatAnalyticsValue(
                        matchAnalytics.bowling.twoPlusWicketRate,
                        '%'
                      ),
                    },
                    {
                      label: 'Wicketless innings',
                      value: formatAnalyticsValue(matchAnalytics.bowling.wicketlessRate, '%'),
                    },
                    {
                      label: 'Longest wicket streak',
                      value: `${matchAnalytics.bowling.longestWicketStreak} matches`,
                    },
                  ]}
                />
              </div>

              <div className="apple-card space-y-2 bg-white p-3 dark:bg-[#1C1C21]">
                <h3 className="text-sm font-semibold text-[#1D1D1F] dark:text-white">
                  Player archetypes
                </h3>
                {matchAnalytics.archetypes.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {matchAnalytics.archetypes.map((archetype) => (
                      <span
                        key={archetype}
                        className="rounded-full border border-[#007AFF]/20 bg-[#EEF5FF] px-3 py-1 text-xs font-medium text-[#1D1D1F] dark:bg-[#142A48] dark:text-[#F5F5F7]"
                      >
                        {archetype}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                    No archetype thresholds met from the available match logs.
                  </p>
                )}
              </div>

              <details className="apple-card overflow-hidden bg-white dark:bg-[#1C1C21]">
                <summary className="cursor-pointer px-3 py-2.5 text-sm font-semibold text-[#1D1D1F] dark:text-white">
                  Rolling form &amp; consistency
                </summary>
                <div className="grid grid-cols-1 gap-3 border-t border-black/[0.06] p-3 dark:border-white/[0.08] lg:grid-cols-2">
                  {[
                    { label: 'Last 5', stats: matchAnalytics.batting.lastFive },
                    { label: 'Last 10', stats: matchAnalytics.batting.lastTen },
                  ].map(({ label, stats }) => (
                    <AnalyticsMetricGroup
                      key={label}
                      title={`${label} matches (${stats.matches} available)`}
                      metrics={[
                        { label: 'Runs', value: String(stats.runs) },
                        { label: 'Batting average', value: formatAnalyticsValue(stats.average) },
                        {
                          label: 'Average vs career',
                          value:
                            stats.average !== null && matchAnalytics.batting.average !== null
                              ? `${formatAnalyticsValue(
                                  stats.average - matchAnalytics.batting.average
                                )} runs`
                              : '—',
                        },
                        { label: 'Strike rate', value: formatAnalyticsValue(stats.strikeRate) },
                        { label: 'Wickets', value: String(stats.wickets) },
                        { label: 'Economy', value: formatAnalyticsValue(stats.economy) },
                        {
                          label: 'SR vs career',
                          value:
                            stats.strikeRate !== null && matchAnalytics.batting.strikeRate !== null
                              ? `${formatAnalyticsValue(
                                  stats.strikeRate - matchAnalytics.batting.strikeRate
                                )} pts`
                              : '—',
                        },
                        {
                          label: 'Economy vs career',
                          value:
                            stats.economy !== null && matchAnalytics.bowling.economy !== null
                              ? `${formatAnalyticsValue(
                                  stats.economy - matchAnalytics.bowling.economy
                                )} runs/over`
                              : '—',
                        },
                      ]}
                    />
                  ))}
                </div>
              </details>

              <details className="apple-card overflow-hidden bg-white dark:bg-[#1C1C21]">
                <summary className="cursor-pointer px-3 py-2.5 text-sm font-semibold text-[#1D1D1F] dark:text-white">
                  Performance splits
                </summary>
                <div className="space-y-4 border-t border-black/[0.06] p-3 dark:border-white/[0.08]">
                  <PerformanceSplitTable title="By opponent" rows={matchAnalytics.splits.opponents} />
                  <PerformanceSplitTable title="By year / season" rows={matchAnalytics.splits.seasons} />
                  <PerformanceSplitTable
                    title="By league / tournament"
                    rows={matchAnalytics.splits.competitions}
                  />
                  <PerformanceSplitTable title="By match outcome" rows={matchAnalytics.splits.outcomes} />
                  <PerformanceSplitTable title="By innings" rows={matchAnalytics.splits.innings} />
                </div>
              </details>
            </section>
          )}
        </section>
      )}

      {/* MATCHES TAB: Match Scores for Active Format grouped by Series / Year */}
      {activePageTab === 'career' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2.5">
              <h2 className="font-display text-xs font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                {activeFormat} Match Scores
              </h2>
              {FormatSelector}
            </div>
            <span className="text-[10px] font-normal text-[#6E6E73] dark:text-[#A1A1AA] ">
              {formatMatchScores.length}{' '}
              {formatMatchScores.length === 1 ? 'Match' : 'Matches'} ·{' '}
              {groupedMatchScores.length}{' '}
              {groupedMatchScores.length === 1 ? 'Series' : 'Series'}
            </span>
          </div>

          {formatMatchScores.length === 0 ? (
            <div className="apple-card bg-white dark:bg-[#1C1C21] p-8 text-center text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
              No {activeFormat} match scorecards linked to {player.name} yet.
            </div>
          ) : null}

          <div className="space-y-2 sm:space-y-4">
            {groupedMatchScores.map((group, groupIndex) => {
              const isExpanded = expandedSeries[group.key] ?? groupIndex === 0;
              const resultsHref = buildResultsUrl(group.year, group.leagueKey);

              const activeCraft: 'batting' | 'bowling' =
                seriesCraftTabs[group.key] ?? (group.showBowlingSummary ? 'bowling' : 'batting');

              const summaryCells =
                activeCraft === 'bowling'
                  ? [
                      { value: group.wickets, label: 'WICKETS' },
                      { value: group.overs, label: 'OVERS' },
                      { value: group.economy, label: 'ECONOMY' },
                      { value: group.bowlAvg, label: 'AVG' },
                    ]
                  : [
                      { value: group.runs, label: 'RUNS' },
                      { value: group.batInns, label: 'INNS' },
                      { value: group.batAvg, label: 'AVG' },
                      { value: group.strikeRate, label: 'STRIKE RATE' },
                    ];

              return (
                <div
                  key={group.key}
                  className="space-y-2 border-b border-black/[0.08] pb-2 dark:border-white/[0.08] last:border-b-0 last:pb-0 sm:space-y-3.5 sm:pb-4"
                >
                  {/* Series Header */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                      {group.logoUrl ? (
                        <img
                          src={group.logoUrl}
                          alt={group.title}
                          referrerPolicy="no-referrer"
                          className="h-8 w-8 shrink-0 object-contain select-none sm:h-12 sm:w-12"
                        />
                      ) : (
                        <div
                          className={`h-8 w-8 shrink-0 rounded-lg bg-gradient-to-br ${group.badgeTheme} flex items-center justify-center shadow-xs select-none sm:h-12 sm:w-12 sm:rounded-xl`}
                          aria-hidden="true"
                        >
                          <span className="text-[9px] font-semibold tracking-tight sm:text-xs">
                            {group.badgeLabel}
                          </span>
                        </div>
                      )}

                      <div className="min-w-0">
                        <Link
                          to={resultsHref}
                          className="block truncate text-[12px] font-medium leading-tight text-[#1D1D1F] hover:underline dark:text-[#F5F5F7] sm:text-base sm:leading-snug"
                        >
                          {group.title}
                        </Link>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-1 gap-y-0 text-[10px] font-normal leading-tight text-[#6E6E73] dark:text-[#A1A1AA] sm:gap-x-1.5 sm:gap-y-0.5 sm:text-[13px] sm:leading-normal">
                          {group.dateSpan && <span>{group.dateSpan}</span>}
                          {group.dateSpan && group.teamPlayedFor && (
                            <span aria-hidden="true">·</span>
                          )}
                          {group.teamPlayedFor && (
                            <span>Played for {group.teamPlayedFor}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedSeries((prev) => ({
                          ...prev,
                          [group.key]: !isExpanded,
                        }))
                      }
                      aria-expanded={isExpanded}
                      aria-label={isExpanded ? 'Collapse series matches' : 'Expand series matches'}
                      className="inline-flex shrink-0 items-center gap-0.5 rounded-lg px-1 py-0.5 text-[10px] font-medium text-[#6E6E73] transition-colors hover:bg-black/[0.04] hover:text-[#1D1D1F] dark:text-[#A1A1AA] dark:hover:bg-white/[0.06] dark:hover:text-[#F5F5F7] sm:gap-1 sm:px-2 sm:py-1 sm:text-[11px]"
                    >
                      <span className="hidden sm:inline ">
                        {group.matches.length}{' '}
                        {group.matches.length === 1 ? 'Match' : 'Matches'}
                      </span>
                      {isExpanded ? (
                        <ChevronDown className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                      )}
                    </button>
                  </div>

                  {/* Thin Divider */}
                  <div className="border-t border-black/[0.06] dark:border-white/[0.08]" />

                  {/* Format Label + Batting / Bowling Tabs + Tinted 4-Column Summary Box */}
                  <div className="space-y-1.5 sm:space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[11px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7] sm:text-sm">
                        {activeFormat}
                      </div>

                      <div
                        role="tablist"
                        aria-label={`${group.title} stats view`}
                        className="inline-flex items-center gap-0.5 rounded-lg bg-black/[0.05] p-0.5 dark:bg-white/[0.08]"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={activeCraft === 'batting'}
                          onClick={() =>
                            setSeriesCraftTabs((prev) => ({
                              ...prev,
                              [group.key]: 'batting',
                            }))
                          }
                          className={`rounded-md px-2 py-0.5 text-[10px] font-medium transition-colors cursor-pointer sm:px-3 sm:py-1 sm:text-[11px] ${
                            activeCraft === 'batting'
                              ? 'apple-segment-active'
                              : 'text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                          }`}
                        >
                          Batting
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={activeCraft === 'bowling'}
                          onClick={() =>
                            setSeriesCraftTabs((prev) => ({
                              ...prev,
                              [group.key]: 'bowling',
                            }))
                          }
                          className={`rounded-md px-2 py-0.5 text-[10px] font-medium transition-colors cursor-pointer sm:px-3 sm:py-1 sm:text-[11px] ${
                            activeCraft === 'bowling'
                              ? 'apple-segment-active'
                              : 'text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                          }`}
                        >
                          Bowling
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 divide-x divide-black/[0.08] dark:divide-white/[0.08]">
                      {summaryCells.map((cell) => (
                        <div
                          key={cell.label}
                          className="flex h-12 min-w-0 flex-col items-center justify-center px-1 sm:h-[72px] sm:px-2"
                        >
                          <div className="inline-flex flex-col items-center text-center">
                            <div className="whitespace-nowrap text-[6px] font-bold leading-2.5 text-[#454545] dark:text-[#A1A1AA] sm:text-[10px] sm:leading-3">
                              {cell.label}
                            </div>
                            <div className="whitespace-nowrap text-base font-bold leading-5 text-[#454545] dark:text-[#F5F5F7] sm:text-[34px] sm:leading-9">
                              {cell.value}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Match Scores Table */}
                  {isExpanded && (
                    <div className="overflow-x-auto -mx-4 sm:-mx-5">
                      <table className="w-full text-center border-collapse">
                        <thead>
                          <tr className="bg-[#ECECEE] text-[9px] font-medium text-[#64748B] dark:bg-white/[0.06] dark:text-[#A1A1AA] sm:text-[11px]">
                            <th className="py-1 pl-4 pr-2 text-left font-medium sm:py-2 sm:pl-5 sm:pr-4">Match</th>
                            <th className="px-2 py-1 text-center font-medium sm:px-4 sm:py-2">
                              {activeCraft === 'bowling' ? 'Figures' : 'Score'}
                            </th>
                            <th className="px-2 py-1 font-medium sm:px-4 sm:py-2">Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black/[0.06] text-[10px] text-[#1D1D1F] dark:divide-white/[0.06] dark:text-[#F5F5F7] sm:text-xs">
                          {group.matches.map((entry) => {
                            const activeBatting = entry.battingEntries.filter(
                              (b) => !b.did_not_bat
                            );
                            const onlyDnb =
                              entry.battingEntries.length > 0 && activeBatting.length === 0;
                            const opponentShort = toShortTeamCode(entry.opponentName);
                            const matchOrdinal = formatMatchOrdinal(
                              entry.match.match_number,
                              getMatchDisplayFormat(entry.match)
                            );
                            const matchResult = getPlayerMatchResult(entry);

                            const battingDisplay = activeBatting
                              .map((b) => ({
                                id: b.id,
                                runsText: `${b.runs}${b.is_not_out ? '*' : ''}`,
                                ballsText: `(${b.balls})`,
                              }));
                            const bowlingDisplay = entry.bowlingEntries.map((bw) => ({
                              id: bw.id,
                              figText: `${bw.wickets}/${bw.runs_conceded}`,
                              oversText: `(${bw.overs})`,
                            }));

                            return (
                              <tr
                                key={entry.match.id}
                                className="hover:bg-[#FAFAFC] dark:hover:bg-white/[0.03] transition-colors"
                              >
                                <td className="whitespace-nowrap py-1.5 pl-4 pr-2 text-left text-[10px] font-medium sm:py-2.5 sm:pl-5 sm:pr-4 sm:text-xs">
                                  <Link
                                    to={`/matches/${entry.match.id}`}
                                    className="inline-flex items-center gap-1 hover:underline"
                                  >
                                    <span>
                                      {matchOrdinal} vs {opponentShort}
                                    </span>
                                    {entry.isPotm && (
                                      <Award
                                        className="h-3 w-3 shrink-0 text-[#1D1D1F] dark:text-[#F5F5F7] sm:h-3.5 sm:w-3.5"
                                        aria-label="Player of the Match"
                                      />
                                    )}
                                    {matchResult && (
                                      <span
                                        aria-label={matchResult === 'W' ? 'Team won' : 'Team lost'}
                                        className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded-full text-[8px] font-bold text-white sm:h-4 sm:w-4 sm:text-[9px] ${
                                          matchResult === 'W' ? 'bg-[#15803D]' : 'bg-[#B42318]'
                                        }`}
                                      >
                                        {matchResult}
                                      </span>
                                    )}
                                  </Link>
                                </td>

                                <td className="whitespace-nowrap px-2 py-1.5 text-center text-[10px] sm:px-4 sm:py-2.5 sm:text-sm">
                                  {activeCraft === 'batting' ? (
                                    battingDisplay.length > 0 ? (
                                      <span className="font-medium">
                                        {battingDisplay.map((b, i) => (
                                          <span key={b.id}>
                                            {i > 0 ? ' & ' : ''}
                                            {b.runsText}{' '}
                                            <span className="font-normal text-[#64748B] dark:text-[#A1A1AA]">
                                              {b.ballsText}
                                            </span>
                                          </span>
                                        ))}
                                      </span>
                                    ) : onlyDnb ? (
                                      <span className="text-[#64748B] dark:text-[#A1A1AA]">DNB</span>
                                    ) : (
                                      <span className="text-[#64748B] dark:text-[#A1A1AA]">—</span>
                                    )
                                  ) : bowlingDisplay.length > 0 ? (
                                    <span className="font-medium">
                                      {bowlingDisplay.map((bw, i) => (
                                        <span key={bw.id}>
                                          {i > 0 ? ' & ' : ''}
                                          {bw.figText}{' '}
                                          <span className="font-normal text-[#64748B] dark:text-[#A1A1AA]">
                                            {bw.oversText}
                                          </span>
                                        </span>
                                      ))}
                                    </span>
                                  ) : (
                                    <span className="text-[#64748B] dark:text-[#A1A1AA]">—</span>
                                  )}
                                </td>

                                <td className="whitespace-nowrap px-2 py-1.5 text-[10px] text-[#64748B] dark:text-[#A1A1AA] sm:px-4 sm:py-2.5 sm:text-xs">
                                  {formatDayMonth(entry.match.match_date)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* PLAYER INFO TAB */}
      {activePageTab === 'info' && (
        <div className="space-y-4">
          <section className="space-y-2">
            <h2 className="font-display text-xs font-semibold text-foreground">
              Personal information
            </h2>
            <dl className="overflow-hidden rounded-md border border-border bg-card">
              {[
                ...(bornValue ? [{ label: 'Born', value: bornValue }] : []),
                { label: 'Full Name', value: playerFullName },
                { label: 'Role', value: roleChipLabel },
                {
                  label: 'Nationality',
                  value: (
                    <span className="inline-flex items-center gap-1">
                      <NationalityFlag nationality={player.nationality} size="xs" />
                      <span>{player.nationality || 'Unknown'}</span>
                      <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                        ({player.is_overseas ? 'Overseas' : 'Domestic'})
                      </span>
                    </span>
                  ),
                },
                {
                  label: 'Batting Style',
                  value: (
                    <span title={expandPlayerStyleLabel(player.batting_style)}>
                      {player.batting_style || 'Not specified'}
                    </span>
                  ),
                },
                {
                  label: 'Bowling Style',
                  value: (
                    <span title={expandPlayerStyleLabel(player.bowling_style)}>
                      {player.bowling_style || 'Not specified'}
                    </span>
                  ),
                },
                {
                  label: 'Teams',
                  value:
                    assignedTeams.length > 0 ? (
                      <span className="inline-flex flex-wrap items-center justify-end gap-2">
                        {assignedTeams.map((team) => {
                          const logo = sanitizeUrl(team.logo_url);
                          return (
                            <span
                              key={team.id}
                              className="inline-flex items-center gap-1"
                            >
                              {logo && (
                                <img
                                  src={logo}
                                  alt={team.name}
                                  referrerPolicy="no-referrer"
                                  className="h-3 w-3 shrink-0 rounded object-contain"
                                />
                              )}
                              <span>
                                {team.short_code} — {team.name}
                              </span>
                            </span>
                          );
                        })}
                      </span>
                    ) : (
                      'Free Agent'
                    ),
                },
                {
                  label: 'Leagues',
                  value: leagueCodes.length > 0 ? leagueCodes.join(' · ') : 'All Leagues',
                },
                ...(player.overall_rating !== null && player.overall_rating !== undefined
                  ? [{ label: 'Overall Rating', value: String(player.overall_rating) }]
                  : []),
                { label: 'Status', value: player.is_active ? 'Active' : 'Inactive' },
              ].map((row) => (
                <div
                  key={row.label}
                  className="grid min-h-8 grid-cols-[minmax(100px,0.8fr)_minmax(0,1.8fr)] items-center gap-2 border-b border-border px-2 py-1 last:border-b-0 sm:px-3"
                >
                  <dt className="text-xs text-secondary-foreground">{row.label}</dt>
                  <dd className="min-w-0 text-xs text-foreground">{row.value}</dd>
                </div>
              ))}
            </dl>
          </section>
          {(recentBattingRows.length > 0 || recentBowlingRows.length > 0) && (
            <section className="space-y-3">
              <h2 className="font-display text-xs font-semibold text-foreground">Recent form</h2>
              <RecentFormTable
                heading="Batting"
                figureHeading="Score"
                rows={recentBattingRows}
              />
              <RecentFormTable
                heading="Bowling"
                figureHeading="Wickets"
                rows={recentBowlingRows}
              />
            </section>
          )}
        </div>
      )}
      </div>
    </main>
  );
}
