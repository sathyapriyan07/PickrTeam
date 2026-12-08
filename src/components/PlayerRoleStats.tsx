import {
  isStandoutBattingAvg,
  isStandoutBowlingAvg,
  isStandoutEconomy,
  isStandoutStrikeRate,
} from '../lib/playerCardUtils';
import type { Player } from '../types/database';

export function formatPlayerStyle(player: Player): string {
  if (player.role === 'WK' || player.role === 'BAT') {
    return player.batting_style?.trim() || 'Batting style not specified';
  }
  return (
    [player.batting_style, player.bowling_style].filter(Boolean).join(' · ') ||
    'Style not specified'
  );
}

interface PlayerRoleStatsProps {
  player: Player;
  bgClass?: string;
  compact?: boolean;
}

interface StatCell {
  label: string;
  value: string | number;
  standout?: 'green' | 'blue';
  title?: string;
}

export function PlayerRoleStats({
  player,
  bgClass = 'bg-[#F5F5F7] dark:bg-[#18181D]',
  compact = false,
}: PlayerRoleStatsProps) {
  let items: StatCell[];

  const srStandout = isStandoutStrikeRate(player);
  const avgStandout = isStandoutBattingAvg(player);
  const econStandout = isStandoutEconomy(player);
  const bowlAvgStandout = isStandoutBowlingAvg(player);

  if (player.role === 'AR') {
    items = [
      { label: 'RUNS', value: player.t20_runs },
      {
        label: 'SR',
        value: player.t20_strike_rate.toFixed(2),
        standout: srStandout ? 'green' : undefined,
        title: srStandout ? 'Explosive Strike Rate (145+)' : undefined,
      },
      { label: 'WKTS', value: player.t20_wickets },
      {
        label: 'ECON',
        value: player.t20_economy.toFixed(2),
        standout: econStandout ? 'blue' : undefined,
        title: econStandout ? 'Restrictive Economy (≤ 7.25)' : undefined,
      },
    ];
  } else if (player.role === 'BOWL') {
    items = [
      { label: 'WKTS', value: player.t20_wickets },
      {
        label: 'ECON',
        value: player.t20_economy.toFixed(2),
        standout: econStandout ? 'green' : undefined,
        title: econStandout ? 'Restrictive Economy (≤ 7.25)' : undefined,
      },
      {
        label: 'AVG',
        value: player.t20_bowling_avg.toFixed(2),
        standout: bowlAvgStandout ? 'blue' : undefined,
        title: bowlAvgStandout ? 'Elite Bowling Average (≤ 20.0)' : undefined,
      },
      { label: 'BEST', value: player.t20_best_bowling || '0/0' },
    ];
  } else {
    // BAT or WK
    items = [
      { label: 'RUNS', value: player.t20_runs },
      {
        label: 'SR',
        value: player.t20_strike_rate.toFixed(2),
        standout: srStandout ? 'green' : undefined,
        title: srStandout ? 'Explosive Strike Rate (145+)' : undefined,
      },
      {
        label: 'AVG',
        value: player.t20_avg.toFixed(2),
        standout: avgStandout ? 'blue' : undefined,
        title: avgStandout ? 'Elite Batting Average (40+)' : undefined,
      },
      { label: 'HS', value: player.t20_highest || '0' },
    ];
  }

  return (
    <dl
      className={`rounded-xl border border-black/[0.05] dark:border-white/[0.08] divide-y divide-black/[0.05] dark:divide-white/[0.06] ${bgClass}`}
    >
      {items.map((item) => {
        const valueColor =
          item.standout === 'green'
            ? 'text-[#136B36] dark:text-[#4ADE80]'
            : item.standout === 'blue'
            ? 'text-[#0056B3] dark:text-[#60A5FA]'
            : 'text-[#1D1D1F] dark:text-[#F5F5F7]';

        return (
          <div
            key={item.label}
            title={item.title}
            className={`${
              compact ? 'px-2 py-0.5' : 'px-2.5 py-1'
            } flex items-center justify-between gap-2`}
          >
            <dt className="text-[10px] sm:text-[11px] font-medium uppercase tracking-wide text-[#6E6E73] dark:text-[#A1A1AA] truncate">
              {item.label}
            </dt>
            <dd
              className={`${
                compact ? 'text-[11px]' : 'text-[11px] sm:text-xs'
              } font-medium tabular-nums whitespace-nowrap ${valueColor}`}
            >
              {item.value}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
