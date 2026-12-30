export function normalizeTeamIdentity(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function getUniqueTeamIdentityMatch<T extends { name: string; short_code: string }>(
  sourceName: string,
  candidates: T[]
): T | null {
  const normalized = normalizeTeamIdentity(sourceName);
  if (!normalized) return null;
  const exact = candidates.filter((team) =>
    normalizeTeamIdentity(team.name) === normalized ||
    normalizeTeamIdentity(team.short_code) === normalized
  );
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) return null;

  const sourceTokens = new Set(normalized.split(' ').filter((token) => token.length > 1));
  if (sourceTokens.size < 2) return null;
  const scored = candidates.map((team) => {
    const teamTokens = new Set(
      normalizeTeamIdentity(team.name).split(' ').filter((token) => token.length > 1)
    );
    const overlap = [...sourceTokens].filter((token) => teamTokens.has(token)).length;
    const smallerSetSize = Math.min(sourceTokens.size, teamTokens.size);
    return { team, overlap, ratio: smallerSetSize ? overlap / smallerSetSize : 0 };
  }).filter(({ overlap, ratio }) => overlap >= 2 && ratio >= 0.67)
    .sort((a, b) => b.ratio - a.ratio || b.overlap - a.overlap);
  if (scored.length === 0) return null;
  const [best, next] = scored;
  if (next && best.ratio === next.ratio && best.overlap === next.overlap) return null;
  return best.team;
}
