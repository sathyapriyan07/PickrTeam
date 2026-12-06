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

export function PlayerRoleStats({
  player,
  bgClass = 'bg-[#F5F5F7]',
  compact = false,
}: PlayerRoleStatsProps) {
  let items: Array<{ label: string; value: string | number }>;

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

  const gridCols =
    items.length === 4
      ? 'grid-cols-4'
      : items.length === 2
      ? 'grid-cols-2'
      : 'grid-cols-3';

  return (
    <div
      className={`grid ${gridCols} ${
        compact
          ? 'gap-0.5 px-1.5 py-1.5'
          : items.length === 4
          ? 'gap-0.5 sm:gap-1.5 px-1.5 sm:px-2 py-2'
          : 'gap-1 sm:gap-1.5 px-2 py-2'
      } rounded-xl border border-black/[0.05] text-center ${bgClass}`}
    >
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <div className="text-[8px] sm:text-[10px] font-semibold uppercase tracking-wide text-[#6E6E73] truncate">
            {item.label}
          </div>
          <div
            className={`font-display ${
              compact ? 'text-[11px] sm:text-xs' : 'text-[11px] sm:text-[13px]'
            } font-bold text-[#1D1D1F] tabular-nums truncate mt-0.5`}
          >
            {item.value}
          </div>
        </div>
      ))}
    </div>
  );
}
