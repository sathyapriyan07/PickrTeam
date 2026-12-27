import { BarChart3 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { sanitizeUrl } from '../lib/constants';
import type { CricketMatch, MatchInnings } from '../types/database';

export interface MatchCardTeamMeta {
  logoUrl?: string | null;
  shortCode?: string | null;
  colorHex?: string | null;
}

function normalizeTeamName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function teamCode(name: string, shortCode?: string | null): string {
  if (shortCode?.trim()) return shortCode.trim().toUpperCase();
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 4)
    .toUpperCase();
}

function findTeamInnings(
  match: CricketMatch,
  teamName: string,
  relatedTeamName?: string
): MatchInnings | undefined {
  const teamNames = new Set(
    [teamName, relatedTeamName]
      .filter((name): name is string => Boolean(name))
      .map((name) => normalizeTeamName(name))
  );
  return [...(match.innings ?? [])]
    .filter((innings) => !innings.super_over)
    .sort((a, b) => a.innings_number - b.innings_number)
    .find((innings) => teamNames.has(normalizeTeamName(innings.batting_team_name)));
}

function formatMatchDate(matchDate: string): string {
  if (!matchDate) return 'Date unavailable';
  const date = new Date(`${matchDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return matchDate;
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function TeamPanel({
  name,
  innings,
  meta,
  fallbackColor,
}: {
  name: string;
  innings?: MatchInnings;
  meta: MatchCardTeamMeta;
  fallbackColor: string;
}) {
  const logoUrl = sanitizeUrl(meta.logoUrl);
  const code = teamCode(name, meta.shortCode);

  return (
    <div
      className="relative flex min-w-0 flex-1 flex-col items-center justify-center text-white"
      style={{
        backgroundColor: meta.colorHex || fallbackColor,
        backgroundImage:
          'linear-gradient(rgba(3,18,42,.28), rgba(3,18,42,.28)), repeating-conic-gradient(from 220deg at 50% 100%, rgba(255,255,255,.12) 0deg 8deg, transparent 8deg 24deg)',
      }}
    >
      {logoUrl ? (
        <img
          src={logoUrl}
          alt=""
          aria-hidden="true"
          loading="lazy"
          referrerPolicy="no-referrer"
          className="h-8 w-8 object-contain sm:h-9 sm:w-9"
        />
      ) : (
        <span className="grid h-8 w-8 place-items-center rounded-full border border-white/30 text-[10px] font-bold">
          {code.slice(0, 2)}
        </span>
      )}
      <span className="mt-1 text-[10px] font-bold">{code}</span>
      <span className="mt-0.5 text-sm font-bold leading-4 tabular-nums sm:text-base">
        {innings ? `${innings.total_runs}/${innings.total_wickets}` : '—'}
      </span>
      <span className="text-[10px] leading-3 text-white/75">
        {innings?.overs ? `${innings.overs}` : ''}
      </span>
    </div>
  );
}

export function MatchResultCard({
  match,
  homeTeamMeta,
  awayTeamMeta,
}: {
  match: CricketMatch;
  homeTeamMeta?: MatchCardTeamMeta;
  awayTeamMeta?: MatchCardTeamMeta;
}) {
  const homeName = match.home_team_name || match.home_team?.name || 'Home';
  const awayName = match.away_team_name || match.away_team?.name || 'Away';
  const homeMeta = {
    logoUrl: homeTeamMeta?.logoUrl ?? match.home_team?.logo_url,
    shortCode: homeTeamMeta?.shortCode ?? match.home_team?.short_code,
    colorHex: homeTeamMeta?.colorHex ?? match.home_team?.color_hex,
  };
  const awayMeta = {
    logoUrl: awayTeamMeta?.logoUrl ?? match.away_team?.logo_url,
    shortCode: awayTeamMeta?.shortCode ?? match.away_team?.short_code,
    colorHex: awayTeamMeta?.colorHex ?? match.away_team?.color_hex,
  };
  const homeInnings = findTeamInnings(match, homeName, match.home_team?.name);
  const awayInnings = findTeamInnings(match, awayName, match.away_team?.name);
  const result = match.match_result?.trim() ||
    (match.winning_team ? `${match.winning_team} won` : match.status);
  const matchHref = `/matches/${match.id}`;

  return (
    <article className="apple-card overflow-hidden rounded-xl border border-[#E1E5EB] bg-white dark:border-white/[0.1] dark:bg-[#1C1C21]">
      <Link to={matchHref} className="block">
        <div className="px-3 py-1.5 text-[10px] font-semibold leading-4 text-[#1D1D1F] dark:text-[#F5F5F7] sm:px-3.5">
          {result}
        </div>
        <div className="relative flex h-[104px] overflow-hidden">
          <div
            className="z-10 -mr-[8%] flex min-w-0 flex-1"
            style={{ clipPath: 'polygon(0 0, 100% 0, 82% 100%, 0 100%)' }}
          >
            <TeamPanel
              name={homeName}
              innings={homeInnings}
              meta={homeMeta}
              fallbackColor="#C8102E"
            />
          </div>
          <div
            className="-ml-[8%] flex min-w-0 flex-1"
            style={{ clipPath: 'polygon(18% 0, 100% 0, 100% 100%, 0 100%)' }}
          >
            <TeamPanel
              name={awayName}
              innings={awayInnings}
              meta={awayMeta}
              fallbackColor="#082142"
            />
          </div>
          <span className="absolute left-1/2 top-1/2 z-20 grid h-6 w-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[#06172D] text-[9px] font-bold text-white shadow">
            VS
          </span>
        </div>
        <div className="px-3 pb-1.5 pt-2 text-[10px] leading-4 text-[#1D1D1F] dark:text-[#F5F5F7] sm:px-3.5">
          <div className="font-semibold">
            {match.status === 'Completed' ? 'Final' : match.status} · {formatMatchDate(match.match_date)}
          </div>
          {match.venue && (
            <div className="truncate text-[#6E6E73] dark:text-[#A1A1AA]">{match.venue}</div>
          )}
        </div>
      </Link>
      <div className="px-3 pb-2 sm:px-3.5">
        <Link
          to={matchHref}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#E8ECF4] px-2 py-1 text-[10px] font-semibold text-[#17315E] transition-colors hover:bg-[#DDE4F0] dark:bg-[#252B33] dark:text-[#D1D5D8] dark:hover:bg-[#303946]"
        >
          <BarChart3 className="h-3 w-3" />
          Results
        </Link>
      </div>
    </article>
  );
}
