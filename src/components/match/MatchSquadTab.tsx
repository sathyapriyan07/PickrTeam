import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, Plane } from 'lucide-react';
import {
  useMatchPlayingXIPlayers,
  useMatchPreviousLineups,
  useMatchSquadPlayers,
  type PreviousTeamLineup,
  type SquadPlayerInfo,
} from '../../hooks/useMatchQueries';
import { DEFAULT_PLAYER_CARD_IMAGE, sanitizeUrl } from '../../lib/constants';
import type { CricketMatch, MatchInnings, Team } from '../../types/database';

interface SquadTeamMeta {
  id: string | null;
  name: string;
  shortCode: string;
  team: Pick<Team, 'id' | 'name' | 'short_code' | 'color_hex' | 'logo_url'> | null;
}

interface MatchSquadTabProps {
  match: CricketMatch;
  innings: MatchInnings[];
  leftTeam: SquadTeamMeta;
  rightTeam: SquadTeamMeta;
}

interface SquadRowPlayer {
  key: string;
  playerId: string | null;
  name: string;
  roleLabel: string;
  isOverseas: boolean;
  imageUrl: string | null;
  isWicketKeeper: boolean;
  change?: 'in' | 'out' | null;
}

function normalizeName(val?: string | null): string {
  return (val ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function teamNamesMatch(a?: string | null, b?: string | null): boolean {
  const na = normalizeName(a);
  const nb = normalizeName(b);
  return Boolean(na && nb && na === nb);
}

function getRoleLabel(role?: SquadPlayerInfo['role'] | null): string {
  switch (role) {
    case 'WK':
      return 'WK-Batter';
    case 'BAT':
      return 'Batter';
    case 'BOWL':
      return 'Bowler';
    case 'AR':
      return 'Allrounder';
    default:
      return 'Player';
  }
}

function SmallTeamLogo({ meta }: { meta: SquadTeamMeta }) {
  const logo = sanitizeUrl(meta.team?.logo_url);
  if (logo) {
    return (
      <img
        src={logo}
        alt={meta.name}
        referrerPolicy="no-referrer"
        className="w-6 h-6 sm:w-7 sm:h-7 object-contain shrink-0 select-none"
      />
    );
  }
  return (
    <div
      className="w-6 h-6 sm:w-7 sm:h-7 rounded-md flex items-center justify-center text-white text-[9px] sm:text-[10px] font-semibold shrink-0 border border-white/15 select-none"
      style={{ backgroundColor: meta.team?.color_hex || '#2563EB' }}
      aria-hidden="true"
    >
      {meta.shortCode.slice(0, 3)}
    </div>
  );
}

function SquadCardImage({ player }: { player: SquadRowPlayer }) {
  const src = sanitizeUrl(player.imageUrl) || DEFAULT_PLAYER_CARD_IMAGE;
  return (
    <div className="w-9 h-10 sm:w-10 sm:h-11 shrink-0 self-end flex items-end justify-center overflow-hidden">
      <img
        src={src}
        alt={player.name}
        loading="eager"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={(e) => {
          if (!e.currentTarget.src.endsWith(DEFAULT_PLAYER_CARD_IMAGE)) {
            e.currentTarget.src = DEFAULT_PLAYER_CARD_IMAGE;
          }
        }}
        className="w-full h-full object-contain object-bottom block select-none"
      />
    </div>
  );
}

function formatDisplayName(player: SquadRowPlayer): string {
  const base = player.name.trim();
  if (player.isWicketKeeper && !/\(wk\)/i.test(base)) {
    return `${base} (wk)`;
  }
  return base;
}

function ChangeArrow({ change }: { change?: 'in' | 'out' | null }) {
  if (change === 'in') {
    return (
      <ArrowUp
        className="w-3 h-3 text-[#1D1D1F] dark:text-[#F5F5F7] shrink-0"
        strokeWidth={2.5}
        aria-label="Included from previous match"
      />
    );
  }
  if (change === 'out') {
    return (
      <ArrowDown
        className="w-3 h-3 text-[#6E6E73] dark:text-[#AEAEB2] shrink-0"
        strokeWidth={2.5}
        aria-label="Dropped from previous match"
      />
    );
  }
  return null;
}

function SquadCell({ player, align }: { player: SquadRowPlayer | null; align: 'left' | 'right' }) {
  if (!player) {
    return <div className="px-2 sm:px-3.5 min-h-[42px]" aria-hidden="true" />;
  }

  const displayName = formatDisplayName(player);
  const nameText = player.playerId ? (
    <Link
      to={`/players/${player.playerId}`}
      className="text-[11px] sm:text-[12.5px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7] hover:underline truncate leading-tight transition-colors"
    >
      {displayName}
    </Link>
  ) : (
    <span className="text-[11px] sm:text-[12.5px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7] truncate leading-tight">
      {displayName}
    </span>
  );

  const changeTooltip =
    player.change === 'in'
      ? 'Included from previous match'
      : player.change === 'out'
      ? 'Dropped from previous match'
      : undefined;

  if (align === 'left') {
    return (
      <div
        className="px-2 sm:px-3.5 pt-0.5 pb-0 flex items-center gap-1.5 sm:gap-2.5 min-w-0 min-h-[42px] hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors"
        title={changeTooltip}
      >
        <SquadCardImage player={player} />
        <div className="min-w-0 flex-1 py-1.5">
          <div className="flex items-center gap-1 min-w-0">
            {nameText}
            <ChangeArrow change={player.change} />
          </div>
          <div className="text-[9.5px] sm:text-[10.5px] font-normal text-[#6E6E73] dark:text-[#AEAEB2] truncate leading-tight mt-0.5">
            {player.roleLabel}
          </div>
        </div>
        {player.isOverseas && (
          <Plane
            className="w-3 h-3 text-[#8E8E93] dark:text-[#98989D] rotate-45 shrink-0"
            aria-label="Overseas player"
          />
        )}
      </div>
    );
  }

  return (
    <div
      className="px-2 sm:px-3.5 pt-0.5 pb-0 flex items-center justify-end gap-1.5 sm:gap-2.5 min-w-0 min-h-[42px] hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors"
      title={changeTooltip}
    >
      {player.isOverseas && (
        <Plane
          className="w-3 h-3 text-[#8E8E93] dark:text-[#98989D] -rotate-45 shrink-0"
          aria-label="Overseas player"
        />
      )}
      <div className="min-w-0 flex-1 text-right py-1.5">
        <div className="flex items-center justify-end gap-1 min-w-0">
          <ChangeArrow change={player.change} />
          {nameText}
        </div>
        <div className="text-[9.5px] sm:text-[10.5px] font-normal text-[#6E6E73] dark:text-[#AEAEB2] truncate leading-tight mt-0.5">
          {player.roleLabel}
        </div>
      </div>
      <SquadCardImage player={player} />
    </div>
  );
}

export function MatchSquadTab({ match, innings, leftTeam, rightTeam }: MatchSquadTabProps) {
  // Derive ordered Playing XI raw entries per team from regulation innings (batting order incl. DNB, then bowlers)
  const rawLineups = useMemo(() => {
    const regulation = innings.filter((inn) => !inn.super_over);
    const buildTeamList = (teamName: string) => {
      const seenKey = new Set<string>();
      const list: Array<{ playerId: string | null; name: string }> = [];

      const add = (playerId: string | null, name: string) => {
        const cleanName = (name || '').trim();
        if (!cleanName && !playerId) return;
        const key = playerId ? `id:${playerId}` : `name:${normalizeName(cleanName)}`;
        if (seenKey.has(key)) return;
        seenKey.add(key);
        // Also guard against duplicate name matching an existing entry with ID
        const norm = normalizeName(cleanName);
        if (playerId && norm && list.some((x) => normalizeName(x.name) === norm)) return;
        if (!playerId && norm && list.some((x) => normalizeName(x.name) === norm)) return;
        list.push({ playerId, name: cleanName });
      };

      for (const inn of regulation) {
        if (teamNamesMatch(inn.batting_team_name, teamName)) {
          const sortedBat = [...(inn.batting ?? [])].sort(
            (a, b) => (a.batting_position ?? 99) - (b.batting_position ?? 99)
          );
          for (const b of sortedBat) {
            add(b.player_id, b.player_name);
          }
        }
      }
      for (const inn of regulation) {
        if (teamNamesMatch(inn.bowling_team_name, teamName)) {
          const sortedBowl = [...(inn.bowling ?? [])].sort(
            (a, b) => (a.bowling_order ?? 99) - (b.bowling_order ?? 99)
          );
          for (const bw of sortedBowl) {
            add(bw.player_id, bw.player_name);
          }
        }
      }
      return list;
    };

    const leftRaw = buildTeamList(leftTeam.name);
    const rightRaw = buildTeamList(rightTeam.name);
    const allIds = [...leftRaw, ...rightRaw]
      .map((x) => x.playerId)
      .filter((id): id is string => Boolean(id));
    return { leftRaw, rightRaw, allIds };
  }, [innings, leftTeam.name, rightTeam.name]);

  const matchYear = useMemo(() => {
    const fromDate = (match.match_date ?? '').match(/^(\d{4})/);
    if (fromDate) return fromDate[1];
    const fromSeason = (match.season ?? '').match(/(\d{4})/);
    return fromSeason ? fromSeason[1] : '';
  }, [match.match_date, match.season]);

  const playingNames = useMemo(
    () => [...rawLineups.leftRaw, ...rawLineups.rightRaw].map((x) => x.name),
    [rawLineups]
  );

  // Fast single query so Playing XI card images load immediately
  const { data: xiData, isLoading: xiLoading } = useMatchPlayingXIPlayers({
    matchId: match.id,
    playerIds: rawLineups.allIds,
    enabled: true,
  });

  // Year-scoped bench query runs in parallel without blocking Playing XI
  const { data: squadData } = useMatchSquadPlayers({
    matchId: match.id,
    matchYear,
    tournamentId: match.tournament_id,
    format: match.format,
    leftTeamName: leftTeam.name,
    rightTeamName: rightTeam.name,
    playerIds: rawLineups.allIds,
    playingPlayerIds: rawLineups.allIds,
    playingNames,
    enabled: true,
  });

  // Previous match Playing XI per team to indicate inclusions (↑) and drops (↓)
  const { data: prevLineups } = useMatchPreviousLineups({
    matchId: match.id,
    matchDate: match.match_date,
    matchYear,
    tournamentId: match.tournament_id,
    format: match.format,
    leftTeamName: leftTeam.name,
    rightTeamName: rightTeam.name,
    enabled: true,
  });

  const isLoading = xiLoading;

  const { leftXI, rightXI, leftBench, rightBench } = useMemo(() => {
    const byId = {
      ...(squadData?.playersById ?? {}),
      ...(xiData?.playersById ?? {}),
    };
    const byName = {
      ...(squadData?.playersByNormName ?? {}),
      ...(xiData?.playersByNormName ?? {}),
    };

    const wasInPrev = (
      prev: PreviousTeamLineup | null | undefined,
      playerId: string | null,
      name: string
    ): boolean | null => {
      if (!prev) return null;
      if (playerId && prev.playerIds.includes(playerId)) return true;
      const norm = normalizeName(name);
      if (norm && prev.playerNames.includes(norm)) return true;
      return false;
    };

    const toRow = (
      raw: { playerId: string | null; name: string },
      idx: number,
      prev: PreviousTeamLineup | null | undefined
    ): SquadRowPlayer => {
      const info =
        (raw.playerId ? byId[raw.playerId] : undefined) ??
        byName[normalizeName(raw.name)];
      const pid = info?.id ?? raw.playerId;
      const displayName = raw.name || info?.name || 'Unknown';
      const inPrev = wasInPrev(prev, pid, displayName);
      return {
        key: info?.id ?? `${normalizeName(raw.name)}-${idx}`,
        playerId: pid,
        name: displayName,
        roleLabel: getRoleLabel(info?.role),
        isOverseas: Boolean(info?.is_overseas),
        imageUrl: info?.card_image_url || info?.image_url || null,
        isWicketKeeper: info?.role === 'WK',
        change: inPrev === false ? 'in' : null,
      };
    };

    const toBenchRow = (
      item: { playerId: string | null; name: string; info: SquadPlayerInfo | null },
      idx: number,
      prev: PreviousTeamLineup | null | undefined
    ): SquadRowPlayer => {
      const info = item.info ?? byName[normalizeName(item.name)] ?? null;
      const pid = info?.id ?? item.playerId;
      const displayName = item.name || info?.name || 'Unknown';
      const inPrev = wasInPrev(prev, pid, displayName);
      return {
        key: info?.id ?? `bench-${normalizeName(item.name)}-${idx}`,
        playerId: pid,
        name: displayName,
        roleLabel: getRoleLabel(info?.role),
        isOverseas: Boolean(info?.is_overseas),
        imageUrl: info?.card_image_url || info?.image_url || null,
        isWicketKeeper: info?.role === 'WK',
        change: inPrev === true ? 'out' : null,
      };
    };

    return {
      leftXI: rawLineups.leftRaw.map((r, i) => toRow(r, i, prevLineups?.left)),
      rightXI: rawLineups.rightRaw.map((r, i) => toRow(r, i, prevLineups?.right)),
      leftBench: (squadData?.benchLeft ?? []).map((b, i) => toBenchRow(b, i, prevLineups?.left)),
      rightBench: (squadData?.benchRight ?? []).map((b, i) => toBenchRow(b, i, prevLineups?.right)),
    };
  }, [rawLineups, xiData, squadData, prevLineups]);

  const xiRows = Math.max(leftXI.length, rightXI.length);
  const benchRows = Math.max(leftBench.length, rightBench.length);

  if (xiRows === 0 && benchRows === 0 && !isLoading) {
    return (
      <section className="apple-card rounded-2xl bg-white dark:bg-[#242426] p-8 text-center text-sm text-[#6E6E73] dark:text-[#AEAEB2]">
        No Playing XI or squad records available for this match yet.
      </section>
    );
  }

  return (
    <section className="rounded-2xl overflow-hidden border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#242426] shadow-xs">
      {/* Top Team Strip */}
      <div className="px-2.5 sm:px-3.5 py-2 flex items-center justify-between gap-2 bg-[#FAFAFC] dark:bg-[#1C1C1E] border-b border-black/[0.06] dark:border-white/[0.08]">
        <div className="flex items-center gap-1.5 min-w-0">
          <SmallTeamLogo meta={leftTeam} />
          <span className="text-[12px] sm:text-[13px] font-semibold text-[#1D1D1F] dark:text-white truncate">
            {leftTeam.shortCode}
          </span>
        </div>
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[12px] sm:text-[13px] font-semibold text-[#1D1D1F] dark:text-white truncate">
            {rightTeam.shortCode}
          </span>
          <SmallTeamLogo meta={rightTeam} />
        </div>
      </div>

      {/* Playing XI Header */}
      <div className="bg-[#ECECEE] dark:bg-[#323236] py-1 text-center text-[11px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7] border-b border-black/[0.06] dark:border-white/[0.08]">
        Playing XI
      </div>

      {isLoading && xiRows === 0 ? (
        <div className="p-4 text-center text-[11px] text-[#6E6E73] dark:text-[#AEAEB2]">
          Loading squad…
        </div>
      ) : (
        <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
          {Array.from({ length: xiRows }).map((_, idx) => (
            <div
              key={`xi-${idx}`}
              className="grid grid-cols-2 divide-x divide-black/[0.08] dark:divide-white/[0.08]"
            >
              <SquadCell player={leftXI[idx] ?? null} align="left" />
              <SquadCell player={rightXI[idx] ?? null} align="right" />
            </div>
          ))}
        </div>
      )}

      {/* Bench Section (players who appeared for each team in the respective year) */}
      {benchRows > 0 && (
        <>
          <div className="bg-[#ECECEE] dark:bg-[#323236] py-1 text-center text-[11px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7] border-y border-black/[0.06] dark:border-white/[0.08]">
            {matchYear ? `Bench · ${matchYear}` : 'Bench'}
          </div>
          <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
            {Array.from({ length: benchRows }).map((_, idx) => (
              <div
                key={`bench-${idx}`}
                className="grid grid-cols-2 divide-x divide-black/[0.08] dark:divide-white/[0.08]"
              >
                <SquadCell player={leftBench[idx] ?? null} align="left" />
                <SquadCell player={rightBench[idx] ?? null} align="right" />
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
