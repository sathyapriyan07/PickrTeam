import type { PlayerRole } from '../types/database';
import { parsePlayerTeamSeasons } from './playerTeamSeasons';

interface WikipediaSummary {
  title: string;
  extract: string;
  pageUrl: string;
  wikidataId: string | null;
}

export interface WikipediaPlayerInfo {
  title: string;
  fullName: string;
  dateOfBirth: string | null;
  bio: string | null;
  bioSourceTitle: string;
  bioSourceUrl: string;
  role: PlayerRole | null;
  battingStyle: string | null;
  bowlingStyle: string | null;
  nationality: string | null;
  teamSeasons: Array<{ teamName: string; seasons: number[] }>;
}

export interface WikipediaBioAttribution {
  bio: string;
  title: string | null;
  url: string | null;
}

export interface WikipediaSearchResult {
  title: string;
}

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as JsonRecord)
    : null;
}

function getString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

export async function searchWikipediaArticles(query: string): Promise<WikipediaSearchResult[]> {
  const normalizedQuery = query.trim();
  if (!normalizedQuery) {
    throw new Error('Enter a player name to search Wikipedia.');
  }

  const url = new URL('https://en.wikipedia.org/w/api.php');
  url.search = new URLSearchParams({
    action: 'query',
    list: 'search',
    srnamespace: '0',
    srlimit: '8',
    srsearch: normalizedQuery,
    format: 'json',
    origin: '*',
  }).toString();

  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) {
    throw new Error(`Wikipedia search failed with status ${response.status}.`);
  }

  const data = asRecord(await response.json());
  const queryData = asRecord(data?.query);
  const results = queryData?.search;
  if (!Array.isArray(results)) {
    throw new Error('Wikipedia returned invalid search results.');
  }

  return results.flatMap((result) => {
    const title = getString(asRecord(result)?.title);
    return title ? [{ title }] : [];
  });
}

async function fetchWikipediaSummary(name: string): Promise<WikipediaSummary> {
  const pagePath = encodeURIComponent(name.trim().replace(/\s+/g, '_'));
  const response = await fetch(
    `https://en.wikipedia.org/api/rest_v1/page/summary/${pagePath}`,
    { headers: { Accept: 'application/json' } }
  );
  if (!response.ok) {
    if (response.status === 404) {
      throw new Error(`No English Wikipedia article was found for "${name}".`);
    }
    throw new Error(`Wikipedia request failed with status ${response.status}.`);
  }

  const data = asRecord(await response.json());
  const title = getString(data?.title);
  if (!data || !title) {
    throw new Error('Wikipedia returned an invalid player summary.');
  }

  const contentUrls = asRecord(data.content_urls);
  const desktopUrl = asRecord(contentUrls?.desktop);
  const pageUrl =
    getString(desktopUrl?.page) ??
    `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/\s+/g, '_'))}`;

  return {
    title,
    extract: getString(data.extract) ?? '',
    pageUrl,
    wikidataId: getString(data.wikibase_item),
  };
}

function updateTemplateDepth(line: string, initialDepth: number): number {
  let depth = initialDepth;
  for (let index = 0; index < line.length; index += 1) {
    const brace = line[index];
    if (brace !== '{' && brace !== '}') continue;

    let runLength = 1;
    while (line[index + runLength] === brace) runLength += 1;
    const nestedTemplates = Math.floor(runLength / 2);
    depth =
      brace === '{'
        ? depth + nestedTemplates
        : Math.max(0, depth - nestedTemplates);
    index += runLength - 1;
  }
  return depth;
}

