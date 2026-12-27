import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Plane } from 'lucide-react';
import {
  useMatchPlayingXIPlayers,
  type MatchPlayerImageInfo,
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
  playerImages: Record<string, MatchPlayerImageInfo>;
}

interface SquadRowPlayer {
  key: string;
  playerId: string | null;
  name: string;
  fullName: string | null;
  roleLabel: string;
  isOverseas: boolean;
  imageUrl: string | null;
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

function normalizeCountry(value?: string | null): string {
  const normalized = (value ?? '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  if (['uae', 'unitedarabemirates'].includes(normalized)) return 'unitedarabemirates';
  if (['usa', 'unitedstates', 'unitedstatesofamerica'].includes(normalized)) {
    return 'unitedstates';
  }
  return normalized;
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
        className="h-4 w-4 object-contain shrink-0 select-none"
      />
    );
  }
  return (
    <div
      className="h-4 w-4 rounded-sm flex items-center justify-center text-white text-[7px] font-semibold shrink-0 border border-white/15 select-none"
      style={{ backgroundColor: meta.team?.color_hex || '#2563EB' }}
      aria-hidden="true"
    >
      {meta.shortCode.slice(0, 3)}
    </div>
  );
}

function SquadCardImage({ player }: { player: SquadRowPlayer }) {
  const photoUrl = sanitizeUrl(player.imageUrl);
  const [failed, setFailed] = useState(false);
  const usingPlaceholder = !photoUrl || failed;
  const src = photoUrl && !failed ? photoUrl : DEFAULT_PLAYER_CARD_IMAGE;
  return (
    <div
      className={`w-8 h-8 sm:w-9 sm:h-9 shrink-0 self-center flex items-center justify-center overflow-hidden rounded-md ${
        usingPlaceholder ? 'bg-[#243247] dark:bg-black' : 'bg-[#F2F4F7] dark:bg-[#25252B]'
      }`}
    >
      <img
        src={src}
        alt={player.name}
        loading="eager"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => {
          if (photoUrl && !failed) setFailed(true);
        }}
        className="w-full h-full object-cover object-center block select-none"
      />
    </div>
  );
}

function formatDisplayName(player: SquadRowPlayer): ReactNode {
  const base = player.fullName?.trim() || player.name.trim();
  const name = base.replace(/\s*\(wk\)$/i, '');
  const parts = name.split(/\s+/).filter(Boolean);
  const surname = parts.pop();

  return (
    <>
      {parts.length > 0 && <span>{parts.join(' ')} </span>}
      {surname && <span className="font-bold">{surname}</span>}
    </>
  );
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

  if (align === 'left') {
    return (
      <div
        className="px-2 sm:px-3.5 pt-0.5 pb-0 flex items-center gap-1.5 sm:gap-2.5 min-w-0 min-h-[42px] hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors"
      >
        <SquadCardImage player={player} />
        <div className="min-w-0 flex-1 py-1.5">
          <div className="flex items-center gap-1 min-w-0">
            {nameText}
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
    >
      {player.isOverseas && (
        <Plane
          className="w-3 h-3 text-[#8E8E93] dark:text-[#98989D] -rotate-45 shrink-0"
          aria-label="Overseas player"
        />
      )}
      <div className="min-w-0 flex-1 text-right py-1.5">
        <div className="flex items-center justify-end gap-1 min-w-0">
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

export function MatchSquadTab({
  match,
  innings,
  leftTeam,
  rightTeam,
  playerImages,
}: MatchSquadTabProps) {
  const [selectedTeam, setSelectedTeam] = useState<'left' | 'right'>('left');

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

  // Fast single query so Playing XI card images load immediately
  const { data: xiData, isLoading: xiLoading } = useMatchPlayingXIPlayers({
    matchId: match.id,
    playerIds: rawLineups.allIds,
    enabled: true,
  });

  const leagueCountry = match.league?.country;
  const isLoading = xiLoading;

  const { leftXI, rightXI } = useMemo(() => {
    const byId = {
      ...(xiData?.playersById ?? {}),
    };
    const byName = {
      ...(xiData?.playersByNormName ?? {}),
    };

    const toRow = (
      raw: { playerId: string | null; name: string },
      idx: number
    ): SquadRowPlayer => {
      const info =
        (raw.playerId ? byId[raw.playerId] : undefined) ??
        byName[normalizeName(raw.name)];
      const pid = info?.id ?? raw.playerId;
      const displayName = raw.name || info?.name || 'Unknown';
      return {
        key: info?.id ?? `${normalizeName(raw.name)}-${idx}`,
        playerId: pid,
        name: displayName,
        fullName: info?.full_name?.trim() || null,
        roleLabel: getRoleLabel(info?.role),
        isOverseas:
          info?.nationality && leagueCountry
            ? normalizeCountry(info.nationality) !== normalizeCountry(leagueCountry)
            : Boolean(info?.is_overseas),
        imageUrl: (pid ? playerImages[pid]?.cardImageUrl : null) || null,
        change: null,
      };
    };

    return {
      leftXI: rawLineups.leftRaw.map((r, i) => toRow(r, i)),
      rightXI: rawLineups.rightRaw.map((r, i) => toRow(r, i)),
    };
  }, [leagueCountry, playerImages, rawLineups, xiData]);

  const selectedXI = selectedTeam === 'left' ? leftXI : rightXI;

  if (leftXI.length === 0 && rightXI.length === 0 && !isLoading) {
    return (
      <section className="py-8 text-center text-sm text-[#6E6E73] dark:text-[#AEAEB2]">
        No Playing XI records available for this match yet.
      </section>
    );
  }

  return (
    <section aria-busy={isLoading} className="overflow-hidden">
      <div className="px-3 py-1">
        <div
          role="tablist"
          aria-label="Select team Playing XI"
          className="flex w-full flex-nowrap items-center gap-1 overflow-x-auto rounded-full border border-[#CBD2E0] bg-[#E8EBF3] p-0.5 dark:border-[#343B49] dark:bg-[#252B33]"
        >
          {([
            { key: 'left', team: leftTeam },
            { key: 'right', team: rightTeam },
          ] as const).map(({ key, team }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={selectedTeam === key}
              onClick={() => setSelectedTeam(key)}
              className={`flex min-w-[calc(50%-0.25rem)] flex-1 items-center justify-center rounded-full px-2 py-1 text-center text-[9px] font-semibold transition-colors ${
                selectedTeam === key
                  ? 'bg-[#203F91] text-white'
                  : 'text-[#17315E] hover:bg-white/50 dark:text-[#D1D5D8]'
              }`}
            >
              <span className="inline-flex min-w-0 items-center justify-center gap-1.5">
                <SmallTeamLogo meta={team} />
                <span className="truncate">{team.shortCode}</span>
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
        {selectedXI.map((player) => (
          <SquadCell key={player.key} player={player} align="left" />
        ))}
        {selectedXI.length === 0 && !isLoading && (
          <div className="px-3 py-4 text-center text-[10px] text-[#6E6E73] dark:text-[#AEAEB2]">
            No Playing XI records available for {selectedTeam === 'left' ? leftTeam.shortCode : rightTeam.shortCode}.
          </div>
        )}
      </div>

    </section>
  );
}
