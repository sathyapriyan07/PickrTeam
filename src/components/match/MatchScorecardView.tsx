import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  Calendar,
  ChevronDown,
  ClipboardEdit,
  Coins,
  ExternalLink,
  Info,
  ListOrdered,
  MapPin,
  Trophy,
  Users,
} from 'lucide-react';
import { useMatchDeliveries, useMatchPlayerImages } from '../../hooks/useMatchQueries';
import { sanitizeUrl } from '../../lib/constants';
import { MatchSquadTab } from './MatchSquadTab';
import type { CricketMatch, MatchFullScorecard, MatchInnings, Team } from '../../types/database';

interface MatchScorecardViewProps {
  scorecard: MatchFullScorecard;
  showSourceMetadata?: boolean;
  publicLinkTo?: string;
  onEditScorecard?: () => void;
}

function ScorecardPlayerImage({
  name,
  imageUrl,
  size = 'sm',
}: {
  name: string;
  imageUrl?: string | null;
  size?: 'sm' | 'lg';
}) {
  const [failed, setFailed] = useState(false);
  const safeImageUrl = sanitizeUrl(imageUrl);
  const initials =
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase() || '?';

  return (
    <span
      aria-hidden="true"
      className={`inline-flex ${
        size === 'lg' ? 'w-16 h-16 rounded-full text-sm' : 'w-7 h-7 rounded-md text-[9px]'
      } shrink-0 items-center justify-center overflow-hidden bg-[#E8EDF3] dark:bg-[#2B3038] font-semibold text-[#586474] dark:text-[#CBD5E1]`}
    >
      {safeImageUrl && !failed ? (
        <img
          src={safeImageUrl}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        initials
      )}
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

function getTeamAccent(color?: string | null): string {
  return color && /^#[\da-f]{6}$/i.test(color) ? color : '#64748B';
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
  return base;
}

interface HeroTeamSide {
  id: string | null;
  name: string;
  shortCode: string;
  team: Pick<Team, 'id' | 'name' | 'short_code' | 'color_hex' | 'logo_url'> | null;
  innings: MatchInnings[];
  isWinner: boolean;
}

function TeamCrest({ side }: { side: HeroTeamSide }) {
  const logo = sanitizeUrl(side.team?.logo_url);
  if (logo) {
    return (
      <img
        src={logo}
        alt={side.name}
        referrerPolicy="no-referrer"
        className="w-6 h-6 sm:w-11 sm:h-11 md:w-12 md:h-12 object-contain shrink-0 select-none"
      />
    );
  }
  const bg = side.team?.color_hex || '#2563EB';
  return (
    <div
      className="w-6 h-6 sm:w-11 sm:h-11 md:w-12 md:h-12 rounded-md sm:rounded-xl flex items-center justify-center text-white text-[9px] sm:text-xs md:text-sm font-semibold tracking-tight shrink-0 shadow-sm border border-white/15 select-none"
      style={{ backgroundColor: bg }}
      aria-hidden="true"
    >
      {side.shortCode.slice(0, 4)}
    </div>
  );
}

function formatTeamScore(innings: MatchInnings[]): { score: string; overs: string } {
  if (innings.length === 0) return { score: '—', overs: '' };
  if (innings.length === 1) {
    const inn = innings[0];
    return {
      score: `${inn.total_runs}-${inn.total_wickets}${inn.declared ? 'd' : ''}`,
      overs: `(${inn.overs})`,
    };
  }
  return {
    score: innings
      .map((inn) => `${inn.total_runs}-${inn.total_wickets}${inn.declared ? 'd' : ''}`)
      .join(' & '),
    overs: '',
  };
}

export function MatchScorecardView({
  scorecard,
  showSourceMetadata = false,
  publicLinkTo,
  onEditScorecard,
}: MatchScorecardViewProps) {
  const { match, innings, deliveriesCount } = scorecard;
  const [activeTab, setActiveTab] = useState<'summary' | 'scorecard' | 'squad' | 'info'>('summary');
  const [activeInningsIdx, setActiveInningsIdx] = useState(0);
  const [showDeliveries, setShowDeliveries] = useState(false);
  const [expandedSummaryRows, setExpandedSummaryRows] = useState<Record<string, boolean>>({});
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
          ])
        )
      )
        .filter((id): id is string => Boolean(id))
        .sort(),
    [innings]
  );
  const { data: playerImages = {} } = useMatchPlayerImages(scorecardPlayerIds);

  const { data: deliveries = [], isLoading: delLoading } = useMatchDeliveries(
    match.id,
    showDeliveries && deliveriesCount > 0
  );

  const activeInnings = innings[activeInningsIdx] ?? innings[0] ?? null;

  const inningsDeliveries = activeInnings
    ? deliveries.filter((d) => d.innings_id === activeInnings.id)
    : [];

  // Build hero matchup sides (regulation innings only)
  const regulationInnings = innings.filter((inn) => !inn.super_over);
  const homeShort = toShortTeamCode(match.home_team_name, match.home_team?.short_code);
  const awayShort = toShortTeamCode(match.away_team_name, match.away_team?.short_code);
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
    team: match.home_team ?? null,
    innings: regulationInnings.filter((inn) =>
      teamNamesMatch(inn.batting_team_name, match.home_team_name)
    ),
    isWinner: homeIsWinner,
  };
  const awaySide: HeroTeamSide = {
    id: match.away_team_id ?? match.away_team?.id ?? null,
    name: match.away_team_name || 'Team 2',
    shortCode: awayShort,
    team: match.away_team ?? null,
    innings: regulationInnings.filter((inn) =>
      teamNamesMatch(inn.batting_team_name, match.away_team_name)
    ),
    isWinner: awayIsWinner,
  };

  // Place winner on the left just like the reference hero
  const [leftSide, rightSide] =
    awaySide.isWinner && !homeSide.isWinner ? [awaySide, homeSide] : [homeSide, awaySide];
  const leftScore = formatTeamScore(leftSide.innings);
  const rightScore = formatTeamScore(rightSide.innings);
  const hasWinner = leftSide.isWinner || rightSide.isWinner;
  const leftAccent = getTeamAccent(leftSide.team?.color_hex);
  const rightAccent = getTeamAccent(rightSide.team?.color_hex);

  const seriesLabel = buildSeriesLabel(match);
  const matchOrdinal = formatMatchOrdinal(match.match_number, match.format);
  const heroBreadcrumb = [
    `${rightSide.shortCode} vs ${leftSide.shortCode}`,
    matchOrdinal,
    seriesLabel,
  ]
    .filter(Boolean)
    .join(', ');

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
    ? `${potmBowling.entry.wickets}-${potmBowling.entry.runs_conceded} (${potmBowling.entry.overs})`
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
            value: [match.tournament?.name || match.series_name, match.season]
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
      value: match.format,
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
      label: 'Toss',
      value: match.toss_winner
        ? `${match.toss_winner}${match.toss_decision ? ` elected to ${match.toss_decision}` : ''}`
        : 'Not recorded',
      icon: <Coins className="w-3.5 h-3.5 text-[#6E6E73] dark:text-[#A1A1AA] shrink-0" />,
    },
    {
      label: 'Result',
      value: match.match_result || match.status,
    },
    ...(match.player_of_match_name
      ? [
          {
            label: 'Player of the Match',
            value: match.player_of_match_name,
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

  return (
    <div className="space-y-4">
      {/* Dark Navy Matchup Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-black/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#1A1C1B]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(ellipse at 10% 48%, ${leftAccent}20 0%, transparent 36%), radial-gradient(ellipse at 90% 48%, ${rightAccent}20 0%, transparent 36%)`,
          }}
        />
        <div className="relative px-4 sm:px-6 pt-3 sm:pt-4 pb-4 sm:pb-6 space-y-4 sm:space-y-6">
          {/* Top Breadcrumb + Admin Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
            <h1 className="text-[11px] sm:text-[13px] font-normal text-[#6E6E73] dark:text-[#A1A1AA] tracking-[0.01em] truncate">
              {heroBreadcrumb} Scorecard
            </h1>

            {(onEditScorecard || publicLinkTo) && (
              <div className="flex items-center gap-2 shrink-0">
                {onEditScorecard && (
                  <button
                    type="button"
                    onClick={onEditScorecard}
                    className="rounded-lg px-2.5 py-1 text-[11px] font-medium bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/10 dark:hover:bg-white/20 text-[#1D1D1F] dark:text-white border border-black/[0.08] dark:border-white/15 inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <ClipboardEdit className="w-3.5 h-3.5" />
                    <span>{innings.length === 0 ? 'Add Scorecard' : 'Edit Scorecard'}</span>
                  </button>
                )}
                {publicLinkTo && (
                  <Link
                    to={publicLinkTo}
                    className="rounded-lg px-2.5 py-1 text-[11px] font-medium bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/10 dark:hover:bg-white/20 text-[#1D1D1F] dark:text-white border border-black/[0.08] dark:border-white/15 inline-flex items-center gap-1 transition-colors"
                  >
                    <span>Open Page</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                )}
              </div>
            )}
          </div>

          {/* 3-Column Matchup Strip (same horizontal layout on mobile & desktop) */}
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1fr)] items-center gap-2 sm:gap-5 md:gap-6">
            {/* Left Team */}
            <div className="flex items-center justify-start gap-2 sm:gap-3.5 min-w-0">
              <div className="hidden sm:block shrink-0">
                <TeamCrest side={leftSide} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1 sm:gap-1.5 text-[12px] sm:text-[16px] font-medium text-[#6E6E73] dark:text-[#A1A1AA] leading-tight">
                  <div className="sm:hidden shrink-0">
                    <TeamCrest side={leftSide} />
                  </div>
                  <span className="truncate">{leftSide.shortCode}</span>
                  {leftSide.isWinner && (
                    <Trophy
                      className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#15803D] dark:text-[#4CC38A] shrink-0"
                      aria-label="Winner"
                    />
                  )}
                </div>
                <div className="flex flex-col sm:flex-row sm:items-baseline sm:gap-1.5  leading-tight mt-1 sm:mt-0.5">
                  <span className="text-[18px] sm:text-[28px] md:text-[32px] font-semibold text-[#1D1D1F] dark:text-white tracking-tight whitespace-nowrap">
                    {leftScore.score}
                  </span>
                  {leftScore.overs && (
                    <span className="text-[10px] sm:text-[15px] md:text-[16px] font-normal text-[#6E6E73] dark:text-[#A1A1AA] whitespace-nowrap">
                      {leftScore.overs}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Center Result */}
            <div className="text-center px-0.5 sm:px-2 min-w-0">
              <div className="text-[12px] sm:text-[22px] md:text-[26px] font-semibold text-[#1D1D1F] dark:text-white leading-snug tracking-tight">
                {match.match_result || match.status}
                {hasWinner && match.match_result && (
                  <Trophy
                    className="inline-block w-3.5 h-3.5 sm:w-5 sm:h-5 md:w-6 md:h-6 text-[#15803D] dark:text-[#4CC38A] ml-1 sm:ml-2 -mt-0.5 sm:-mt-1 align-middle"
                    aria-hidden="true"
                  />
                )}
              </div>
              {!match.match_result && match.match_date && (
                <div className="text-[10px] sm:text-xs text-[#6E6E73] dark:text-[#A1A1AA] mt-0.5 sm:mt-1 ">
                  {formatHeroDate(match.match_date)}
                </div>
              )}
            </div>

            {/* Right Team */}
            <div className="flex items-center justify-end gap-2 sm:gap-3.5 min-w-0">
              <div className="min-w-0 text-right">
                <div className="flex items-center justify-end gap-1 sm:gap-1.5 text-[12px] sm:text-[16px] font-medium text-[#6E6E73] dark:text-[#A1A1AA] leading-tight">
                  {rightSide.isWinner && (
                    <Trophy
                      className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#1D1D1F] dark:text-white/90 shrink-0"
                      aria-label="Winner"
                    />
                  )}
                  <span className="truncate">{rightSide.shortCode}</span>
                  <div className="sm:hidden shrink-0">
                    <TeamCrest side={rightSide} />
                  </div>
                </div>
                <div className="flex flex-col-reverse sm:flex-row sm:items-baseline justify-end sm:gap-1.5  leading-tight mt-1 sm:mt-0.5">
                  {rightScore.overs && (
                    <span className="text-[10px] sm:text-[15px] md:text-[16px] font-normal text-[#6E6E73] dark:text-[#A1A1AA] whitespace-nowrap">
                      {rightScore.overs}
                    </span>
                  )}
                  <span className="text-[18px] sm:text-[28px] md:text-[32px] font-semibold text-[#1D1D1F] dark:text-white tracking-tight whitespace-nowrap">
                    {rightScore.score}
                  </span>
                </div>
              </div>
              <div className="hidden sm:block shrink-0">
                <TeamCrest side={rightSide} />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Tab Controller: Summary | Scorecard | Playing XI | Match Info */}
      <div className="w-full">
        <div
          role="tablist"
          aria-label="Match view tabs"
          className="w-full grid grid-cols-4 items-center gap-1 sm:gap-3 border-b border-black/[0.08] dark:border-white/[0.08]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'summary'}
            onClick={() => setActiveTab('summary')}
            className={`relative w-full justify-center px-1 sm:px-4 py-3 border-b-2 text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 sm:gap-1.5 transition-colors cursor-pointer whitespace-nowrap min-w-0 ${
              activeTab === 'summary'
                ? 'text-[#005DBA] dark:text-[#8ABEFF] border-[#007AFF]'
                : 'text-[#6E6E73] dark:text-[#A1A1AA] border-transparent hover:text-[#1D1D1F] dark:hover:text-white'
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
            className={`relative w-full justify-center px-2 sm:px-4 py-3 border-b-2 text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 sm:gap-1.5 transition-colors cursor-pointer whitespace-nowrap min-w-0 ${
              activeTab === 'scorecard'
                ? 'text-[#005DBA] dark:text-[#8ABEFF] border-[#007AFF]'
                : 'text-[#6E6E73] dark:text-[#A1A1AA] border-transparent hover:text-[#1D1D1F] dark:hover:text-white'
            }`}
          >
            <ListOrdered className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Scorecard</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'squad'}
            onClick={() => setActiveTab('squad')}
            className={`relative w-full justify-center px-2 sm:px-4 py-3 border-b-2 text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 sm:gap-1.5 transition-colors cursor-pointer whitespace-nowrap min-w-0 ${
              activeTab === 'squad'
                ? 'text-[#005DBA] dark:text-[#8ABEFF] border-[#007AFF]'
                : 'text-[#6E6E73] dark:text-[#A1A1AA] border-transparent hover:text-[#1D1D1F] dark:hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Playing XI</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'info'}
            onClick={() => setActiveTab('info')}
            className={`relative w-full justify-center px-2 sm:px-4 py-3 border-b-2 text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 sm:gap-1.5 transition-colors cursor-pointer whitespace-nowrap min-w-0 ${
              activeTab === 'info'
                ? 'text-[#005DBA] dark:text-[#8ABEFF] border-[#007AFF]'
                : 'text-[#6E6E73] dark:text-[#A1A1AA] border-transparent hover:text-[#1D1D1F] dark:hover:text-white'
            }`}
          >
            <Info className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Match Info</span>
          </button>
        </div>
      </div>

      {/* Summary Tab */}
      {activeTab === 'summary' ? (
        <div className="space-y-6">
          {match.player_of_match_name && (
            <section className="apple-card bg-white dark:bg-[#1C1C21] p-4 sm:p-5">
              <div className="flex items-center gap-4">
                <ScorecardPlayerImage
                  name={match.player_of_match_name}
                  imageUrl={
                    match.player_of_match_player_id
                      ? playerImages[match.player_of_match_player_id]
                      : null
                  }
                  size="lg"
                />
                <div className="min-w-0 flex-1">
                  {match.player_of_match_player_id ? (
                    <Link
                      to={`/players/${match.player_of_match_player_id}`}
                      className="block truncate text-base sm:text-lg font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] hover:underline"
                    >
                      {match.player_of_match_name}
                    </Link>
                  ) : (
                    <div className="truncate text-base sm:text-lg font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {match.player_of_match_name}
                    </div>
                  )}
                  <div className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
                    Player of the Match
                  </div>
                </div>
                {potmFigure && (
                  <div className="shrink-0 text-right text-base sm:text-lg font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                    {potmFigure}
                  </div>
                )}
              </div>
            </section>
          )}

          <section>
            <div className="flex items-center justify-between gap-3 px-1 py-3">
              <h2 className="font-display text-lg font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                Top Performers
              </h2>
            </div>
            {regulationInnings.length === 0 ? (
              <div className="py-6 text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
                No innings performance data recorded for this match.
              </div>
            ) : (
              <div>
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
                        name: entry.player_name,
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
                        name: entry.player_name,
                        figure: `${entry.wickets}-${entry.runs_conceded} (${entry.overs})`,
                        metric: `ER: ${Number(entry.economy).toFixed(2)}`,
                        details: [
                          `${entry.overs} overs · ${entry.maidens} maidens`,
                          `${entry.wickets} wickets · ${entry.runs_conceded} runs`,
                          `Economy: ${Number(entry.economy).toFixed(2)}`,
                        ],
                      }));
                    const performers = [...battingPerformers, ...bowlingPerformers];
                    const battingTeam = toShortTeamCode(inn.batting_team_name);

                    return (
                      <div key={inn.id}>
                        <div className="flex items-center justify-between gap-3 px-1 py-3 border-b border-black/[0.08] dark:border-white/[0.1] text-sm font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
                          <span>
                            {battingTeam} - {formatInningsOrdinal(inn.innings_number)} Inns
                          </span>
                          {inn.innings_number === regulationInnings[0]?.innings_number &&
                            match.toss_winner &&
                            match.toss_decision && (
                              <span className="text-right">
                                {toShortTeamCode(match.toss_winner)} opt to{' '}
                                {match.toss_decision.toLowerCase()}
                              </span>
                            )}
                        </div>
                        {performers.length === 0 ? (
                          <div className="py-3 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                            No batting or bowling figures recorded.
                          </div>
                        ) : (
                          <div className="divide-y divide-black/[0.08] dark:divide-white/[0.08]">
                            {performers.map((performer) => {
                              const expanded = Boolean(expandedSummaryRows[performer.key]);
                              return (
                                <div key={performer.key} className="py-3">
                                  <div className="flex items-center gap-3">
                                    <ScorecardPlayerImage
                                      name={performer.name}
                                      imageUrl={
                                        performer.playerId
                                          ? playerImages[performer.playerId]
                                          : null
                                      }
                                    />
                                    <div className="min-w-0 flex-1">
                                      {performer.playerId ? (
                                        <Link
                                          to={`/players/${performer.playerId}`}
                                          className="block truncate text-sm sm:text-base font-medium text-[#1D1D1F] dark:text-[#F5F5F7] hover:underline"
                                        >
                                          {performer.name}
                                        </Link>
                                      ) : (
                                        <div className="truncate text-sm sm:text-base font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                                          {performer.name}
                                        </div>
                                      )}
                                      <div className="text-xs sm:text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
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
                                      className="shrink-0 inline-flex items-center gap-1 text-sm sm:text-base font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]"
                                    >
                                      <span>{performer.figure}</span>
                                      {expanded ? (
                                        <ChevronDown className="w-4 h-4 rotate-180" />
                                      ) : (
                                        <ChevronDown className="w-4 h-4" />
                                      )}
                                    </button>
                                  </div>
                                  {expanded && (
                                    <div className="ml-10 mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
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
      ) : activeTab === 'squad' ? (
        <MatchSquadTab
          match={match}
          innings={innings}
          leftTeam={leftSide}
          rightTeam={rightSide}
        />
      ) : activeTab === 'info' ? (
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
        <div className="space-y-4">
          {/* Innings Sub-navigation */}
          <div className="w-full">
            <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto w-full">
              {innings.map((inn, idx) => {
                const batLower = (inn.batting_team_name || '').trim().toLowerCase();
                const explicitCode =
                  batLower && batLower === (match.home_team_name || '').trim().toLowerCase()
                    ? match.home_team?.short_code
                    : batLower && batLower === (match.away_team_name || '').trim().toLowerCase()
                    ? match.away_team?.short_code
                    : null;
                const code = toShortTeamCode(inn.batting_team_name, explicitCode);
                const scoreLabel = `${inn.total_runs}/${inn.total_wickets}`;

                return (
                  <button
                    key={inn.id}
                    type="button"
                    onClick={() => setActiveInningsIdx(idx)}
                    className={`flex-1 min-w-fit px-3 py-1.5 rounded-lg text-xs font-semibold text-center whitespace-nowrap  transition-colors cursor-pointer ${
                      idx === activeInningsIdx
                        ? 'bg-[#007AFF] text-white'
                        : 'bg-white dark:bg-[#1C1C21] border border-black/[0.08] dark:border-white/[0.12] text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
                    }`}
                  >
                    {inn.super_over ? `SO ${code} ${scoreLabel}` : `${code} ${scoreLabel}`}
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
                          <span className="text-[#1D1D1F] dark:text-[#F5F5F7] font-medium">{d.bowler_name}</span> to{' '}
                          <span className="text-[#1D1D1F] dark:text-[#F5F5F7] font-medium">{d.batter_name}</span>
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
              <section className="space-y-0">
                <div className="py-2 border-b border-black/[0.08] dark:border-white/[0.1] flex items-center justify-end">
                  <div className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] ">
                    {activeInnings.total_runs}/{activeInnings.total_wickets} ({activeInnings.overs} overs · RR {Number(activeInnings.run_rate).toFixed(2)})
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-black/[0.06] dark:border-white/[0.08] text-[#6E6E73]">
                        <th className="py-2.5 pr-4 pl-0 font-semibold">Batter</th>
                        <th className="py-2.5 px-3 font-semibold text-right">R</th>
                        <th className="py-2.5 px-3 font-semibold text-right">B</th>
                        <th className="py-2.5 px-3 font-semibold text-right">4s</th>
                        <th className="py-2.5 px-3 font-semibold text-right">6s</th>
                        <th className="py-2.5 pl-4 pr-0 font-semibold text-right">SR</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                      {(activeInnings.batting ?? [])
                        .filter((b) => !b.did_not_bat)
                        .map((b) => (
                          <tr key={b.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03]">
                            <td className="py-2.5 pr-4 pl-0 font-medium text-[#1D1D1F] dark:text-[#F5F5F7] min-w-[180px]">
                              <div className="flex items-start gap-2">
                                <ScorecardPlayerImage
                                  name={b.player_name}
                                  imageUrl={b.player_id ? playerImages[b.player_id] : null}
                                />
                                <div className="min-w-0">
                                  <div className="whitespace-nowrap">
                                    {b.player_id ? (
                                      <Link
                                        to={`/players/${b.player_id}`}
                                        className="text-[#1D1D1F] hover:underline font-semibold"
                                      >
                                        {b.player_name}
                                      </Link>
                                    ) : (
                                      <span>{b.player_name}</span>
                                    )}
                                    {b.is_not_out && (
                                      <span className="ml-1 text-[#1D1D1F] font-semibold">*</span>
                                    )}
                                  </div>
                                  {b.dismissal_text && (
                                    <div className="text-[10px] font-normal text-[#6E6E73] dark:text-[#A1A1AA] mt-0.5 leading-snug">
                                      {b.dismissal_text}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right align-top font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] ">
                              {b.runs}
                            </td>
                            <td className="py-2.5 px-3 text-right align-top text-[#6E6E73] ">
                              {b.balls}
                            </td>
                            <td className="py-2.5 px-3 text-right align-top text-[#6E6E73] ">
                              {b.fours}
                            </td>
                            <td className="py-2.5 px-3 text-right align-top text-[#6E6E73] ">
                              {b.sixes}
                            </td>
                            <td className="py-2.5 pl-4 pr-0 text-right align-top text-[#1D1D1F] dark:text-[#F5F5F7] ">
                              {Number(b.strike_rate).toFixed(2)}
                            </td>
                          </tr>
                        ))}

                      {/* Extras Row */}
                      {activeInnings.extras && (
                        <tr className="text-xs">
                          <td className="py-2.5 pr-4 pl-0">
                            <div className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">Extras</div>
                            <div className="text-[11px] font-normal text-[#6E6E73] dark:text-[#A1A1AA]  mt-0.5">
                              b {activeInnings.extras.byes}, lb {activeInnings.extras.leg_byes}, wd{' '}
                              {activeInnings.extras.wides}, nb {activeInnings.extras.no_balls}, pen{' '}
                              {activeInnings.extras.penalty}
                            </div>
                          </td>
                          <td className="py-2.5 px-3" colSpan={4} />
                          <td className="py-2.5 pl-4 pr-0 text-right align-top font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] ">
                            {activeInnings.extras.total_extras}
                          </td>
                        </tr>
                      )}

                      {/* Innings Total Row */}
                      <tr className="border-t border-black/[0.08] dark:border-white/[0.1] font-semibold text-xs text-[#1D1D1F] dark:text-[#F5F5F7]">
                        <td className="py-2.5 pr-4 pl-0">
                          <div>Total</div>
                          <div className="text-[11px] font-normal text-[#6E6E73] dark:text-[#A1A1AA]  mt-0.5">
                            {activeInnings.overs} overs · Run Rate{' '}
                            {Number(activeInnings.run_rate).toFixed(2)}
                            {activeInnings.target_runs
                              ? ` · Target ${activeInnings.target_runs}`
                              : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-3" colSpan={4} />
                        <td className="py-2.5 pl-4 pr-0 text-right align-top text-sm ">
                          {activeInnings.total_runs}/{activeInnings.total_wickets}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Did Not Bat */}
                {(activeInnings.batting ?? []).some((b) => b.did_not_bat) && (
                  <div className="py-2.5 border-t border-black/[0.06] dark:border-white/[0.08] text-xs text-[#6E6E73]">
                    <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] mr-1.5">Did not bat:</span>
                    {(activeInnings.batting ?? [])
                      .filter((b) => b.did_not_bat)
                      .map((b) => b.player_name)
                      .join(', ')}
                  </div>
                )}
              </section>

              {/* Bowling Table */}
              <section className="space-y-0 pt-2">
                <div className="py-3 border-b border-black/[0.08] dark:border-white/[0.1]">
                  <h3 className="font-display text-base font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                    {activeInnings.bowling_team_name} Bowling
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-black/[0.06] dark:border-white/[0.08] text-[#6E6E73]">
                        <th className="py-2.5 pr-4 pl-0 font-semibold">Bowler</th>
                        <th className="py-2.5 px-3 font-semibold text-right">O</th>
                        <th className="py-2.5 px-3 font-semibold text-right">M</th>
                        <th className="py-2.5 px-3 font-semibold text-right">R</th>
                        <th className="py-2.5 px-3 font-semibold text-right">W</th>
                        <th className="py-2.5 px-3 font-semibold text-right">ECON</th>
                        <th className="py-2.5 px-3 font-semibold text-right">WD</th>
                        <th className="py-2.5 pl-4 pr-0 font-semibold text-right">NB</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                      {(activeInnings.bowling ?? []).map((bw) => (
                        <tr key={bw.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03]">
                          <td className="py-2.5 pr-4 pl-0 font-medium text-[#1D1D1F] dark:text-[#F5F5F7] whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <ScorecardPlayerImage
                                name={bw.player_name}
                                imageUrl={bw.player_id ? playerImages[bw.player_id] : null}
                              />
                              {bw.player_id ? (
                                <Link
                                  to={`/players/${bw.player_id}`}
                                  className="text-[#1D1D1F] hover:underline font-semibold"
                                >
                                  {bw.player_name}
                                </Link>
                              ) : (
                                <span>{bw.player_name}</span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right text-[#1D1D1F] dark:text-[#F5F5F7] ">
                            {bw.overs}
                          </td>
                          <td className="py-2.5 px-3 text-right text-[#6E6E73] ">
                            {bw.maidens}
                          </td>
                          <td className="py-2.5 px-3 text-right text-[#1D1D1F] dark:text-[#F5F5F7] ">
                            {bw.runs_conceded}
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] ">
                            {bw.wickets}
                          </td>
                          <td className="py-2.5 px-3 text-right text-[#6E6E73] ">
                            {Number(bw.economy).toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-[#6E6E73] ">
                            {bw.wides}
                          </td>
                          <td className="py-2.5 pl-4 pr-0 text-right text-[#6E6E73] ">
                            {bw.no_balls}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Fall of Wickets & Partnerships */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Fall of Wickets */}
                <div className="space-y-2.5">
                  <h3 className="font-display text-sm font-semibold text-[#1D1D1F] border-b border-black/[0.06] pb-2">
                    Fall of Wickets
                  </h3>
                  {(activeInnings.fall_of_wickets ?? []).length === 0 ? (
                    <div className="text-xs text-[#6E6E73]">
                      No fall-of-wickets timeline recorded.
                    </div>
                  ) : (
                    <div className="divide-y divide-black/[0.06] text-xs">
                      {(activeInnings.fall_of_wickets ?? []).map((f) => (
                        <div
                          key={f.id}
                          className="flex items-center gap-2 py-2"
                        >
                          <span className="font-semibold text-[#1D1D1F]">
                            {f.score}-{f.wicket_number}
                          </span>{' '}
                          <span className="text-[#6E6E73]">
                            ({f.out_player_name}, {f.overs} ov)
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Partnerships */}
                <div className="space-y-2.5">
                  <h3 className="font-display text-sm font-semibold text-[#1D1D1F] border-b border-black/[0.06] pb-2">
                    Partnerships
                  </h3>
                  {(activeInnings.partnerships ?? []).length === 0 ? (
                    <div className="text-xs text-[#6E6E73]">
                      No partnership data recorded.
                    </div>
                  ) : (
                    <div className="divide-y divide-black/[0.06] text-xs">
                      {(activeInnings.partnerships ?? []).map((p) => {
                        const total = Math.max(1, p.runs);
                        const leftPct = Math.min(100, Math.round((p.batter1_runs / total) * 100));
                        return (
                          <div
                            key={p.id}
                            className="py-2.5 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[#6E6E73]">
                                <span className="font-semibold text-[#1D1D1F]">
                                  Wkt {p.wicket_number}:
                                </span>
                                <ScorecardPlayerImage
                                  name={p.batter1_name}
                                  imageUrl={p.batter1_player_id ? playerImages[p.batter1_player_id] : null}
                                />
                                <span>
                                  {p.batter1_name} ({p.batter1_runs})
                                </span>
                                <span aria-hidden="true">&amp;</span>
                                <ScorecardPlayerImage
                                  name={p.batter2_name}
                                  imageUrl={p.batter2_player_id ? playerImages[p.batter2_player_id] : null}
                                />
                                <span>
                                  {p.batter2_name} ({p.batter2_runs})
                                </span>
                              </div>
                              <span className="font-semibold text-[#1D1D1F]  shrink-0">
                                {p.runs} ({p.balls})
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-black/[0.08] overflow-hidden flex">
                              <div
                                className="h-full bg-[#007AFF]"
                                style={{ width: `${leftPct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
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
      )}
    </div>
  );
}
