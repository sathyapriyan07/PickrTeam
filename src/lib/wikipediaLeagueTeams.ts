function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function getTeamLinks(text: string): string[] {
  return Array.from(
    text.matchAll(/\[\[\s*([^|\]#]+)(?:#[^|\]]*)?(?:\|[^\]]*)?\]\]/g),
    (match) => match[1].replace(/_/g, ' ').trim()
  ).filter((name) => name && !name.includes(':'));
}

function getTeamsFromTable(table: string): string[] {
  if (!/^\s*!\s*.*\b(?:team|franchise)\b/im.test(table)) return [];

  return table
    .split(/\n\s*\|-\s*/)
    .flatMap((row) => getTeamLinks(row).slice(0, 1));
}

function parseLeagueTeams(wikitext: string): string[] {
  const lines = wikitext.split(/\r?\n/);
  const teamNames: string[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const heading = lines[index].match(/^(={2,6})\s*(.*?)\s*\1\s*$/);
    if (!heading) continue;

    const level = heading[1].length;
    const title = heading[2].replace(/'''|''/g, '').trim();
    const isTeamListHeading =
      /^(?:(?:current|participating|active)\s+)?(?:teams?|franchises?|clubs?)(?:\s+(?:and|&)\s+(?:teams?|franchises?|clubs?))?$/i.test(
        title
      ) ||
      /^list of (?:(?:current|participating|active)\s+)?(?:teams?|franchises?|clubs?)$/i.test(
        title
      );
    if (!isTeamListHeading) continue;

    const sectionLines: string[] = [];
    for (let sectionIndex = index + 1; sectionIndex < lines.length; sectionIndex += 1) {
      const nextHeading = lines[sectionIndex].match(/^(={2,6})\s*(.*?)\s*\1\s*$/);
      if (nextHeading && nextHeading[1].length >= 2 && nextHeading[1].length <= level) break;
      if (nextHeading) break;
      sectionLines.push(lines[sectionIndex]);
    }

    const section = sectionLines.join('\n');
    for (const line of sectionLines) {
      if (!/\{\{\s*location map~/i.test(line)) continue;
      teamNames.push(...getTeamLinks(line));
    }
    for (const table of section.matchAll(/\{\|[\s\S]*?\n\|\}/g)) {
      teamNames.push(...getTeamsFromTable(table[0]));
    }
  }

  const seen = new Set<string>();
  return teamNames.filter((name) => {
    const key = name.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function fetchWikipediaLeagueTeams(title: string): Promise<string[]> {
  const normalizedTitle = title.trim();
  if (!normalizedTitle) throw new Error('Select a Wikipedia article first.');

  const url = new URL('https://en.wikipedia.org/w/api.php');
  url.search = new URLSearchParams({
    action: 'parse',
    page: normalizedTitle,
    prop: 'wikitext',
    format: 'json',
    origin: '*',
  }).toString();

  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) {
    throw new Error(`Wikipedia team list request failed with status ${response.status}.`);
  }

  const data = asRecord(await response.json());
  const parse = asRecord(data?.parse);
  const wikitext = asRecord(parse?.wikitext);
  const rawText = typeof wikitext?.['*'] === 'string' ? wikitext['*'] : null;
  if (!rawText) throw new Error('Wikipedia returned invalid team list data.');

  const teams = parseLeagueTeams(rawText);
  if (teams.length === 0) {
    throw new Error(
      'No team list was found in that article. Try a league article or a dedicated team-list article.'
    );
  }
  return teams;
}