function cleanWikipediaMarkup(value: string): string {
  let text = value
    .replace(/\{\{\s*(?:ndash|endash|en dash)\s*\}\}/gi, '–')
    .replace(/<br\s*\/?>/gi, ', ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<ref\b[^>]*\/\s*>/gi, ' ')
    .replace(/<ref\b[^>]*>[\s\S]*?<\/ref>/gi, ' ');
  for (let pass = 0; pass < 5; pass += 1) {
    text = text.replace(/\{\{[^{}]*\}\}/g, ' ');
  }

  return text
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/\[https?:\/\/\S+\s+([^\]]+)\]/g, '$1')
    .replace(/<\/?[^>]+>/g, ' ')
    .replace(/'''|''/g, '')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseWikipediaInfoboxFields(
  wikitext: string,
  infoboxName: string
): Map<string, string> {
  const escapedName = infoboxName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const infoboxPattern = new RegExp(`\\{\\{\\s*Infobox\\s+${escapedName}\\b`, 'i');
  const start = wikitext.search(infoboxPattern);
  if (start < 0) return new Map();

  const opening = wikitext.slice(start).match(infoboxPattern);
  if (!opening) return new Map();

  const fields = new Map<string, string>();
  let templateDepth = 1;
  let currentKey: string | null = null;
  let currentLines: string[] = [];

  const flushField = () => {
    if (currentKey && currentLines.length > 0) {
      const value = currentLines.join(' ').replace(/\s+/g, ' ').trim();
      if (value && !fields.has(currentKey)) fields.set(currentKey, value);
    }
    currentKey = null;
    currentLines = [];
  };

  for (const line of wikitext.slice(start + opening[0].length).split(/\r?\n/)) {
    if (templateDepth === 1) {
      const match = line.match(/^\s*\|\s*([a-z][a-z0-9_-]*)\s*=\s*(.*)$/i);
      if (match) {
        flushField();
        currentKey = match[1].toLowerCase();
        currentLines = [match[2].trim()];
      } else if (currentKey) {
        currentLines.push(line.trim());
      }
    }
    templateDepth = updateTemplateDepth(line, templateDepth);
    if (templateDepth === 0) {
      flushField();
      break;
    }
  }
  flushField();
  return fields;
}

function parseCricketerInfobox(wikitext: string): Map<string, string> {
  const rawFields = parseWikipediaInfoboxFields(wikitext, 'cricketer');
  const fields = new Map<string, string>();
  for (const [key, rawValue] of rawFields) {
    if (!/^(role|batting|bowling|country|nationality|club\d+|year\d+)$/.test(key)) continue;
    const value = cleanWikipediaMarkup(rawValue);
    if (value) fields.set(key, value);
  }
  return fields;
}

function parseWikipediaTeamSeasons(fields: Map<string, string>) {
  const currentYear = new Date().getFullYear();
  const teams: Array<{ teamName: string; seasons: number[] }> = [];
  for (const [key, teamName] of fields) {
    const clubIndex = key.match(/^club(\d+)$/i)?.[1];
    const yearValue = clubIndex ? fields.get(`year${clubIndex}`) : null;
    if (!clubIndex || !teamName || !yearValue) continue;

    const normalizedYears = yearValue
      .replace(/\b(?:present|current)\b/gi, String(currentYear))
      .replace(/[–—]/g, '-')
      .replace(/\bto\b/gi, '-');
    const seasons = parsePlayerTeamSeasons(normalizedYears);
    if (seasons?.length) teams.push({ teamName, seasons });
  }
  return teams;
}

async function fetchWikipediaCricketerInfobox(title: string): Promise<Map<string, string>> {
  const url = new URL('https://en.wikipedia.org/w/api.php');
  url.search = new URLSearchParams({
    action: 'parse',
    page: title,
    prop: 'wikitext',
    format: 'json',
    origin: '*',
  }).toString();

  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) {
    throw new Error(`Wikipedia player details request failed with status ${response.status}.`);
  }

  const data = asRecord(await response.json());
  const parse = asRecord(data?.parse);
  const wikitext = asRecord(parse?.wikitext);
  const rawText = getString(wikitext?.['*']);
  if (!rawText) {
    throw new Error('Wikipedia returned invalid player infobox data.');
  }
  return parseCricketerInfobox(rawText);
}

function parsePlayerRole(value: string | undefined): PlayerRole | null {
  if (!value) return null;
  const normalized = value.toLowerCase().replace(/[-_]/g, ' ');
  if (/wicket\s*keeper|\bkeeper\b/.test(normalized)) return 'WK';
  if (/all\s*rounder/.test(normalized)) return 'AR';
  if (/\bbowler\b/.test(normalized)) return 'BOWL';
  if (/\b(batter|batsman|batswoman)\b|batting/.test(normalized)) return 'BAT';
  return null;
}

function parseBattingStyle(value: string | undefined): string | null {
  if (!value) return null;
  const normalized = value.toLowerCase();
  if (/\bright[\s-]*hand/.test(normalized)) return 'Right-Handed Bat';
  if (/\bleft[\s-]*hand/.test(normalized)) return 'Left-Handed Bat';
  return null;
}

function parseBowlingStyle(value: string | undefined): string | null {
  if (!value) return null;
  const normalized = value.toLowerCase().replace(/[-–—]/g, ' ').replace(/\s+/g, ' ');
  const arm = normalized.includes('left arm')
    ? 'Left-Arm'
    : normalized.includes('right arm')
    ? 'Right-Arm'
    : null;
  if (!arm) return null;
  if (arm === 'Left-Arm' && normalized.includes('orthodox')) {
    return 'Slow Left-Arm Orthodox';
  }
  if (arm === 'Left-Arm' && normalized.includes('wrist spin')) {
    return 'Left-Arm Wrist-Spin';
  }
  if (arm === 'Right-Arm' && /off ?(break|spin)/.test(normalized)) {
    return 'Right-Arm Offbreak';
  }
  if (arm === 'Right-Arm' && /leg ?(break|spin)/.test(normalized)) {
    return 'Right-Arm Legbreak';
  }
  if (/fast\s+medium|medium\s+fast/.test(normalized)) {
    return `${arm} Fast-Medium`;
  }
  if (normalized.includes('fast')) return `${arm} Fast`;
  if (normalized.includes('medium')) return `${arm} Medium`;
  return null;
}

function parseNationality(value: string | undefined): string | null {
  if (!value) return null;
  const normalized = value.replace(/\s*\([^)]*\)\s*$/, '').trim();
  if (/^united states(?: of america)?$/i.test(normalized)) return 'USA';
  if (/^united arab emirates$/i.test(normalized)) return 'UAE';
  if (/^american$/i.test(normalized)) return 'USA';
  if (/^indian$/i.test(normalized)) return 'India';
  if (/^australian$/i.test(normalized)) return 'Australia';
  if (/^english$/i.test(normalized)) return 'England';
  if (/^pakistani$/i.test(normalized)) return 'Pakistan';
  if (/^south african$/i.test(normalized)) return 'South Africa';
  if (/^west indian$/i.test(normalized)) return 'West Indies';
  if (/^sri lankan$/i.test(normalized)) return 'Sri Lanka';
  if (/^new zealander$/i.test(normalized)) return 'New Zealand';
  if (/^bangladeshi$/i.test(normalized)) return 'Bangladesh';
  if (/^zimbabwean$/i.test(normalized)) return 'Zimbabwe';
  if (/^afghan$/i.test(normalized)) return 'Afghanistan';
  if (/^irish$/i.test(normalized)) return 'Ireland';
  if (/^scottish$/i.test(normalized)) return 'Scotland';
  return normalized || null;
}

function getClaimValues(entity: JsonRecord, property: string): JsonRecord[] {
  const claims = asRecord(entity.claims);
  const entries = claims?.[property];
  if (!Array.isArray(entries)) return [];

  return entries.flatMap((entry) => {
    const statement = asRecord(entry);
    const mainSnak = asRecord(statement?.mainsnak);
    const dataValue = asRecord(mainSnak?.datavalue);
    const value = asRecord(dataValue?.value);
    return value ? [value] : [];
  });
}

function getDateOfBirth(entity: JsonRecord): string | null {
  for (const value of getClaimValues(entity, 'P569')) {
    const time = getString(value.time);
    const precision = typeof value.precision === 'number' ? value.precision : 0;
    const match = time?.match(/^\+?(\d{4})-(\d{2})-(\d{2})T/);
    if (!match || precision < 11) continue;

    const dateOfBirth = `${match[1]}-${match[2]}-${match[3]}`;
    const parsed = new Date(`${dateOfBirth}T00:00:00.000Z`);
    if (!Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === dateOfBirth) {
      return dateOfBirth;
    }
  }
  return null;
}

async function fetchWikidataEntity(entityId: string): Promise<JsonRecord | null> {
  if (!/^Q\d+$/.test(entityId)) return null;

  const url = new URL('https://www.wikidata.org/w/api.php');
  url.search = new URLSearchParams({
    action: 'wbgetentities',
    ids: entityId,
    props: 'claims|labels',
    languages: 'en',
    format: 'json',
    origin: '*',
  }).toString();

  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) {
    throw new Error(`Wikidata request failed with status ${response.status}.`);
  }

  const data = asRecord(await response.json());
  const entities = asRecord(data?.entities);
  return asRecord(entities?.[entityId]);
}

async function fetchWikidataLabels(entityIds: string[]): Promise<Map<string, string>> {
  if (entityIds.length === 0) return new Map();

  const url = new URL('https://www.wikidata.org/w/api.php');
  url.search = new URLSearchParams({
    action: 'wbgetentities',
    ids: entityIds.join('|'),
    props: 'labels',
    languages: 'en',
    format: 'json',
    origin: '*',
  }).toString();

  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) {
    throw new Error(`Wikidata nationality request failed with status ${response.status}.`);
  }

  const data = asRecord(await response.json());
  const entities = asRecord(data?.entities);
  const labels = new Map<string, string>();
  for (const entityId of entityIds) {
    const entity = asRecord(entities?.[entityId]);
    const label = entity ? getEnglishLabel(entity) : null;
    if (label) labels.set(entityId, label);
  }
  return labels;
}

function getEnglishBirthName(entity: JsonRecord): string | null {
  const englishName = getClaimValues(entity, 'P1477').find(
    (value) => value.language === 'en'
  );
  return getString(englishName?.text);
}

function getEnglishLabel(entity: JsonRecord): string | null {
  const labels = asRecord(entity.labels);
  const englishLabel = asRecord(labels?.en);
  return getString(englishLabel?.value);
}

async function getWikidataNationality(entity: JsonRecord): Promise<string | null> {
  const citizenshipIds = getClaimValues(entity, 'P27')
    .map((value) => getString(value.id))
    .filter((id): id is string => Boolean(id && /^Q\d+$/.test(id)));
  const labels = await fetchWikidataLabels(citizenshipIds);
  for (const id of citizenshipIds) {
    const nationality = labels.get(id);
    if (nationality) return parseNationality(nationality);
  }
  return null;
}

function createBio(extract: string): string | null {
  return extract.slice(0, 2000).trimEnd() || null;
}

export function splitWikipediaBioAttribution(bio: string): WikipediaBioAttribution {
  const attribution = bio.match(
    /\n\nAbridged from Wikipedia, "(.+?)" \((https?:\/\/.+?)\), licensed under CC BY-SA 4\.0 \(https:\/\/creativecommons\.org\/licenses\/by-sa\/4\.0\/\)\.\s*$/
  );
  if (!attribution) return { bio, title: null, url: null };

  return {
    bio: bio.slice(0, attribution.index).trimEnd(),
    title: attribution[1],
    url: attribution[2],
  };
}

export async function fetchWikipediaPlayerInfo(name: string): Promise<WikipediaPlayerInfo> {
  const normalizedName = name.trim();
  if (!normalizedName) {
    throw new Error('Enter a player name before importing Wikipedia details.');
  }

  const summary = await fetchWikipediaSummary(normalizedName);
  const [entity, infobox] = await Promise.all([
    summary.wikidataId ? fetchWikidataEntity(summary.wikidataId) : Promise.resolve(null),
    fetchWikipediaCricketerInfobox(summary.title),
  ]);
  const nationality =
    parseNationality(infobox.get('nationality') ?? infobox.get('country')) ??
    (entity ? await getWikidataNationality(entity) : null);

  return {
    title: summary.title,
    fullName:
      (entity && getEnglishBirthName(entity)) ||
      (entity && getEnglishLabel(entity)) ||
      summary.title,
    dateOfBirth: entity ? getDateOfBirth(entity) : null,
    bio: createBio(summary.extract),
    bioSourceTitle: summary.title,
    bioSourceUrl: summary.pageUrl,
    role: parsePlayerRole(infobox.get('role')),
    battingStyle: parseBattingStyle(infobox.get('batting')),
    bowlingStyle: parseBowlingStyle(infobox.get('bowling')),
    nationality,
    teamSeasons: parseWikipediaTeamSeasons(infobox),
  };
}
