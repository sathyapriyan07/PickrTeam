export interface PlayerPerformancePoint {
  key: string;
  opponent: string;
  date: string;
  value: number;
}

export function PlayerPerformanceChart({
  points,
  metric,
}: {
  points: PlayerPerformancePoint[];
  metric: string;
}) {
  const width = 720;
  const height = 250;
  const left = 38;
  const right = 12;
  const top = 12;
  const bottom = 42;
  const plotHeight = height - top - bottom;
  const plotWidth = width - left - right;
  const maxValue = Math.max(1, ...points.map((point) => point.value));
  const slotWidth = plotWidth / Math.max(points.length, 1);
  const barWidth = Math.min(30, slotWidth * 0.56);
  const ticks = [0, Math.ceil(maxValue / 2), maxValue];

  return (
    <div className="w-full overflow-hidden">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-56 w-full overflow-visible text-[#6E6E73] dark:text-[#A1A1AA]"
        role="img"
        aria-label={`${metric} by match, showing ${points.length} matches`}
      >
        {ticks.map((tick, index) => {
          const y = top + plotHeight - (tick / maxValue) * plotHeight;
          return (
            <g key={`${tick}-${index}`}>
              <line x1={left} x2={width - right} y1={y} y2={y} stroke="currentColor" opacity=".16" />
              <text x={left - 8} y={y + 3} textAnchor="end" fontSize="10" fill="currentColor">
                {tick}
              </text>
            </g>
          );
        })}
        {points.map((point, index) => {
          const barHeight = (point.value / maxValue) * plotHeight;
          const x = left + slotWidth * index + (slotWidth - barWidth) / 2;
          const y = top + plotHeight - barHeight;
          return (
            <g key={point.key}>
              <title>{`vs ${point.opponent}, ${point.date}: ${point.value} ${metric.toLowerCase()}`}</title>
              <rect
                x={x}
                y={y}
                width={barWidth}
                height={Math.max(barHeight, point.value > 0 ? 2 : 0)}
                rx="4"
                fill="#16749A"
                opacity=".88"
              />
              <text
                x={x + barWidth / 2}
                y={height - 15}
                textAnchor="middle"
                fontSize="9"
                fill="currentColor"
              >
                {point.opponent}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
