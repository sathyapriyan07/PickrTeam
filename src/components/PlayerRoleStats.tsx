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
    <div
      className={`grid grid-cols-4 ${
        compact ? 'gap-0.5 px-1 py-1.5' : 'gap-0.5 sm:gap-1.5 px-1 sm:px-2 py-2'
      } rounded-xl border border-black/[0.05] dark:border-white/[0.08] text-center ${bgClass}`}
    >
      {items.map((item) => {
        const valueColor =
          item.standout === 'green'
            ? 'text-[#136B36] dark:text-[#4ADE80]'
            : item.standout === 'blue'
            ? 'text-[#0056B3] dark:text-[#60A5FA]'
            : 'text-[#1D1D1F] dark:text-[#F5F5F7]';

        return (
          <div key={item.label} className="min-w-0 px-0.5" title={item.title}>
            <div className="text-[8px] sm:text-[10px] font-semibold uppercase tracking-wide text-[#6E6E73] dark:text-[#A1A1AA] truncate">
              {item.label}
            </div>
            <div
              className={`font-display ${
                compact ? 'text-[10px] sm:text-xs' : 'text-[10.5px] sm:text-[13px]'
              } font-bold tabular-nums tracking-tight whitespace-nowrap truncate mt-0.5 ${valueColor}`}
            >
              {item.value}
            </div>
          </div>
        );
      })}
    </div>
  );
}
