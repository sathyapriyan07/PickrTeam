import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Plane } from 'lucide-react';
import { FlipCard } from '../ui/FlipCard';
import { PillNavTabs } from '../ui/PillNavTabs';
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
  battingStyle: string | null;
  bowlingStyle: string | null;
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

function SquadPlayerFlipCard({ player }: { player: SquadRowPlayer }) {
  const photoUrl = sanitizeUrl(player.imageUrl);
  const [failed, setFailed] = useState(false);
  const imageSrc = photoUrl && !failed ? photoUrl : DEFAULT_PLAYER_CARD_IMAGE;
  const displayName = formatDisplayName(player);

  return (
    <FlipCard
      ariaLabel={`Flip ${player.name} Playing XI card`}
      front={
        <div className="relative flex h-full flex-col items-center overflow-hidden p-1.5 text-center text-[#1D1D1F] dark:text-white">
          <div className="absolute inset-x-0 top-0 h-[58%] overflow-hidden bg-[#E9EEF6] dark:bg-[#202833]">
            <img
              src={imageSrc}
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => {
                if (photoUrl && !failed) setFailed(true);
              }}
              className="h-full w-full object-contain"
            />
          </div>
          <div className="relative z-[1] mt-auto flex h-[42%] w-full flex-col items-center justify-center px-1">
            <div title={player.name} className="w-full truncate text-[10px] font-semibold leading-4 sm:text-sm">
              {player.playerId ? (
                <Link
                  to={`/players/${player.playerId}`}
                  onClick={(event) => event.stopPropagation()}
                  className="hover:underline"
                >
                  {displayName}
                </Link>
              ) : displayName}
            </div>
            <div className="mt-0.5 text-[8px] text-[#6E6E73] dark:text-[#A1A1AA]">
              {player.roleLabel}
            </div>
          </div>
        </div>
      }
      back={
        <div className="flex h-full flex-col items-center justify-center gap-2 p-2 text-center text-[#1D1D1F] dark:text-[#F5F5F7]">
          <div className="w-full truncate text-[10px] font-semibold sm:text-xs">
            {player.fullName || player.name}
          </div>
          <div className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">{player.roleLabel}</div>
          {(player.battingStyle || player.bowlingStyle) && (
            <div className="w-full space-y-0.5 text-[8px] leading-3 text-[#6E6E73] dark:text-[#A1A1AA]">
              {player.battingStyle && (
                <div title={player.battingStyle} className="truncate">
                  <span className="font-semibold">Batting</span> · {player.battingStyle}
                </div>
              )}
              {player.bowlingStyle && (
                <div title={player.bowlingStyle} className="truncate">
                  <span className="font-semibold">Bowling</span> · {player.bowlingStyle}
                </div>
              )}
            </div>
          )}
          {player.isOverseas && (
            <div className="flex items-center gap-1 text-[9px] text-[#6E6E73] dark:text-[#A1A1AA]">
              <Plane className="h-3 w-3 rotate-45" aria-hidden="true" />
              Overseas
            </div>
          )}
          <div className="text-[8px] font-medium text-[#8A929E]">Tap to flip</div>
        </div>
      }
    />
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
        battingStyle: info?.batting_style?.trim() || null,
        bowlingStyle: info?.bowling_style?.trim() || null,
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
        <PillNavTabs
          ariaLabel="Select team Playing XI"
          selectedKey={selectedTeam}
          onSelectionChange={(key) => setSelectedTeam(key as 'left' | 'right')}
          items={[
            { key: 'left', label: leftTeam.shortCode, icon: <SmallTeamLogo meta={leftTeam} /> },
            { key: 'right', label: rightTeam.shortCode, icon: <SmallTeamLogo meta={rightTeam} /> },
          ]}
          size="sm"
          collapse="never"
          className="playing-xi-nav"
        />
      </div>

      <div className="grid grid-cols-3 gap-2 px-3 py-2 sm:grid-cols-4 lg:grid-cols-5">
        {selectedXI.map((player) => (
          <SquadPlayerFlipCard key={player.key} player={player} />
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
