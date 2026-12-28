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

function createAttributedBio(extract: string, title: string, pageUrl: string): string | null {
  if (!extract) return null;

  const attribution = `Abridged from Wikipedia, "${title}" (${pageUrl}), licensed under CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/).`;
  const maxExcerptLength = Math.max(0, 2000 - attribution.length - 2);
  const excerpt = extract.slice(0, maxExcerptLength).trimEnd();
  return `${excerpt}\n\n${attribution}`;
}

export async function fetchWikipediaPlayerInfo(name: string): Promise<WikipediaPlayerInfo> {
  const normalizedName = name.trim();
  if (!normalizedName) {
    throw new Error('Enter a player name before importing Wikipedia details.');
  }

  const summary = await fetchWikipediaSummary(normalizedName);
  const entity = summary.wikidataId
    ? await fetchWikidataEntity(summary.wikidataId)
    : null;

  return {
    title: summary.title,
    fullName:
      (entity && getEnglishBirthName(entity)) ||
      (entity && getEnglishLabel(entity)) ||
      summary.title,
    dateOfBirth: entity ? getDateOfBirth(entity) : null,
    bio: createAttributedBio(summary.extract, summary.title, summary.pageUrl),
  };
}
