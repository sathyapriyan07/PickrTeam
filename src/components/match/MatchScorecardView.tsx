import { Fragment, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  ArrowLeft,
  Calendar,
  ChevronDown,
  ClipboardEdit,
  ExternalLink,
  Info,
  ListOrdered,
  MapPin,
  Trophy,
} from 'lucide-react';
import {
  useMatchDeliveries,
  useMatchPlayerImages,
  useMatchTeamInsights,
  type MatchPlayerImageInfo,
  type MatchTeamInsight,
} from '../../hooks/useMatchQueries';
import { usePlayers } from '../../hooks/useQueries';
import { sanitizeUrl } from '../../lib/constants';
import { MatchSquadTab } from './MatchSquadTab';
import type { CricketMatch, MatchFullScorecard, MatchInnings, Team } from '../../types/database';
import {
  buildResultsUrl,
  getDisplayCompetitionName,
  getMatchDisplayFormat,
  getMatchLeagueInfo,
  isHundredCompetition,
} from '../../lib/resultsLeague';

interface MatchScorecardViewProps {
  scorecard: MatchFullScorecard;
  showSourceMetadata?: boolean;
  publicLinkTo?: string;
  onEditScorecard?: () => void;
  compactHeader?: boolean;
}

function ScorecardPlayerImage({
  image,
  bare = false,
  size = 'sm',
}: {
  image?: MatchPlayerImageInfo | null;
  bare?: boolean;
  size?: 'xs' | 'sm' | 'lg';
}) {
  const [failedCardImageUrl, setFailedCardImageUrl] = useState<string | null>(null);
  const cardImageUrl = sanitizeUrl(image?.cardImageUrl);

  return (
    <span
      aria-hidden="true"
      className={`inline-flex ${bare ? '' : 'overflow-hidden'} ${
        size === 'lg'
          ? 'w-11 h-11 self-end text-xs'
          : size === 'xs'
          ? bare
            ? 'w-12 h-12 self-end text-[10px] sm:w-14 sm:h-14 sm:text-xs'
            : 'w-5 h-5 rounded-sm border border-black/[0.08] bg-[#F3F5F7] text-[7px] shadow-sm dark:border-white/[0.12] dark:bg-[#252B33] sm:w-7 sm:h-7 sm:text-[9px]'
          : 'w-7 h-7 rounded-md border border-black/[0.08] bg-[#F3F5F7] text-[9px] shadow-sm dark:border-white/[0.12] dark:bg-[#252B33]'
      } shrink-0 items-center justify-center`}
    >
      {cardImageUrl && failedCardImageUrl !== cardImageUrl ? (
        <img
          src={cardImageUrl}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedCardImageUrl(cardImageUrl)}
          className={`h-full w-full ${bare ? 'object-contain' : 'object-cover'}`}
        />
      ) : null}
    </span>
  );
}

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

