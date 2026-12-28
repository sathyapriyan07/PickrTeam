export function parsePlayerTeamSeasons(input: string): number[] | null {
  const value = input.trim();
  if (!value) return [];

  const entries = value.split(/,|&|;|\band\b/i).map((entry) => entry.trim());
  if (entries.some((entry) => !entry)) return null;

  const years = new Set<number>();
  for (const entry of entries) {
    const match = entry.match(/^(\d{4})(?:\s*[-–]\s*(\d{2}|\d{4}))?$/);
    if (!match) return null;

    const startYear = Number(match[1]);
    let endYear = startYear;
    if (match[2]) {
      const endValue = Number(match[2]);
      endYear =
        match[2].length === 2
          ? Math.floor(startYear / 100) * 100 + endValue
          : endValue;
      if (endYear < startYear && match[2].length === 2) endYear += 100;
    }

    if (startYear < 1800 || endYear - startYear > 50 || endYear < startYear) return null;
    for (let year = startYear; year <= endYear; year += 1) years.add(year);
  }

  return Array.from(years).sort((left, right) => left - right);
}

export function formatPlayerTeamSeasons(seasons?: readonly number[] | null): string {
  const years = Array.from(new Set((seasons ?? []).filter(Number.isInteger))).sort(
    (left, right) => left - right
  );
  if (years.length === 0) return '';

  const ranges: Array<[number, number]> = [];
  for (const year of years) {
    const lastRange = ranges[ranges.length - 1];
    if (lastRange && year === lastRange[1] + 1) {
      lastRange[1] = year;
    } else {
      ranges.push([year, year]);
    }
  }

  return ranges
    .map(([start, end]) => (start === end ? String(start) : `${start}–${end}`))
    .join(', ');
}
