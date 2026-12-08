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
  compact?: boolean;
}

interface StatCell {
  label: string;
  value: string | number;
}

export function PlayerRoleStats({
  player,
  compact = false,
}: PlayerRoleStatsProps) {
  let items: StatCell[];

  if (player.role === 'AR') {
    items = [
      { label: 'RUNS', value: player.t20_runs },
      { label: 'SR', value: player.t20_strike_rate.toFixed(2) },
      { label: 'WKTS', value: player.t20_wickets },
      { label: 'ECON', value: player.t20_economy.toFixed(2) },
    ];
  } else if (player.role === 'BOWL') {
    items = [
      { label: 'WKTS', value: player.t20_wickets },
      { label: 'ECON', value: player.t20_economy.toFixed(2) },
      { label: 'AVG', value: player.t20_bowling_avg.toFixed(2) },
      { label: 'BEST', value: player.t20_best_bowling || '0/0' },
    ];
  } else {
    // BAT or WK
    items = [
      { label: 'RUNS', value: player.t20_runs },
      { label: 'SR', value: player.t20_strike_rate.toFixed(2) },
      { label: 'AVG', value: player.t20_avg.toFixed(2) },
      { label: 'HS', value: player.t20_highest || '0' },
    ];
  }

  return (
    <dl className="grid grid-cols-4 gap-2">
      {items.map((item) => (
        <div key={item.label} className="text-center">
          <dt className="text-[9.5px] sm:text-[10px] font-medium uppercase tracking-wide text-[#6E6E73] dark:text-[#A1A1AA] truncate">
            {item.label}
          </dt>
          <dd
            className={`${
              compact ? 'text-[11px]' : 'text-xs sm:text-[13px]'
            } font-semibold tabular-nums whitespace-nowrap text-[#1D1D1F] dark:text-[#F5F5F7] mt-0.5`}
          >
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