function toShortTeamCode(name?: string | null, explicitCode?: string | null): string {
  const code = (explicitCode ?? '').trim();
  if (code) return code.toUpperCase();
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

function teamNamesMatch(a?: string | null, b?: string | null): boolean {
  const na = (a ?? '').trim().toLowerCase();
  const nb = (b ?? '').trim().toLowerCase();
  return Boolean(na && nb && na === nb);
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

function formatInningsOrdinal(inningsNumber: number): string {
  const mod100 = inningsNumber % 100;
  const suffix =
    mod100 >= 11 && mod100 <= 13
      ? 'th'
      : inningsNumber % 10 === 1
      ? 'st'
      : inningsNumber % 10 === 2
      ? 'nd'
      : inningsNumber % 10 === 3
      ? 'rd'
      : 'th';
  return `${inningsNumber}${suffix}`;
}

function abbreviatePlayerName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return name;

  const surnameParticles = new Set(['al', 'bin', 'da', 'de', 'del', 'di', 'la', 'le', 'van', 'von']);
  let surnameStart = parts.length - 1;
  while (surnameStart > 0 && surnameParticles.has(parts[surnameStart - 1].toLowerCase())) {
    surnameStart -= 1;
  }

  const initials = parts
    .slice(0, surnameStart)
    .map((part) => part[0].toUpperCase())
    .join(' ');
  return `${initials} ${parts.slice(surnameStart).join(' ')}`;
}

function formatDismissalText(
  dismissalText: string,
  playerNames: Array<string | null | undefined>
): string {
  return [...new Set(playerNames.filter((name): name is string => Boolean(name?.trim())))]
    .sort((a, b) => b.length - a.length)
    .reduce((text, name) => {
      const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return text.replace(new RegExp(escapedName, 'gi'), abbreviatePlayerName(name));
    }, dismissalText);
}

function formatHeroDate(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const d = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatScorecardDate(dateStr?: string | null): string {
  if (!dateStr) return '';
  const date = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function buildSeriesLabel(match: CricketMatch): string {
  const base =
    match.tournament?.short_code?.trim() ||
    match.tournament?.name?.trim() ||
    match.series_name?.trim() ||
    '';
  const season = (match.tournament?.season || match.season || '').trim();
  if (!base) return season;
  if (season && !base.toLowerCase().includes(season.toLowerCase())) {
    return `${base} ${season}`;
  }
  return getDisplayCompetitionName(base);
}

interface HeroTeamSide {
  id: string | null;
  name: string;
  shortCode: string;
  team: Pick<Team, 'id' | 'name' | 'short_code' | 'color_hex' | 'logo_url'> | null;
  innings: MatchInnings[];
  isWinner: boolean;
}

function mergeTeamCrestData(
  primary: HeroTeamSide['team'] | null | undefined,
  fallback: HeroTeamSide['team'] | null | undefined
): HeroTeamSide['team'] | null {
  const team = primary ?? fallback;
  if (!team) return null;

  return {
    ...team,
    logo_url: sanitizeUrl(primary?.logo_url) ?? sanitizeUrl(fallback?.logo_url),
    color_hex: primary?.color_hex || fallback?.color_hex || team.color_hex,
  };
}

function TeamCrest({
  side,
  size = 'default',
}: {
  side: HeroTeamSide;
  size?: 'default' | 'form' | 'large' | 'scoreHeader';
}) {
  const logo = sanitizeUrl(side.team?.logo_url);
  const sizeClass =
    size === 'large'
      ? 'w-8 h-8 text-[9px]'
      : size === 'form'
      ? 'w-6 h-6 text-[8px]'
      : size === 'scoreHeader'
      ? 'h-6 w-6 text-[8px]'
      : 'w-8 h-8 sm:w-12 sm:h-12 md:w-14 md:h-14 rounded-md sm:rounded-xl text-[9px] sm:text-xs md:text-sm';
  if (logo) {
    return (
      <img
        src={logo}
        alt={side.name}
        referrerPolicy="no-referrer"
        className={`${sizeClass} object-contain shrink-0 select-none`}
      />
    );
  }
  const bg = side.team?.color_hex || '#2563EB';
  return (
    <div
      className={`${sizeClass} flex items-center justify-center text-white font-semibold tracking-tight shrink-0 shadow-sm border border-white/15 select-none`}
      style={{ backgroundColor: bg }}
      aria-hidden="true"
    >
      {side.shortCode.slice(0, 4)}
    </div>
  );
}

function buildMatchTeamSide(
  match: MatchTeamInsight,
  teamSide: 'home' | 'away'
): HeroTeamSide {
  const isHome = teamSide === 'home';
  const name = isHome ? match.home_team_name : match.away_team_name;
  const team = isHome ? match.home_team : match.away_team;
  const teamInnings = (match.innings ?? []).filter(
    (inn) => !inn.super_over && teamNamesMatch(inn.batting_team_name, name)
  );
  return {
    id: isHome ? match.home_team_id : match.away_team_id,
    name,
    shortCode: toShortTeamCode(name, team?.short_code),
    team: team ?? null,
    innings: teamInnings,
    isWinner: teamNamesMatch(match.winning_team, name),
  };
}

function isMatchForTeam(match: MatchTeamInsight, team: HeroTeamSide): boolean {
  return Boolean(
    (team.id &&
      (match.home_team_id === team.id || match.away_team_id === team.id)) ||
      teamNamesMatch(match.home_team_name, team.name) ||
      teamNamesMatch(match.away_team_name, team.name)
  );
}

function formatHundredBalls(overs: string, ballsBowled?: number): string {
  if (ballsBowled !== undefined && Number.isFinite(ballsBowled) && ballsBowled >= 0) {
    return `${ballsBowled} balls`;
  }
  const parsed = overs.trim().match(/^(\d+)(?:\.(\d))?$/);
  if (!parsed) return overs;
  const completedOvers = Number(parsed[1]);
  const ballsInOver = Number(parsed[2] ?? 0);
  return `${completedOvers * 6 + ballsInOver} balls`;
}

function formatTeamScore(
  innings: MatchInnings[],
  isHundred = false
): { score: string; overs: string } {
  if (innings.length === 0) return { score: '—', overs: '' };
  if (innings.length === 1) {
    const inn = innings[0];
    return {
      score: `${inn.total_runs}-${inn.total_wickets}${inn.declared ? 'd' : ''}`,
      overs: `(${isHundred ? formatHundredBalls(inn.overs) : inn.overs})`,
    };
  }
  return {
    score: innings
      .map((inn) => `${inn.total_runs}-${inn.total_wickets}${inn.declared ? 'd' : ''}`)
      .join(' & '),
    overs: '',
  };
}

function MatchTeamFormAndHistory({
  leftSide,
  rightSide,
  matches,
  isLoading,
  error,
}: {
  leftSide: HeroTeamSide;
  rightSide: HeroTeamSide;
  matches: MatchTeamInsight[];
  isLoading: boolean;
  error: Error | null;
}) {
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});
  const [showAllHeadToHead, setShowAllHeadToHead] = useState(false);
  const recentMatches = [...matches].sort((a, b) => b.match_date.localeCompare(a.match_date));
  const formForTeam = (team: HeroTeamSide) =>
    recentMatches.filter((item) => isMatchForTeam(item, team)).slice(0, 5);
  const leftForm = formForTeam(leftSide);
  const rightForm = formForTeam(rightSide);
  const headToHeadMatches = recentMatches.filter(
    (item) =>
      isMatchForTeam(item, leftSide) &&
      isMatchForTeam(item, rightSide) &&
      (item.status === 'Completed' || Boolean(item.winning_team || item.match_result))
  );
  const lastTen = headToHeadMatches.slice(0, 10);
  const visibleHeadToHead = showAllHeadToHead ? headToHeadMatches : lastTen;
  const leftWins = lastTen.filter(
    (item) =>
      teamNamesMatch(item.winning_team, leftSide.name) ||
      teamNamesMatch(item.winning_team, leftSide.shortCode)
  ).length;
  const rightWins = lastTen.filter(
    (item) =>
      teamNamesMatch(item.winning_team, rightSide.name) ||
      teamNamesMatch(item.winning_team, rightSide.shortCode)
  ).length;

  return (
    <div className="space-y-3">
      <section className="apple-card rounded-none bg-white dark:bg-[#1C1C21] overflow-hidden">
        <div className="px-4 py-3 border-b border-black/[0.06] dark:border-white/[0.08] bg-[#FAFAFC] dark:bg-white/[0.03]">
          <h2 className="font-display text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            Team form{' '}
            <span className="ml-1 font-normal text-[#6E6E73] dark:text-[#A1A1AA]">
              (Last 5 matches)
            </span>
          </h2>
        </div>
        {error ? (
          <p className="px-3 py-2 text-xs text-red-600 dark:text-red-400">
            Unable to load team form and head-to-head data.
          </p>
        ) : isLoading ? (
          <p className="px-3 py-2 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
            Loading team form…
          </p>
        ) : (
          <div className="px-4">
            {[
              { side: leftSide, teamMatches: leftForm },
              { side: rightSide, teamMatches: rightForm },
            ].map(({ side, teamMatches }) => {
              const teamRowKey = side.id ?? side.name;
              const expanded = Boolean(expandedRows[teamRowKey]);
              return (
                <div
                  key={teamRowKey}
                  className="border-b border-black/[0.06] dark:border-white/[0.08] last:border-0"
                >
                <div className="flex flex-wrap items-center gap-2 py-3">
                  <TeamCrest side={side} size="form" />
                  <span className="min-w-[2rem] text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                    {side.shortCode}
                  </span>
                  <div className="ml-auto flex items-center gap-1.5">
                    {teamMatches.length === 0 ? (
                      <span className="text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">
                        No recent matches
                      </span>
                    ) : (
                      teamMatches.map((recentMatch) => {
                        const isUpcoming =
                          recentMatch.status === 'Scheduled' &&
                          !recentMatch.winning_team &&
                          !recentMatch.match_result;
                        const teamWon =
                          teamNamesMatch(recentMatch.winning_team, side.name) ||
                          teamNamesMatch(recentMatch.winning_team, side.shortCode);
                        const isAbandoned = recentMatch.status === 'Abandoned';
                        const isDraw = /tie|draw/i.test(recentMatch.match_result || '');
                        const label = isUpcoming
                          ? '*'
                          : isAbandoned
                          ? 'A'
                          : isDraw
                          ? 'D'
                          : teamWon
                          ? 'W'
                          : 'L';
                        const resultClass = isUpcoming
                          ? 'border border-black/[0.18] dark:border-white/[0.2] text-[#6E6E73] dark:text-[#A1A1AA]'
                          : isDraw || isAbandoned
                          ? 'bg-[#8A8A8E] text-white'
                          : teamWon
                          ? 'bg-[#168A2E] text-white'
                          : 'bg-[#D92D20] text-white';
                        return (
                          <span
                            key={recentMatch.id}
                            title={`${recentMatch.title || recentMatch.match_result || recentMatch.status} · ${formatHeroDate(recentMatch.match_date)}`}
                            className={`inline-flex h-7 w-7 items-center justify-center rounded-none text-[11px] font-semibold ${resultClass}`}
                          >
                            {label}
                          </span>
                        );
                      })
                    )}
                    {teamMatches.length > 0 && (
                      <button
                        type="button"
                        aria-label={`${expanded ? 'Collapse' : 'Expand'} ${side.shortCode} recent matches`}
                        aria-expanded={expanded}
                        onClick={() =>
                          setExpandedRows((previous) => ({
                            ...previous,
                            [teamRowKey]: !previous[teamRowKey],
                          }))
                        }
                        className="ml-0.5 p-0.5"
                      >
                        <ChevronDown
                          aria-hidden="true"
                          className={`h-3.5 w-3.5 text-[#6E6E73] dark:text-[#A1A1AA] transition-transform ${
                            expanded ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    )}
                  </div>
                </div>
                {expanded && (
                  <div className="pb-2 pl-7 space-y-1">
                    {teamMatches.map((recentMatch) => {
                      const isHomeTeam =
                        (side.id && recentMatch.home_team_id === side.id) ||
                        teamNamesMatch(recentMatch.home_team_name, side.name);
                      const historicalSide = buildMatchTeamSide(
                        recentMatch,
                        isHomeTeam ? 'home' : 'away'
                      );
                      const score = formatTeamScore(
                        historicalSide.innings,
                        isHundredCompetition(recentMatch)
                      );
                      return (
                        <Link
                          key={`${recentMatch.id}-details`}
                          to={`/matches/${recentMatch.id}`}
                          className="flex items-center justify-between gap-2 rounded-none bg-[#F5F5F7] px-2 py-1 text-[10px] text-[#6E6E73] dark:bg-[#25252B] dark:text-[#A1A1AA]"
                        >
                          <span>
                            {formatHeroDate(recentMatch.match_date)} ·{' '}
                            {recentMatch.match_result || recentMatch.status}
                          </span>
                          <span className="font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                            {score.score} {score.overs}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                )}
                </div>
              );
            })}
            <p className="py-1.5 text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">
              * Upcoming match
            </p>
          </div>
        )}
      </section>

      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2 px-1">
          <h2 className="font-display text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            Head to Head{' '}
            <span className="ml-0.5 text-[11px] font-normal text-[#6E6E73] dark:text-[#A1A1AA]">
              (Last 10 matches)
            </span>
          </h2>
          <button
            type="button"
            onClick={() => setShowAllHeadToHead((showAll) => !showAll)}
            className="shrink-0 text-xs font-semibold text-[#007AFF] dark:text-[#64B5F6]"
          >
            {showAllHeadToHead ? 'Show Last 10' : 'All Matches'}
          </button>
        </div>
        {isLoading ? (
          <div className="py-3 text-xs text-center text-[#6E6E73] dark:text-[#A1A1AA]">
            Loading head-to-head matches…
          </div>
        ) : error ? (
          <div className="py-3 text-xs text-center text-red-600 dark:text-red-400">
            Unable to load head-to-head matches.
          </div>
        ) : headToHeadMatches.length === 0 ? (
          <div className="py-3 text-xs text-center text-[#6E6E73] dark:text-[#A1A1AA]">
            No previous matches between these teams.
          </div>
        ) : (
          <>
            <div className="flex items-center justify-center gap-4 py-2">
              <div className="flex flex-col items-center gap-1">
                <TeamCrest side={leftSide} size="large" />
                <span className="text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">
                  {leftSide.shortCode}
                </span>
              </div>
              <div className="text-2xl font-semibold tracking-widest text-[#263B54] dark:text-[#C7D2E3]">
                {leftWins} - {rightWins}
              </div>
              <div className="flex flex-col items-center gap-1">
                <TeamCrest side={rightSide} size="large" />
                <span className="text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">
                  {rightSide.shortCode}
                </span>
              </div>
            </div>
            <div className="space-y-1.5">
              {visibleHeadToHead.map((headToHeadMatch) => {
                const homeSide = buildMatchTeamSide(headToHeadMatch, 'home');
                const awaySide = buildMatchTeamSide(headToHeadMatch, 'away');
                const hundredMatch = isHundredCompetition(headToHeadMatch);
                const homeScore = formatTeamScore(homeSide.innings, hundredMatch);
                const awayScore = formatTeamScore(awaySide.innings, hundredMatch);
                const winner = headToHeadMatch.winning_team?.trim() ?? '';
                const result = headToHeadMatch.match_result?.trim() ?? '';
                const resultDetail =
                  winner && result.toLowerCase().startsWith(winner.toLowerCase())
                    ? result
                        .slice(winner.length)
                        .replace(/^\s*won\b\s*/i, '')
                        .trim()
                    : '';
                const resultHeadline = winner
                  ? `${toShortTeamCode(winner)} Won`
                  : result || headToHeadMatch.status;
                const date = headToHeadMatch.match_date
                  ? new Date(`${headToHeadMatch.match_date.slice(0, 10)}T00:00:00`).toLocaleDateString(
                      'en-GB',
                      { day: '2-digit', month: 'short' }
                    )
                  : '';
                const matchTitle = [
                  headToHeadMatch.title ||
                    formatMatchOrdinal(
                      headToHeadMatch.match_number,
                      getMatchDisplayFormat(headToHeadMatch)
                    ),
                  getDisplayCompetitionName(
                    headToHeadMatch.tournament?.name || headToHeadMatch.series_name
                  ),
                  date ? `on ${date}` : '',
                ]
                  .filter(Boolean)
                  .join(', ');

                return (
                  <Link
                    key={headToHeadMatch.id}
                    to={`/matches/${headToHeadMatch.id}`}
                    className="block rounded-xl bg-[#F1F6F8] px-2.5 py-2 hover:bg-[#E9F0F3] transition-colors dark:bg-[#101E23] dark:hover:bg-[#14262D]"
                  >
                    <div className="mb-1.5 text-[10px] leading-4 text-[#6E6E73] dark:text-[#A1A1AA]">
                      {matchTitle}
                    </div>
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                      <div className="space-y-1">
                        {[homeSide, awaySide].map((side, index) => {
                          const score = index === 0 ? homeScore : awayScore;
                          return (
                            <div
                              key={`${headToHeadMatch.id}-${side.id ?? side.name}`}
                              className="flex min-w-0 items-center gap-1"
                            >
                              <TeamCrest side={side} size="form" />
                              <span className="text-[10px] text-[#1D1D1F] dark:text-[#F5F5F7]">
                                {side.shortCode}
                              </span>
                              <span className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                                {score.score}
                              </span>
                              {score.overs && (
                                <span className="text-[9px] text-[#6E6E73] dark:text-[#A1A1AA]">
                                  {score.overs.replace(/[()]/g, '')}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                      <div className="min-w-[4rem] border-l border-black/[0.08] pl-2 text-center dark:border-white/[0.12]">
                        <div className="text-[11px] font-semibold text-[#263B54] dark:text-[#C7D2E3]">
                          {resultHeadline}
                        </div>
                        {resultDetail && (
                          <div className="mt-0.5 text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">
                            {resultDetail}
                          </div>
                        )}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

export function MatchScorecardView({
  scorecard,
  showSourceMetadata = false,
  publicLinkTo,
  onEditScorecard,
  compactHeader = false,
}: MatchScorecardViewProps) {
  const { match, innings, deliveriesCount } = scorecard;
  const [activeTab, setActiveTab] = useState<'summary' | 'scorecard' | 'info'>('summary');
  const [activeInningsIdx, setActiveInningsIdx] = useState(0);
  const [showDeliveries, setShowDeliveries] = useState(false);
  const [expandedSummaryRows, setExpandedSummaryRows] = useState<Record<string, boolean>>({});
  const [expandedBattingRows, setExpandedBattingRows] = useState<Record<string, boolean>>({});
  const [expandedTeamFormRows, setExpandedTeamFormRows] = useState<Record<string, boolean>>({});
  const [showAllHeadToHead, setShowAllHeadToHead] = useState(false);
  const scorecardPlayerIds = useMemo(
    () =>
      Array.from(
        new Set(
          innings.flatMap((inn) => [
            ...(inn.batting ?? []).map((b) => b.player_id),
            ...(inn.bowling ?? []).map((bw) => bw.player_id),
            ...(inn.partnerships ?? []).flatMap((partnership) => [
              partnership.batter1_player_id,
              partnership.batter2_player_id,
            ]),
            match.player_of_match_player_id,
          ])
        )
      )
        .filter((id): id is string => Boolean(id))
        .sort(),
    [innings, match.player_of_match_player_id]
  );
  const { data: playerImages = {} } = useMatchPlayerImages(scorecardPlayerIds);
  const { data: players = [] } = usePlayers();
  const playersById = useMemo(
    () => new Map(players.map((player) => [player.id, player])),
    [players]
  );
  const playersByName = useMemo(
    () =>
      new Map(
        players.map((player) => [
          player.name.trim().toLowerCase().replace(/\s+/g, ' '),
          player,
        ])
      ),
    [players]
  );
  const resolvePlayerName = (playerId: string | null, fallbackName: string) => {
    const player = (playerId ? playersById.get(playerId) : null)
      ?? playersByName.get(fallbackName.trim().toLowerCase().replace(/\s+/g, ' '));
    return player?.full_name?.trim() || fallbackName;
  };
  const renderPlayerName = (playerId: string | null, fallbackName: string) => {
    const fullName = resolvePlayerName(playerId, fallbackName);
    const name = fullName.replace(/\s*\(wk\)$/i, '');
    const suffix = fullName.slice(name.length);
    const parts = name.trim().split(/\s+/).filter(Boolean);
    const surname = parts.pop();

    return (
      <>
        {parts.length > 0 && <span>{parts.join(' ')} </span>}
        {surname && <span className="font-bold">{surname}</span>}
        {suffix}
      </>
    );
  };
  const {
    data: teamInsightMatches = [],
    isLoading: teamInsightsLoading,
    error: teamInsightsError,
  } = useMatchTeamInsights(match, activeTab === 'info');

  const { data: deliveries = [], isLoading: delLoading } = useMatchDeliveries(
    match.id,
    (activeTab === 'summary' ||
      showDeliveries ||
      Object.values(expandedBattingRows).some(Boolean)) &&
      deliveriesCount > 0
  );

  const activeInnings = innings[activeInningsIdx] ?? innings[0] ?? null;
  const maxPartnershipRuns = Math.max(
    0,
    ...(activeInnings?.partnerships ?? []).map((partnership) => partnership.runs)
  );

  const inningsDeliveries = activeInnings
    ? deliveries.filter((d) => d.innings_id === activeInnings.id)
    : [];

  // Build hero matchup sides (regulation innings only)
  const regulationInnings = innings.filter((inn) => !inn.super_over);
  const getInningsPhaseScores = (inningsId: string) => {
    let runsAtEnd = 0;
    let wicketsAtEnd = 0;

    return [
      { label: 'Powerplay (1-6)', firstOver: 0, lastOver: 5 },
      { label: 'Overs 7-15', firstOver: 6, lastOver: 14 },
      { label: 'Overs 16-20', firstOver: 15, lastOver: 19 },
    ].flatMap((phase) => {
      const phaseDeliveries = deliveries.filter(
        (delivery) =>
          delivery.innings_id === inningsId &&
          delivery.over_number >= phase.firstOver &&
          delivery.over_number <= phase.lastOver
      );
      if (phaseDeliveries.length === 0) return [];

      const phaseRuns = phaseDeliveries.reduce(
        (total, delivery) => total + delivery.runs_total,
        0
      );
      const legalBalls = phaseDeliveries.filter(
        (delivery) => !/\bwd\s*:|\bwide|\bnb\s*:|\bno.?ball/i.test(delivery.extras_type)
      ).length;
      runsAtEnd += phaseRuns;
      wicketsAtEnd += phaseDeliveries.filter((delivery) => delivery.is_wicket).length;

      return [{
        label: phase.label,
        phaseRuns,
        runRate: legalBalls > 0 ? (phaseRuns * 6) / legalBalls : null,
        endScore: `${runsAtEnd}/${wicketsAtEnd}`,
      }];
    });
  };
  const hundredMatch = isHundredCompetition(match);
  const homeTeam = mergeTeamCrestData(match.home_team, match.home_tournament_team);
  const awayTeam = mergeTeamCrestData(match.away_team, match.away_tournament_team);
  const homeShort = toShortTeamCode(match.home_team_name, homeTeam?.short_code);
  const awayShort = toShortTeamCode(match.away_team_name, awayTeam?.short_code);
  const winnerName = (match.winning_team ?? '').trim();
  const resultLower = (match.match_result ?? '').trim().toLowerCase();

  const homeIsWinner = Boolean(
    winnerName
      ? teamNamesMatch(winnerName, match.home_team_name) ||
          teamNamesMatch(winnerName, homeShort)
      : resultLower &&
          match.home_team_name &&
          resultLower.startsWith(match.home_team_name.toLowerCase()) &&
          resultLower.includes('won')
  );
  const awayIsWinner = Boolean(
    winnerName
      ? teamNamesMatch(winnerName, match.away_team_name) ||
          teamNamesMatch(winnerName, awayShort)
      : resultLower &&
          match.away_team_name &&
          resultLower.startsWith(match.away_team_name.toLowerCase()) &&
          resultLower.includes('won')
  );

  const homeSide: HeroTeamSide = {
    id: match.home_team_id ?? match.home_team?.id ?? null,
    name: match.home_team_name || 'Team 1',
    shortCode: homeShort,
    team: homeTeam,
    innings: regulationInnings.filter((inn) =>
      teamNamesMatch(inn.batting_team_name, match.home_team_name)
    ),
    isWinner: homeIsWinner,
  };
  const awaySide: HeroTeamSide = {
    id: match.away_team_id ?? match.away_team?.id ?? null,
    name: match.away_team_name || 'Team 2',
    shortCode: awayShort,
    team: awayTeam,
    innings: regulationInnings.filter((inn) =>
      teamNamesMatch(inn.batting_team_name, match.away_team_name)
    ),
    isWinner: awayIsWinner,
  };

  // Place winner on the left just like the reference hero
  const [leftSide, rightSide] =
    awaySide.isWinner && !homeSide.isWinner ? [awaySide, homeSide] : [homeSide, awaySide];
  const leftScore = formatTeamScore(leftSide.innings, hundredMatch);
  const rightScore = formatTeamScore(rightSide.innings, hundredMatch);
  const hasWinner = leftSide.isWinner || rightSide.isWinner;

  const seriesLabel = buildSeriesLabel(match);
  const matchFormat = getMatchDisplayFormat(match);
  const matchOrdinal = formatMatchOrdinal(match.match_number, matchFormat);
  const matchDate = formatScorecardDate(match.match_date);
  const leagueInfo = getMatchLeagueInfo(match);
  const matchYear =
    match.match_date?.match(/^(\d{4})/)?.[1] ??
    match.season?.match(/(\d{4})/)?.[1] ??
    null;
  const seriesHref = buildResultsUrl(matchYear, leagueInfo.key);
  const recentTeamMatches = [...teamInsightMatches].sort(
    (a, b) => b.match_date.localeCompare(a.match_date)
  );
  const leftTeamForm = recentTeamMatches.filter((item) => isMatchForTeam(item, leftSide)).slice(0, 5);
  const rightTeamForm = recentTeamMatches.filter((item) => isMatchForTeam(item, rightSide)).slice(0, 5);
  const headToHeadMatches = recentTeamMatches.filter(
    (item) =>
      isMatchForTeam(item, leftSide) &&
      isMatchForTeam(item, rightSide) &&
      (item.status === 'Completed' || Boolean(item.winning_team || item.match_result))
  );
  const visibleHeadToHeadMatches = showAllHeadToHead
    ? headToHeadMatches
    : headToHeadMatches.slice(0, 10);
  const leftHeadToHeadWins = headToHeadMatches
    .slice(0, 10)
    .filter(
      (item) =>
        teamNamesMatch(item.winning_team, leftSide.name) ||
        teamNamesMatch(item.winning_team, leftSide.shortCode)
    ).length;
  const rightHeadToHeadWins = headToHeadMatches
    .slice(0, 10)
    .filter(
      (item) =>
        teamNamesMatch(item.winning_team, rightSide.name) ||
        teamNamesMatch(item.winning_team, rightSide.shortCode)
    ).length;

  const normalizePlayerLabel = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');
  const isPlayerOfMatch = (playerId: string | null, playerName: string) =>
    Boolean(
      (match.player_of_match_player_id && playerId === match.player_of_match_player_id) ||
        (match.player_of_match_name &&
          normalizePlayerLabel(playerName) === normalizePlayerLabel(match.player_of_match_name))
    );
  const potmBowling = innings
    .flatMap((inn) => (inn.bowling ?? []).map((entry) => ({ entry, innings: inn })))
    .filter(({ entry }) => isPlayerOfMatch(entry.player_id, entry.player_name))
    .sort(
      (a, b) =>
        b.entry.wickets - a.entry.wickets ||
        a.entry.runs_conceded - b.entry.runs_conceded
    )[0];
  const potmBatting = innings
    .flatMap((inn) => (inn.batting ?? []).map((entry) => ({ entry, innings: inn })))
    .filter(({ entry }) => isPlayerOfMatch(entry.player_id, entry.player_name))
    .sort((a, b) => b.entry.runs - a.entry.runs)[0];
  const potmFigure = potmBowling && potmBowling.entry.wickets > 0
    ? `${potmBowling.entry.wickets}-${potmBowling.entry.runs_conceded} (${hundredMatch ? formatHundredBalls(potmBowling.entry.overs, potmBowling.entry.balls_bowled) : potmBowling.entry.overs})`
    : potmBatting
    ? `${potmBatting.entry.runs}${potmBatting.entry.is_not_out ? '*' : ''} (${potmBatting.entry.balls})`
    : null;

  const infoRows: Array<{ label: string; value: string; isPotm?: boolean; icon?: React.ReactNode }> = [
    {
      label: 'Match',
      value: match.title || `${match.home_team_name} vs ${match.away_team_name}`,
    },
    ...(match.tournament?.name || match.series_name
      ? [
          {
            label: 'Series / Tournament',
            value: [
              getDisplayCompetitionName(match.tournament?.name || match.series_name),
              match.season,
            ]
              .filter(Boolean)
              .join(' · '),
          },
        ]
      : []),
    ...(match.match_number
      ? [{ label: 'Match Number', value: matchOrdinal }]
      : []),
    {
      label: 'Format',
      value: matchFormat,
    },
    {
      label: 'Date',
      value: formatHeroDate(match.match_date),
      icon: <Calendar className="w-3.5 h-3.5 text-[#6E6E73] dark:text-[#A1A1AA] shrink-0" />,
    },
    {
      label: 'Stadium',
      value: match.venue || 'Not specified',
      icon: <MapPin className="w-3.5 h-3.5 text-[#6E6E73] dark:text-[#A1A1AA] shrink-0" />,
    },
    {
      label: 'Result',
      value: match.match_result || match.status,
    },
    ...(match.player_of_match_name
      ? [
          {
            label: 'Player of the Match',
            value: resolvePlayerName(match.player_of_match_player_id, match.player_of_match_name),
            isPotm: true,
            icon: <Award className="w-3.5 h-3.5 text-[#1D1D1F] dark:text-white/90 shrink-0" />,
          },
        ]
      : []),
    {
      label: 'Status',
      value: match.status,
    },
    ...(showSourceMetadata
      ? [
          {
            label: 'Source',
            value: `${match.data_source}${match.external_match_id ? ` · Ext ID: ${match.external_match_id}` : ''}`,
          },
        ]
      : []),
  ];
  const activeTabClass = compactHeader
    ? 'text-[#009270] dark:text-[#4DA3FF] border-[#009270] dark:border-[#4DA3FF]'
    : 'text-white border-white';
  const inactiveTabClass = compactHeader
    ? 'text-[#6E6E73] dark:text-[#A1A1AA] border-transparent hover:text-[#1D1D1F] dark:hover:text-white'
    : 'text-white/60 border-transparent hover:text-white/90';

  return (
    <div className={compactHeader ? 'space-y-4' : 'space-y-0'}>
      <div
        className={
          compactHeader
            ? ''
            : 'relative left-1/2 w-screen -translate-x-1/2 bg-[#009270] dark:bg-[#007A5E]'
        }
      >
      {/* Match result header */}
      {compactHeader ? (
      <section>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E9ED] py-1.5 dark:border-white/[0.08]">
          {/* Top Breadcrumb + Admin Actions */}
          <h1 className="min-w-0 truncate text-[10px] font-normal leading-tight text-[#586474] dark:text-[#A1A1AA]">
            {leftSide.name} vs {rightSide.name}, {matchOrdinal}
            {match.venue ? ` at ${match.venue}` : ''}, {leftSide.shortCode} vs {rightSide.shortCode}
            {matchDate ? `, ${matchDate}` : ''} - Full Scorecard
          </h1>

          {(onEditScorecard || publicLinkTo) && (
            <div className="flex shrink-0 items-center gap-2">
              {onEditScorecard && (
                <button
                  type="button"
                  onClick={onEditScorecard}
                  className="rounded border border-[#D8DEE5] bg-white px-2 py-1 text-[11px] font-medium text-[#1D1D1F] transition-colors hover:bg-[#F7F9FA] dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-white dark:hover:bg-white/[0.08]"
                >
                  <span>{innings.length === 0 ? 'Add Scorecard' : 'Edit Scorecard'}</span>
                </button>
              )}
              {publicLinkTo && (
                <Link
                  to={publicLinkTo}
                  className="inline-flex items-center gap-1 rounded border border-[#D8DEE5] bg-white px-2 py-1 text-[11px] font-medium text-[#1D1D1F] transition-colors hover:bg-[#F7F9FA] dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-white dark:hover:bg-white/[0.08]"
                >
                  <span>Open Page</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>
          )}
        </div>

        <div className="pb-1.5 pt-1.5">
          <div className="mb-0.5 text-[9px] font-semibold tracking-[0.12em] text-[#586474] dark:text-[#A1A1AA]">
            RESULT
          </div>
          <div className="mb-2 text-[11px] leading-4 text-[#586474] dark:text-[#A1A1AA]">
            {matchOrdinal}
            {match.venue ? `, ${match.venue}` : ''}
            {matchDate ? `, ${matchDate}` : ''}
            {seriesLabel && (
              <>
                {matchDate || match.venue ? ', ' : ' '}
                <Link to={seriesHref} className="underline underline-offset-2 hover:text-[#1D1D1F] dark:hover:text-white">
                  {seriesLabel}
                </Link>
              </>
            )}
          </div>

          <div className="space-y-1">
            {[{ side: leftSide, score: leftScore }, { side: rightSide, score: rightScore }].map(
              ({ side, score }) => (
                <div key={side.id ?? side.name} className="flex min-w-0 items-center justify-between gap-2">
                  <div className={`flex min-w-0 items-center gap-1.5 ${side.isWinner ? 'text-[#1D1D1F] dark:text-[#F5F5F7]' : 'text-[#737373] dark:text-[#A1A1AA]'}`}>
                    <TeamCrest side={side} size="scoreHeader" />
                    <span className="truncate text-sm font-semibold">{side.name}</span>
                  </div>
                  <div className="shrink-0 whitespace-nowrap text-right">
                    {score.overs && (
                      <span className="mr-1.5 text-[10px] text-[#969EAA]">
                        {score.overs}
                      </span>
                    )}
                    <span className={`text-base font-bold proportional-nums ${side.isWinner ? 'text-[#1D1D1F] dark:text-white' : 'text-[#737373] dark:text-[#A1A1AA]'}`}>
                      {score.score.replace(/-/g, '/')}
                    </span>
                  </div>
                </div>
              )
            )}
          </div>
        </div>

        {(match.match_result || match.match_date || !hasWinner) && (
          <div className="border-t border-[#E6E9ED] py-1.5 text-[13px] font-medium text-[#0066CC] dark:border-white/[0.08] dark:text-[#8ABEFF]">
            {match.match_result || match.status}
            {!match.match_result && match.match_date && ` · ${formatHeroDate(match.match_date)}`}
          </div>
        )}
      </section>
      ) : (
        <section className="relative isolate overflow-hidden bg-[#009270] text-white dark:bg-[#007A5E]">
          <div className="relative mx-auto flex min-h-[152px] max-w-5xl items-end px-4 pb-4 pt-10 sm:min-h-[168px] sm:px-8">
            <div className="absolute inset-x-3 top-3 z-20 flex items-center justify-between gap-2 sm:inset-x-8 sm:top-4">
              <Link
                to={seriesHref}
                aria-label={`Back to ${seriesLabel || 'results'}`}
                className="inline-flex min-w-0 items-center gap-1 rounded-md p-1 text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <ArrowLeft className="h-5 w-5 shrink-0" />
                <span className="truncate text-[11px] font-medium sm:text-xs">
                  Back to {seriesLabel ? `${seriesLabel} results` : 'Results'}
                </span>
              </Link>

              {(onEditScorecard || publicLinkTo) && (
                <div className="flex shrink-0 items-center gap-2">
                  {onEditScorecard && (
                    <button
                      type="button"
                      onClick={onEditScorecard}
                      className="rounded border border-white/20 bg-white/10 px-2 py-1 text-[11px] font-medium text-white transition-colors hover:bg-white/20"
                    >
                      {innings.length === 0 ? 'Add Scorecard' : 'Edit Scorecard'}
                    </button>
                  )}
                  {publicLinkTo && (
                    <Link
                      to={publicLinkTo}
                      className="inline-flex items-center gap-1 rounded border border-white/20 bg-white/10 px-2 py-1 text-[11px] font-medium text-white transition-colors hover:bg-white/20"
                    >
                      <span>Open Page</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  )}
                </div>
              )}
            </div>

            <div className="relative z-10 w-full max-w-3xl pb-1">
              <h1 className="sr-only">
                {match.title || `${leftSide.name} vs ${rightSide.name}`}
              </h1>
              <div className="mb-1 text-[10px] font-medium text-white/70 sm:text-xs">
                {[seriesLabel, matchOrdinal, matchDate].filter(Boolean).join(' · ')}
              </div>

              <div className="mt-2 max-w-2xl space-y-1">
                {[{ side: leftSide, score: leftScore }, { side: rightSide, score: rightScore }].map(
                  ({ side, score }) => (
                    <div
                      key={side.id ?? side.name}
                      className={`grid min-h-8 min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 ${
                        side.isWinner ? 'text-white' : 'text-white/65'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <TeamCrest side={side} size="scoreHeader" />
                        <span className="truncate text-xs font-semibold sm:text-sm">{side.name}</span>
                      </div>
                      <div className="shrink-0 whitespace-nowrap text-right">
                        {score.overs && (
                          <span className="mr-1.5 text-[10px] text-white/60">{score.overs}</span>
                        )}
                        <span className="text-base font-bold proportional-nums sm:text-lg">
                          {score.score.replace(/-/g, '/')}
                        </span>
                      </div>
                    </div>
                  )
                )}
              </div>

              {(match.match_result || !hasWinner) && (
                <div className="mt-1.5 text-[11px] font-medium text-[#A7C9FF] sm:text-xs">
                  {match.match_result || match.status}
                </div>
              )}
            </div>

          </div>
        </section>
      )}

      {/* Tab Controller: Summary | Scorecard | Match Info */}
      <div className={compactHeader ? 'w-full' : 'border-y border-white/10'}>
        <div
          role="tablist"
          aria-label="Match view tabs"
          className={`mx-auto grid w-full grid-cols-3 items-center gap-1 sm:gap-3 ${
            compactHeader
              ? 'max-w-5xl border-b border-black/[0.08] px-4 dark:border-white/[0.08] sm:px-8'
              : 'max-w-5xl px-4 sm:px-8'
          }`}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'summary'}
            onClick={() => setActiveTab('summary')}
            className={`relative w-full justify-center px-1 sm:px-4 py-2.5 border-b-2 text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 sm:gap-1.5 transition-colors cursor-pointer whitespace-nowrap min-w-0 ${
              activeTab === 'summary' ? activeTabClass : inactiveTabClass
            }`}
          >
            <Trophy className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Summary</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'scorecard'}
            onClick={() => setActiveTab('scorecard')}
            className={`relative w-full justify-center px-2 sm:px-4 py-2.5 border-b-2 text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 sm:gap-1.5 transition-colors cursor-pointer whitespace-nowrap min-w-0 ${
              activeTab === 'scorecard' ? activeTabClass : inactiveTabClass
            }`}
          >
            <ListOrdered className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Scorecard</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'info'}
            onClick={() => setActiveTab('info')}
            className={`relative w-full justify-center px-2 sm:px-4 py-2.5 border-b-2 text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 sm:gap-1.5 transition-colors cursor-pointer whitespace-nowrap min-w-0 ${
              activeTab === 'info' ? activeTabClass : inactiveTabClass
            }`}
          >
            <Info className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Match Info</span>
          </button>
        </div>
      </div>
      </div>

      {/* Summary Tab */}
      {activeTab === 'summary' ? (
        <div className="mt-3 flex flex-col gap-6">
          {match.player_of_match_name && (
            <section className="apple-card rounded-none bg-white dark:bg-[#1C1C21] px-3 pt-3 pb-0">
              <div className="flex items-end gap-3">
                <ScorecardPlayerImage
                  image={
                    match.player_of_match_player_id
                      ? playerImages[match.player_of_match_player_id]
                      : null
                  }
                  size="lg"
                />
                <div className="min-w-0 flex-1 self-center">
                  {match.player_of_match_player_id ? (
                    <Link
                      to={`/players/${match.player_of_match_player_id}`}
                      className="block truncate text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] hover:underline"
                    >
                      {resolvePlayerName(match.player_of_match_player_id, match.player_of_match_name)}
                    </Link>
                  ) : (
                    <div className="truncate text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {resolvePlayerName(match.player_of_match_player_id, match.player_of_match_name)}
                    </div>
                  )}
                  <div className="text-[10px] leading-3 text-[#6E6E73] dark:text-[#A1A1AA]">
                    Player of the Match
                  </div>
                </div>
                {potmFigure && (
                  <div className="shrink-0 self-center text-right text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                    {potmFigure}
                  </div>
                )}
              </div>
            </section>
          )}

          {regulationInnings.length > 0 && (
            <section className="apple-card rounded-none bg-white dark:bg-[#1C1C21] overflow-hidden">
              <div className="px-3 py-2.5 border-b border-black/[0.06] dark:border-white/[0.08]">
                <h2 className="font-display text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  Team Scores by Phase
                </h2>
              </div>
              {delLoading ? (
                <p className="px-3 py-3 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                  Loading phase scores…
                </p>
              ) : deliveriesCount === 0 ? (
                <p className="px-3 py-3 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                  Ball-by-ball data is unavailable for phase scores.
                </p>
              ) : (
                <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                  {[...regulationInnings]
                    .sort((a, b) => a.innings_number - b.innings_number)
                    .map((inn) => {
                      const phaseScores = getInningsPhaseScores(inn.id);
                      return (
                        <div key={inn.id} className="px-3 py-2.5">
                          <div className="mb-2 flex items-center justify-between gap-2 text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                            <span>{toShortTeamCode(inn.batting_team_name)} · {formatInningsOrdinal(inn.innings_number)} innings</span>
                            <span>
                              {inn.total_runs}/{inn.total_wickets}
                            </span>
                          </div>
                          {phaseScores.length > 0 ? (
                            <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,0.7fr)] gap-x-2 gap-y-1.5 text-[10px] sm:text-xs">
                              <span className="text-[#6E6E73] dark:text-[#A1A1AA]">Phase</span>
                              <span className="text-right text-[#6E6E73] dark:text-[#A1A1AA]">Runs</span>
                              <span className="text-right text-[#6E6E73] dark:text-[#A1A1AA]">Score at end</span>
                              <span className="text-right text-[#6E6E73] dark:text-[#A1A1AA]">RR</span>
                              {phaseScores.map((phase) => (
                                <Fragment key={phase.label} >
                                  <span className="text-[#1D1D1F] dark:text-[#F5F5F7]">{phase.label}</span>
                                  <span className="text-right font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                                    {phase.phaseRuns}
                                  </span>
                                  <span className="text-right font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                                    {phase.endScore}
                                  </span>
                                  <span className="text-right font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                                    {phase.runRate?.toFixed(2) ?? '—'}
                                  </span>
                                </Fragment>
                              ))}
                            </div>
                          ) : (
                            <p className="text-[11px] text-[#6E6E73] dark:text-[#A1A1AA]">
                              No phase delivery data recorded.
                            </p>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}
            </section>
          )}

          <section className="order-2 apple-card rounded-2xl bg-white dark:bg-[#1C1C21] overflow-hidden">
            <div className="px-4 py-3 border-b border-black/[0.06] dark:border-white/[0.08] bg-[#FAFAFC] dark:bg-white/[0.03]">
              <h2 className="font-display text-lg font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                Playing XI
              </h2>
            </div>
            <MatchSquadTab
              match={match}
              innings={innings}
              leftTeam={leftSide}
              rightTeam={rightSide}
              playerImages={playerImages}
            />
          </section>

          <section className="order-1">
            <div className="flex items-center justify-between gap-3 px-1 py-2 sm:py-3">
              <h2 className="font-display text-base font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] sm:text-lg">
                Top Performers
              </h2>
            </div>
            {regulationInnings.length === 0 ? (
              <div className="py-6 text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
                No innings performance data recorded for this match.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-1 sm:gap-6">
                {[...regulationInnings]
                  .sort((a, b) => a.innings_number - b.innings_number)
                  .map((inn) => {
                    const battingPerformers = [...(inn.batting ?? [])]
                      .filter((entry) => !entry.did_not_bat)
                      .sort(
                        (a, b) =>
                          b.runs - a.runs ||
                          a.balls - b.balls ||
                          a.batting_position - b.batting_position
                      )
                      .slice(0, 2)
                      .map((entry) => ({
                        key: `${inn.id}-bat-${entry.id}`,
                        playerId: entry.player_id,
                        name: resolvePlayerName(entry.player_id, entry.player_name),
                        figure: `${entry.runs}${entry.is_not_out ? '*' : ''} (${entry.balls})`,
                        metric: `SR: ${Number(entry.strike_rate).toFixed(2)}`,
                        details: [
                          `${entry.runs} runs from ${entry.balls} balls`,
                          `${entry.fours} fours · ${entry.sixes} sixes`,
                          ...(entry.dismissal_text
                            ? [`Dismissal: ${entry.dismissal_text}`]
                            : entry.is_not_out
                            ? ['Not out']
                            : []),
                        ],
                      }));
                    const bowlingPerformers = [...(inn.bowling ?? [])]
                      .filter((entry) => entry.wickets > 0)
                      .sort(
                        (a, b) =>
                          b.wickets - a.wickets ||
                          a.runs_conceded - b.runs_conceded ||
                          Number(a.overs) - Number(b.overs)
                      )
                      .slice(0, 1)
                      .map((entry) => ({
                        key: `${inn.id}-bowl-${entry.id}`,
                        playerId: entry.player_id,
                        name: resolvePlayerName(entry.player_id, entry.player_name),
                        figure: `${entry.wickets}-${entry.runs_conceded} (${hundredMatch ? formatHundredBalls(entry.overs, entry.balls_bowled) : entry.overs})`,
                        metric: `ER: ${Number(entry.economy).toFixed(2)}`,
                        details: [
                          `${hundredMatch ? formatHundredBalls(entry.overs, entry.balls_bowled) : `${entry.overs} overs`} · ${entry.maidens} maidens`,
                          `${entry.wickets} wickets · ${entry.runs_conceded} runs`,
                          `Economy: ${Number(entry.economy).toFixed(2)}`,
                        ],
                      }));
                    const battingTeam = toShortTeamCode(inn.batting_team_name);
                    const performers = [...battingPerformers, ...bowlingPerformers];

                    return (
                      <div key={inn.id} className="min-w-0">
                        <div className="flex flex-col items-start gap-0.5 px-1 py-2 border-b border-black/[0.08] text-[11px] font-medium leading-4 text-[#6E6E73] dark:border-white/[0.1] dark:text-[#A1A1AA] sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:py-3 sm:text-sm sm:leading-normal">
                          <span>
                            {battingTeam} - {formatInningsOrdinal(inn.innings_number)} Inns
                          </span>
                        </div>
                        {performers.length === 0 ? (
                          <div className="py-2 text-[9px] text-[#6E6E73] dark:text-[#A1A1AA] sm:py-3 sm:text-xs">
                            No batting or bowling figures recorded.
                          </div>
                        ) : (
                          <div className="divide-y divide-black/[0.08] dark:divide-white/[0.08]">
                            {performers.map((performer) => {
                              const expanded = Boolean(expandedSummaryRows[performer.key]);
                              return (
                                <div key={performer.key} className="py-2.5 sm:py-3">
                                  <div className="flex items-center gap-2 sm:gap-3">
                                    <ScorecardPlayerImage
                                      image={
                                        performer.playerId
                                          ? playerImages[performer.playerId]
                                          : null
                                      }
                                      size="sm"
                                    />
                                    <div className="min-w-0 flex-1">
                                      {performer.playerId ? (
                                        <Link
                                          to={`/players/${performer.playerId}`}
                                          className="block truncate text-xs font-medium leading-4 text-[#1D1D1F] dark:text-[#F5F5F7] hover:underline sm:text-base sm:leading-normal"
                                        >
                                          {renderPlayerName(performer.playerId, performer.name)}
                                        </Link>
                                      ) : (
                                        <div className="truncate text-xs font-medium leading-4 text-[#1D1D1F] dark:text-[#F5F5F7] sm:text-base sm:leading-normal">
                                          {renderPlayerName(performer.playerId, performer.name)}
                                        </div>
                                      )}
                                      <div className="text-[11px] leading-4 text-[#6E6E73] dark:text-[#A1A1AA] sm:text-sm sm:leading-normal">
                                        {performer.metric}
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      aria-expanded={expanded}
                                      aria-label={`${expanded ? 'Hide' : 'Show'} ${performer.name} details`}
                                      onClick={() =>
                                        setExpandedSummaryRows((previous) => ({
                                          ...previous,
                                          [performer.key]: !previous[performer.key],
                                        }))
                                      }
                                      className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] sm:gap-1 sm:text-base"
                                    >
                                      <span>{performer.figure}</span>
                                      {expanded ? (
                                        <ChevronDown className="h-4 w-4 rotate-180" />
                                      ) : (
                                        <ChevronDown className="h-4 w-4" />
                                      )}
                                    </button>
                                  </div>
                                  {expanded && (
                                    <div className="ml-8 mt-2 grid grid-cols-1 gap-1 text-[11px] text-[#6E6E73] dark:text-[#A1A1AA] sm:ml-10 sm:mt-3 sm:grid-cols-3 sm:gap-2 sm:text-sm">
                                      {performer.details.map((detail) => (
                                        <span
                                          key={detail}
                                          className="rounded-md bg-[#F5F5F7] dark:bg-[#25252B] px-2.5 py-2"
                                        >
                                          {detail}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </section>
        </div>
      ) : activeTab === 'info' ? (
        <div className="space-y-6">
          <MatchTeamFormAndHistory
            leftSide={leftSide}
            rightSide={rightSide}
            matches={teamInsightMatches}
            isLoading={teamInsightsLoading}
            error={teamInsightsError}
          />
          <section className="apple-card rounded-2xl bg-white dark:bg-[#1C1C21] overflow-hidden">
            <div className="px-4 py-3 border-b border-black/[0.06] dark:border-white/[0.08] bg-[#FAFAFC] dark:bg-white/[0.03]">
              <h2 className="font-display text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                Match Information
              </h2>
            </div>
            <dl className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
              {infoRows.map((row) => (
                <div
                  key={row.label}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-6 hover:bg-[#FAFAFC] dark:hover:bg-white/[0.02] transition-colors"
                >
                  <dt className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1AA] shrink-0">
                    {row.label}
                  </dt>
                  <dd className="text-xs sm:text-[13px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7] sm:text-right inline-flex items-center sm:justify-end gap-1.5 ">
                    {row.icon}
                    {row.isPotm && match.player_of_match_player_id ? (
                      <Link
                        to={`/players/${match.player_of_match_player_id}`}
                        className="text-[#1D1D1F] dark:text-[#F5F5F7] hover:underline font-semibold"
                      >
                        {row.value}
                      </Link>
                    ) : (
                      <span>{row.value}</span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      ) : !activeInnings ? (
        <div className="apple-card rounded-2xl bg-white dark:bg-[#1C1C21] p-8 text-center space-y-3">
          <div className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
            No detailed innings records stored for this match yet.
          </div>
          {onEditScorecard && (
            <button
              type="button"
              onClick={onEditScorecard}
              className="apple-btn-primary rounded-xl px-4 py-2 text-xs inline-flex items-center gap-1.5"
            >
              <ClipboardEdit className="w-3.5 h-3.5" />
              <span>Add Scorecard</span>
            </button>
          )}
        </div>
      ) : (
        <div
          className={
            compactHeader
              ? 'rounded-md bg-white dark:bg-[#161A18]'
              : 'relative left-1/2 w-screen -translate-x-1/2 bg-white dark:bg-[#080D10]'
          }
        >
        <div
          className={
            compactHeader
              ? 'space-y-4 p-3 text-[#1D1D1F] dark:p-4 dark:text-[#D1D5D8] sm:p-5'
              : 'mx-auto max-w-5xl space-y-2 px-4 pb-2 pt-3 text-[#1D1D1F] dark:text-[#D1D5D8] sm:px-6'
          }
        >
          {/* Team and innings score switcher */}
          <div className="w-full">
            <div
              role="group"
              aria-label="Select innings scorecard"
              className="flex w-full flex-nowrap items-center gap-2 overflow-x-auto pb-1"
            >
              {innings.map((inn, idx) => {
                const code = teamNamesMatch(inn.batting_team_name, match.home_team_name)
                  ? homeShort
                  : teamNamesMatch(inn.batting_team_name, match.away_team_name)
                    ? awayShort
                    : toShortTeamCode(inn.batting_team_name);
                const scoreLabel = `${inn.total_runs}-${inn.total_wickets}`;
                const oversLabel = hundredMatch ? formatHundredBalls(inn.overs) : inn.overs;

                return (
                  <button
                    key={inn.id}
                    type="button"
                    onClick={() => setActiveInningsIdx(idx)}
                    aria-pressed={idx === activeInningsIdx}
                    className={`flex min-w-[calc(50%-0.375rem)] flex-1 items-baseline justify-center gap-1 rounded-sm border px-2.5 py-1.5 text-center whitespace-nowrap transition-colors cursor-pointer ${
                      idx === activeInningsIdx
                        ? 'border-[#009270] bg-[#009270] text-white dark:border-[#007A5E] dark:bg-[#007A5E]'
                        : 'border-black/[0.1] bg-white text-[#66717A] hover:bg-[#F4F7F9] dark:border-[#1D2830] dark:bg-transparent dark:text-[#A7B0B5] dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    <span className="text-[13px] font-medium">
                      {inn.super_over ? `SO ${code}` : code}
                    </span>
                    <span className="text-[13px] font-medium">
                      {scoreLabel}
                    </span>
                    {oversLabel && (
                      <span className="text-[13px] font-medium">
                        ({oversLabel})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {showDeliveries ? (
            <div className="space-y-1">
              <div className="py-2.5 border-b border-black/[0.08] dark:border-white/[0.1] flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  Ball-by-Ball Commentary — {activeInnings.batting_team_name}
                </h3>
                <span className="text-xs text-[#6E6E73] ">
                  {inningsDeliveries.length} deliveries
                </span>
              </div>
              {delLoading ? (
                <div className="py-6 text-xs text-[#6E6E73]">Loading deliveries…</div>
              ) : (
                <div className="max-h-96 overflow-y-auto divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                  {inningsDeliveries.map((d) => (
                    <div
                      key={d.id}
                      className="py-2 text-xs flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]  w-10 shrink-0">
                          {d.over_number}.{d.ball_number}
                        </span>
                        <span className="text-[#6E6E73] truncate">
                          <span className="text-[#1D1D1F] dark:text-[#F5F5F7] font-medium">
                            {renderPlayerName(d.bowler_player_id, d.bowler_name)}
                          </span>{' '}
                          to{' '}
                          <span className="text-[#1D1D1F] dark:text-[#F5F5F7] font-medium">
                            {renderPlayerName(d.batter_player_id, d.batter_name)}
                          </span>
                          {d.extras_type ? ` (${d.extras_type})` : ''}
                        </span>
                      </div>
                      <div className="shrink-0 flex items-center gap-2 ">
                        {d.is_wicket ? (
                          <span className="px-2 py-0.5 rounded bg-[#FEECEE] text-[#1D1D1F] font-semibold">
                            W ({d.wicket_kind})
                          </span>
                        ) : (
                          <span
                            className={`px-2 py-0.5 rounded font-semibold ${
                              d.runs_total >= 4
                                ? 'bg-[#EEF5FF] text-[#1D1D1F]'
                                : 'bg-[#F5F5F7] dark:bg-white/[0.06] text-[#1D1D1F] dark:text-[#F5F5F7]'
                            }`}
                          >
                            {d.runs_total}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Batting Table */}
              <section className="overflow-hidden bg-transparent">
                <div className="overflow-x-hidden md:overflow-x-auto">
                  <table className="w-full table-fixed text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#D8DEE5] bg-[#ECEBEB] text-[11px] uppercase text-[#666666] dark:border-[#1D2830] dark:bg-[#1C211E] dark:text-[#9AA5A0]">
                        <th className="w-[46%] px-2 py-1.5 font-medium sm:px-3">
                          <span className="inline-flex items-center gap-1 text-[#666666] dark:text-[#9AA5A0]">
                            Batter
                            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                        </th>
                        <th className="w-[8%] px-1 py-1.5 text-right font-medium">R</th>
                        <th className="w-[8%] px-1 py-1.5 text-right font-medium">B</th>
                        <th className="w-[8%] px-1 py-1.5 text-right font-medium">4s</th>
                        <th className="w-[8%] px-1 py-1.5 text-right font-medium">6s</th>
                        <th className="w-[16%] px-2 py-1.5 text-right font-medium sm:px-3">SR</th>
                        <th className="w-[6%] px-1 py-1.5" aria-hidden="true" />
                      </tr>
                    </thead>
                    <tbody className="text-[#1D1D1F] dark:text-[#D1D5D8]">
                      {(activeInnings.batting ?? [])
                        .filter((b) => !b.did_not_bat)
                        .map((b) => {
                          const expanded = Boolean(expandedBattingRows[b.id]);
                          const batterDeliveries = inningsDeliveries.filter((delivery) =>
                            b.player_id
                              ? delivery.batter_player_id === b.player_id
                              : delivery.batter_name.trim().toLowerCase().replace(/\s+/g, ' ') ===
                                b.player_name.trim().toLowerCase().replace(/\s+/g, ' ')
                          );
                          const paceRuns = batterDeliveries.reduce((total, delivery) => {
                            const bowler = delivery.bowler_player_id
                              ? playersById.get(delivery.bowler_player_id)
                              : playersByName.get(
                                  delivery.bowler_name.trim().toLowerCase().replace(/\s+/g, ' ')
                                );
                            const style = bowler?.bowling_style?.toLowerCase() ?? '';
                            return /fast|medium|seam/.test(style)
                              ? total + delivery.runs_batter
                              : total;
                          }, 0);
                          const spinRuns = batterDeliveries.reduce((total, delivery) => {
                            const bowler = delivery.bowler_player_id
                              ? playersById.get(delivery.bowler_player_id)
                              : playersByName.get(
                                  delivery.bowler_name.trim().toLowerCase().replace(/\s+/g, ' ')
                                );
                            const style = bowler?.bowling_style?.toLowerCase() ?? '';
                            return /spin|break|orthodox|wrist|chinaman/.test(style)
                              ? total + delivery.runs_batter
                              : total;
                          }, 0);
                          const runsByBowler = batterDeliveries.reduce(
                            (totals, delivery) => {
                              const bowler = delivery.bowler_player_id
                                ? playersById.get(delivery.bowler_player_id)
                                : playersByName.get(
                                    delivery.bowler_name.trim().toLowerCase().replace(/\s+/g, ' ')
                                  );
                              const key =
                                bowler?.id ??
                                delivery.bowler_player_id ??
                                delivery.bowler_name.trim().toLowerCase().replace(/\s+/g, ' ');
                              const current = totals.get(key) ?? {
                                name: resolvePlayerName(delivery.bowler_player_id, delivery.bowler_name),
                                runs: 0,
                              };
                              current.runs += delivery.runs_batter;
                              totals.set(key, current);
                              return totals;
                            },
                            new Map<string, { name: string; runs: number }>()
                          );
                          const mostRunsAgainstBowler = [...runsByBowler.values()].sort(
                            (a, b) => b.runs - a.runs || a.name.localeCompare(b.name)
                          )[0];
                          const phaseRuns = batterDeliveries.reduce(
                            (totals, delivery) => {
                              if (delivery.over_number < 6) {
                                totals.firstSix += delivery.runs_batter;
                              } else if (delivery.over_number < 16) {
                                totals.middleOvers += delivery.runs_batter;
                              } else if (delivery.over_number < 20) {
                                totals.finalOvers += delivery.runs_batter;
                              }
                              return totals;
                            },
                            { firstSix: 0, middleOvers: 0, finalOvers: 0 }
                          );
                          const strikeRateAtBalls: Record<number, number | null> = {
                            10: null,
                            25: null,
                            50: null,
                          };
                          let ballsFaced = 0;
                          let runsScored = 0;
                          for (const delivery of batterDeliveries) {
                            if (/\bwd\s*:|\bwide/i.test(delivery.extras_type)) continue;
                            ballsFaced += 1;
                            runsScored += delivery.runs_batter;
                            if (ballsFaced in strikeRateAtBalls) {
                              strikeRateAtBalls[ballsFaced] = (runsScored / ballsFaced) * 100;
                            }
                          }
                          const overallStrikeRate =
                            ballsFaced > 0 ? (runsScored / ballsFaced) * 100 : null;
                          const boundaryRuns = b.fours * 4 + b.sixes * 6;

                          return (
                            <Fragment key={b.id}>
                              <tr className="border-b border-[#E6E9ED] hover:bg-[#F7F9FA] dark:border-[#1D2830] dark:hover:bg-white/[0.025]">
                            <td className="min-w-0 px-2 py-0 sm:px-3">
                              <div className="flex min-w-0 items-end gap-2">
                                {b.player_id && (
                                  <ScorecardPlayerImage
                                    image={playerImages[b.player_id]}
                                    bare
                                    size="xs"
                                  />
                                )}
                                <div className="min-w-0 flex-1 py-2">
                                  <div className="truncate font-medium text-[13px] leading-4">
                                    {b.player_id ? (
                                      <Link to={`/players/${b.player_id}`} className="hover:underline">
                                        {renderPlayerName(b.player_id, b.player_name)}
                                      </Link>
                                    ) : (
                                      renderPlayerName(b.player_id, b.player_name)
                                    )}
                                  </div>
                                  <div className="mt-px break-words text-[11px] leading-4 text-[#666666] dark:text-[#9AA5A0]">
                                    {b.dismissal_text
                                      ? formatDismissalText(b.dismissal_text, [
                                          resolvePlayerName(b.bowler_player_id, b.bowler_name),
                                          resolvePlayerName(b.fielder_player_id, b.fielder_name),
                                        ])
                                      : b.is_not_out
                                      ? 'not out'
                                      : '—'}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="px-1 py-2 text-right align-middle font-semibold proportional-nums sm:px-2">
                              {b.runs}
                            </td>
                            <td className="px-1 py-2 text-right align-middle proportional-nums sm:px-2">
                              {b.balls}
                            </td>
                            <td className="px-1 py-2 text-right align-middle proportional-nums sm:px-2">{b.fours}</td>
                            <td
                              className={`px-1 py-2 text-right align-middle proportional-nums sm:px-2 ${
                                b.sixes === 0
                                  ? 'text-[#A1A1AA] dark:text-[#71717A]'
                                  : ''
                              }`}
                            >
                              {b.sixes}
                            </td>
                            <td className="px-2 py-2 text-right align-middle proportional-nums sm:px-3">
                              {Number(b.strike_rate).toFixed(2)}
                            </td>
                            <td className="py-2 px-1 text-right text-[#737B80] dark:text-[#66737A]">
                              <button
                                type="button"
                                aria-expanded={expanded}
                                aria-label={`${expanded ? 'Hide' : 'Show'} ${b.player_name} batting breakdown`}
                                onClick={() =>
                                  setExpandedBattingRows((previous) => ({
                                    ...previous,
                                    [b.id]: !previous[b.id],
                                  }))
                                }
                                className="inline-flex p-1"
                              >
                                <ChevronDown
                                  className={`h-4 w-4 transition-transform ${expanded ? 'rotate-180' : ''}`}
                                />
                              </button>
                            </td>
                          </tr>
                              {expanded && (
                                <tr className="border-b border-[#E6E9ED] dark:border-[#1D2830]">
                                  <td colSpan={7} className="px-3 py-2.5">
                                    {delLoading ? (
                                      <div className="text-[11px] text-[#6E6E73] dark:text-[#A1A1AA]">
                                        Loading batting breakdown…
                                      </div>
                                    ) : deliveriesCount === 0 || batterDeliveries.length === 0 ? (
                                      <div className="text-[11px] text-[#6E6E73] dark:text-[#A1A1AA]">
                                        Ball-by-ball data is unavailable for this batter.
                                      </div>
                                    ) : (
                                      <ul className="grid grid-cols-2 gap-x-4 gap-y-2 text-[11px] text-[#6E6E73] dark:text-[#A1A1AA] sm:grid-cols-3">
                                        <li className="flex min-w-0 flex-col items-start gap-0">
                                          <span>Runs vs pace</span>
                                          <strong className="text-[#1D1D1F] dark:text-[#F5F5F7]">{paceRuns}</strong>
                                        </li>
                                        <li className="flex min-w-0 flex-col items-start gap-0">
                                          <span>Runs vs spin</span>
                                          <strong className="text-[#1D1D1F] dark:text-[#F5F5F7]">{spinRuns}</strong>
                                        </li>
                                        <li className="flex min-w-0 flex-col items-start gap-0">
                                          <span>Runs in boundaries</span>
                                          <strong className="text-[#1D1D1F] dark:text-[#F5F5F7]">{boundaryRuns}</strong>
                                        </li>
                                        <li className="flex min-w-0 flex-col items-start gap-0">
                                          <span>Dot balls</span>
                                          <strong className="text-[#1D1D1F] dark:text-[#F5F5F7]">
                                            {batterDeliveries.filter((delivery) => delivery.runs_total === 0).length}
                                          </strong>
                                        </li>
                                        <li className="flex min-w-0 flex-col items-start gap-0">
                                          <span>1st 6 overs</span>
                                          <strong className="text-[#1D1D1F] dark:text-[#F5F5F7]">{phaseRuns.firstSix}</strong>
                                        </li>
                                        <li className="flex min-w-0 flex-col items-start gap-0">
                                          <span>7-16 overs</span>
                                          <strong className="text-[#1D1D1F] dark:text-[#F5F5F7]">{phaseRuns.middleOvers}</strong>
                                        </li>
                                        <li className="flex min-w-0 flex-col items-start gap-0">
                                          <span>17-20 overs</span>
                                          <strong className="text-[#1D1D1F] dark:text-[#F5F5F7]">{phaseRuns.finalOvers}</strong>
                                        </li>
                                        <li className="flex min-w-0 flex-col items-start gap-0">
                                          <span>SR through 10 balls</span>
                                          <strong className="text-[#1D1D1F] dark:text-[#F5F5F7]">
                                            {strikeRateAtBalls[10]?.toFixed(2) ?? '—'}
                                          </strong>
                                        </li>
                                        <li className="flex min-w-0 flex-col items-start gap-0">
                                          <span>SR through 25 balls</span>
                                          <strong className="text-[#1D1D1F] dark:text-[#F5F5F7]">
                                            {strikeRateAtBalls[25]?.toFixed(2) ?? '—'}
                                          </strong>
                                        </li>
                                        <li className="flex min-w-0 flex-col items-start gap-0">
                                          <span>SR through 50 balls</span>
                                          <strong className="text-[#1D1D1F] dark:text-[#F5F5F7]">
                                            {strikeRateAtBalls[50]?.toFixed(2) ?? '—'}
                                          </strong>
                                        </li>
                                        <li className="flex min-w-0 flex-col items-start gap-0">
                                          <span>Overall strike rate</span>
                                          <strong className="text-[#1D1D1F] dark:text-[#F5F5F7]">
                                            {overallStrikeRate?.toFixed(2) ?? '—'}
                                          </strong>
                                        </li>
                                        {mostRunsAgainstBowler && (
                                          <li className="flex min-w-0 flex-col items-start gap-0">
                                            <span>Most runs against</span>
                                            <strong className="text-[#1D1D1F] dark:text-[#F5F5F7]">
                                              {mostRunsAgainstBowler.name} ({mostRunsAgainstBowler.runs})
                                            </strong>
                                          </li>
                                        )}
                                      </ul>
                                    )}
                                  </td>
                                </tr>
                              )}
                            </Fragment>
                          );
                        })}

                      {activeInnings.extras && (
                        <tr className="border-b border-[#E6E9ED] dark:border-white/[0.08]">
                          <td className="px-2 py-2 font-semibold leading-4 sm:px-3">
                            <span className="block">Extras</span>
                            <span className="block break-words text-[10px] font-normal leading-3.5 text-[#586474] dark:text-[#A1A1AA]">
                              (b {activeInnings.extras.byes}, lb {activeInnings.extras.leg_byes}, w {activeInnings.extras.wides}, nb {activeInnings.extras.no_balls})
                            </span>
                          </td>
                          <td colSpan={6} className="px-3 py-2 text-right font-semibold proportional-nums">
                            {activeInnings.extras.total_extras}
                          </td>
                        </tr>
                      )}

                      <tr className="bg-[#F4F5F4] font-semibold dark:bg-[#1C211E]">
                        <td className="px-2 py-2 leading-4 sm:px-3">
                          <span className="block">Total</span>
                          <span className="block break-words text-[10px] font-normal leading-3.5 text-[#586474] dark:text-[#A1A1AA]">
                            ({hundredMatch
                              ? formatHundredBalls(activeInnings.overs)
                              : `${activeInnings.overs} overs`}, RR {Number(activeInnings.run_rate).toFixed(2)}
                            {activeInnings.target_runs ? `, Target ${activeInnings.target_runs}` : ''})
                          </span>
                        </td>
                        <td colSpan={6} className="px-3 py-2 text-right font-bold proportional-nums">
                          {activeInnings.total_runs}/{activeInnings.total_wickets}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Did Not Bat */}
                {(activeInnings.batting ?? []).some((b) => b.did_not_bat) && (
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-black/[0.06] px-3 py-3 text-xs text-[#6E6E73] dark:border-white/[0.08] dark:text-[#A1A1AA] sm:px-4">
                    <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                      Did not bat:
                    </span>
                    {(activeInnings.batting ?? [])
                      .filter((b) => b.did_not_bat)
                      .map((b) => (
                        <span
                          key={b.id}
                          className="rounded bg-[#F3F5F7] px-1.5 py-0.5 text-[11px] leading-4 dark:bg-white/[0.06]"
                        >
                          {renderPlayerName(b.player_id, b.player_name)}
                        </span>
                      ))}
                  </div>
                )}
              </section>

              {/* Bowling Table */}
              <section className="overflow-hidden bg-transparent">
                <div className="overflow-x-hidden md:overflow-x-auto">
                  <table className="w-full table-fixed text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#D8DEE5] bg-[#ECEBEB] text-[11px] uppercase text-[#666666] dark:border-[#1D2830] dark:bg-[#1C211E] dark:text-[#9AA5A0]">
                        <th className="w-[38%] px-2 py-1.5 font-medium sm:px-3">Bowler</th>
                        <th className="w-[10%] px-1 py-1.5 text-right font-medium">
                          {hundredMatch ? 'Balls' : 'O'}
                        </th>
                        <th className="w-[6%] px-1 py-1.5 text-right font-medium">M</th>
                        <th className="w-[7%] px-1 py-1.5 text-right font-medium">R</th>
                        <th className="w-[7%] px-1 py-1.5 text-right font-medium">W</th>
                        <th className="w-[12%] px-1 py-1.5 text-right font-medium">ECON</th>
                        <th className="w-[7%] px-1 py-1.5 text-right font-medium">0s</th>
                        <th className="w-[6%] px-1 py-1.5 text-right font-medium">WD</th>
                        <th className="w-[7%] px-1 py-1.5 text-right font-medium">NB</th>
                      </tr>
                    </thead>
                    <tbody className="text-[#1D1D1F] dark:text-[#D1D5D8]">
                      {(activeInnings.bowling ?? []).map((bw) => (
                        <tr
                          key={bw.id}
                          className="border-b border-[#E6E9ED] last:border-0 hover:bg-[#F7F9FA] dark:border-[#1D2830] dark:hover:bg-white/[0.025]"
                        >
                          <td className="min-w-0 px-2 py-0 sm:px-3">
                            <div className="flex items-end gap-2">
                              {bw.player_id && (
                                <ScorecardPlayerImage
                                  image={playerImages[bw.player_id]}
                                  bare
                                  size="xs"
                                />
                              )}
                              <div className="min-w-0 flex-1 py-2">
                                {bw.player_id ? (
                                  <Link
                                    to={`/players/${bw.player_id}`}
                                    className="block truncate font-medium text-[13px] leading-4 hover:underline"
                                  >
                                    {renderPlayerName(bw.player_id, bw.player_name)}
                                  </Link>
                                ) : (
                                  <div className="truncate font-medium text-[13px] leading-4">
                                    {renderPlayerName(bw.player_id, bw.player_name)}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-1 py-2 text-right align-middle proportional-nums">
                            {hundredMatch ? bw.balls_bowled : bw.overs}
                          </td>
                          <td
                            className={`px-1 py-2 text-right align-middle proportional-nums ${
                              bw.maidens === 0
                                ? 'text-[#A1A1AA] dark:text-[#71717A]'
                                : ''
                            }`}
                          >
                            {bw.maidens}
                          </td>
                          <td className="px-1 py-2 text-right align-middle proportional-nums">
                            {bw.runs_conceded}
                          </td>
                          <td className="px-1 py-2 text-right align-middle font-semibold proportional-nums">
                            {bw.wickets}
                          </td>
                          <td className="px-1 py-2 text-right align-middle proportional-nums">
                            {Number(bw.economy).toFixed(2)}
                          </td>
                          <td className="px-1 py-2 text-right align-middle proportional-nums">
                            {bw.dots}
                          </td>
                          <td
                            className={`px-1 py-2 text-right align-middle proportional-nums ${
                              bw.wides === 0 ? 'text-[#A1A1AA] dark:text-[#71717A]' : ''
                            }`}
                          >
                            {bw.wides}
                          </td>
                          <td
                            className={`px-1 py-2 text-right align-middle proportional-nums ${
                              bw.no_balls === 0
                                ? 'text-[#A1A1AA] dark:text-[#71717A]'
                                : ''
                            }`}
                          >
                            {bw.no_balls}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Fall of Wickets */}
              <div className="grid grid-cols-1 gap-4">
                {/* Fall of Wickets */}
                <section className="overflow-hidden rounded-md border border-[#D8DEE5] bg-white shadow-sm dark:border-white/[0.1] dark:bg-[#1C1C21] dark:shadow-black/20">
                  <h3 className="bg-[#E9EDF1] dark:bg-[#252B33] px-3 py-2.5 text-sm font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
                    Fall of Wickets
                  </h3>
                  {(activeInnings.fall_of_wickets ?? []).length === 0 ? (
                    <div className="px-3 py-3 text-xs text-[#586474] dark:text-[#A1A1AA]">
                      No fall-of-wickets timeline recorded.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[360px] text-left text-xs">
                        <thead className="bg-[#F3F5F7] dark:bg-white/[0.04] text-[#586474] dark:text-[#A1A1AA]">
                          <tr className="border-b border-[#D8DEE5] dark:border-white/[0.1]">
                            <th className="py-2 px-3 font-semibold">Wkt</th>
                            <th className="py-2 px-3 font-semibold text-right">Score</th>
                            <th className="py-2 px-3 font-semibold">Batter</th>
                            <th className="py-2 px-3 font-semibold text-right">
                              {hundredMatch ? 'Balls' : 'Overs'}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="text-[#1D1D1F] dark:text-[#F5F5F7]">
                          {(activeInnings.fall_of_wickets ?? []).map((f) => (
                            <tr key={f.id} className="border-b border-[#E6E9ED] last:border-0 dark:border-white/[0.08]">
                              <td className="py-2 px-3 proportional-nums">{f.wicket_number}</td>
                              <td className="py-2 px-3 text-right proportional-nums">{f.score}</td>
                              <td className="py-2 px-3 font-medium">
                                {renderPlayerName(f.out_player_id, f.out_player_name)}
                              </td>
                              <td className="py-2 px-3 text-right proportional-nums">
                                {hundredMatch ? formatHundredBalls(f.overs) : f.overs}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>

              <section className="overflow-hidden rounded-md border border-[#D8DEE5] bg-white dark:border-white/[0.1] dark:bg-[#1C1C21]">
                <h3 className="px-3 pt-3 text-sm font-bold text-[#1D1D1F] dark:text-[#F5F5F7] sm:px-4 sm:pt-4">
                  PARTNERSHIP
                </h3>
                {(activeInnings.partnerships ?? []).length === 0 ? (
                  <div className="px-3 py-3 text-xs text-[#586474] dark:text-[#A1A1AA] sm:px-4 sm:py-4">
                    No partnership data recorded.
                  </div>
                ) : (
                  <div className="px-3 pt-3 sm:px-4 sm:pt-4">
                    <div>
                      <div className="grid grid-cols-[minmax(0,1fr)_68px_minmax(0,1fr)] items-center gap-1 pb-2 text-[10px] text-[#A1A1AA] dark:text-[#A1A1AA] sm:grid-cols-[minmax(0,1fr)_96px_minmax(0,1fr)] sm:gap-3 sm:text-xs lg:grid-cols-[minmax(0,1fr)_136px_minmax(0,1fr)]">
                        <span>Batter 1</span>
                        <span aria-hidden="true" />
                        <span className="text-right">Batter 2</span>
                      </div>
                      {(activeInnings.partnerships ?? []).map((p) => {
                        const batter1Runs = Math.max(0, p.batter1_runs);
                        const batter2Runs = Math.max(0, p.batter2_runs);
                        const batterRuns = batter1Runs + batter2Runs;
                        const partnershipWidth =
                          maxPartnershipRuns > 0
                            ? (Math.max(0, p.runs) / maxPartnershipRuns) * 100
                            : 0;
                        const batter1Share =
                          batterRuns > 0 ? (batter1Runs / batterRuns) * 100 : 0;

                        return (
                          <div
                            key={p.id}
                            className="grid min-h-[64px] grid-cols-[minmax(0,1fr)_68px_minmax(0,1fr)] items-center gap-1 border-t border-[#E6E9ED] dark:border-white/[0.08] sm:min-h-[76px] sm:grid-cols-[minmax(0,1fr)_96px_minmax(0,1fr)] sm:gap-3 lg:grid-cols-[minmax(0,1fr)_136px_minmax(0,1fr)]"
                          >
                            <div className="min-w-0 py-2 sm:py-3">
                              <div className="truncate text-xs font-medium text-[#1D1D1F] dark:text-[#F5F5F7] sm:text-sm">
                                {p.batter1_player_id ? (
                                  <Link
                                    to={`/players/${p.batter1_player_id}`}
                                    className="hover:underline"
                                  >
                                    {renderPlayerName(p.batter1_player_id, p.batter1_name)}
                                  </Link>
                                ) : (
                                  renderPlayerName(p.batter1_player_id, p.batter1_name)
                                )}
                              </div>
                              <div className="mt-1 text-xs proportional-nums text-[#1D1D1F] dark:text-[#F5F5F7] sm:text-sm">
                                {batter1Runs}
                              </div>
                            </div>

                            <div className="flex min-w-0 flex-col items-center gap-1.5 sm:gap-2">
                              <div className="whitespace-nowrap text-[11px] proportional-nums sm:text-sm">
                                <span className="font-medium text-[#A85B00] dark:text-[#E5A94A]">
                                  {p.runs}
                                </span>{' '}
                                <span className="text-[#A1A1AA]">({p.balls})</span>
                              </div>
                              {partnershipWidth > 0 && batterRuns > 0 && (
                                <div
                                  role="img"
                                  aria-label={`${resolvePlayerName(p.batter1_player_id, p.batter1_name)}: ${batter1Runs} runs; ${resolvePlayerName(p.batter2_player_id, p.batter2_name)}: ${batter2Runs} runs`}
                                  className="flex h-1.5 max-w-full overflow-hidden rounded-full"
                                  style={{ width: `${partnershipWidth}%` }}
                                >
                                  {batter1Runs > 0 && (
                                    <span
                                      className="h-full bg-[#65B146]"
                                      style={{ width: `${batter1Share}%` }}
                                    />
                                  )}
                                  {batter2Runs > 0 && (
                                    <span
                                      className="h-full bg-[#B84444]"
                                      style={{ width: `${100 - batter1Share}%` }}
                                    />
                                  )}
                                </div>
                              )}
                            </div>

                            <div className="min-w-0 py-2 text-right sm:py-3">
                              <div className="truncate text-xs font-medium text-[#1D1D1F] dark:text-[#F5F5F7] sm:text-sm">
                                {p.batter2_player_id ? (
                                  <Link
                                    to={`/players/${p.batter2_player_id}`}
                                    className="hover:underline"
                                  >
                                    {renderPlayerName(p.batter2_player_id, p.batter2_name)}
                                  </Link>
                                ) : (
                                  renderPlayerName(p.batter2_player_id, p.batter2_name)
                                )}
                              </div>
                              <div className="mt-1 text-xs proportional-nums text-[#1D1D1F] dark:text-[#F5F5F7] sm:text-sm">
                                {batter2Runs}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>
            </>
          )}

          {deliveriesCount > 0 && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowDeliveries((v) => !v)}
                className="apple-btn-secondary w-full sm:w-auto rounded-lg px-4 py-2 text-xs"
              >
                {showDeliveries
                  ? 'Hide Ball-by-Ball'
                  : `View Ball-by-Ball (${deliveriesCount} balls)`}
              </button>
            </div>
          )}
        </div>
        </div>
      )}
    </div>
  );
}
