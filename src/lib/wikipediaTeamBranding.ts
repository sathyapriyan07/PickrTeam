import { parseWikipediaInfoboxFields } from './wikipediaPlayerInfo';

interface TeamImageResult {
  logoUrl: string | null;
  notice: string | null;
}

interface WikipediaTeamBranding {
  colorHex: string | null;
  logoUrl: string | null;
  logoNotice: string | null;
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

function normalizeHexColor(value: string | undefined): string | null {
  if (!value) return null;
  const match = value.match(/#([0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-f])/i);
  if (match) {
    const hex = match[1].toUpperCase();
    return hex.length === 3 ? `#${hex.split('').map((digit) => digit + digit).join('')}` : `#${hex}`;
  }

  const rawHex = value.match(/^\s*([0-9a-f]{6})\b/i)?.[1];
  return rawHex ? `#${rawHex.toUpperCase()}` : null;
}

function getTeamColor(fields: Map<string, string>): string | null {
  for (const key of ['colours', 'colors', 'colour', 'color']) {
    const color = normalizeHexColor(fields.get(key));
    if (color) return color;
  }
  for (const key of ['t_leftarm', 't_body', 't_rightarm', 't_pants']) {
    const color = normalizeHexColor(fields.get(key));
    if (color) return color;
  }
  return null;
}

function getImageFilenames(fields: Map<string, string>): string[] {
  const values = ['logo_image', 'logo', 'image', 'emblem', 'badge']
    .map((key) => fields.get(key))
    .filter((value): value is string => Boolean(value));
  const filenames: string[] = [];

  for (const value of values) {
    const fileLinks = Array.from(
      value.matchAll(/\[\[\s*(?:file|image)\s*:\s*([^|\]]+)/gi),
      (match) => match[1].trim()
    );
    const rawFilenames = Array.from(
      value.matchAll(/([a-z0-9][a-z0-9 _()._-]*\.(?:svg|png|jpe?g|webp|gif))/gi),
      (match) => match[1].trim()
    );

    for (const filename of [...fileLinks, ...rawFilenames]) {
      if (
        filename &&
        !filenames.some((existing) => existing.toLowerCase() === filename.toLowerCase())
      ) {
        filenames.push(filename.replace(/_/g, ' '));
      }
    }
  }

  return filenames;
}

function getMetadataValue(metadata: JsonRecord | null, key: string): string | null {
  const field = asRecord(metadata?.[key]);
  return getString(field?.value)?.replace(/<[^>]*>/g, '').trim() ?? null;
}

async function fetchFreeTeamLogo(filename: string): Promise<TeamImageResult> {
  const url = new URL('https://en.wikipedia.org/w/api.php');
  url.search = new URLSearchParams({
    action: 'query',
    titles: `File:${filename}`,
    prop: 'imageinfo',
    iiprop: 'url|extmetadata',
    iiurlwidth: '512',
    format: 'json',
    origin: '*',
  }).toString();

  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) {
    throw new Error(`Wikipedia logo request failed with status ${response.status}.`);
  }

  const data = asRecord(await response.json());
  const query = asRecord(data?.query);
  const pages = asRecord(query?.pages);
  const page = Object.values(pages ?? {}).map(asRecord).find(Boolean);
  const imageInfo = asRecord(Array.isArray(page?.imageinfo) ? page.imageinfo[0] : null);
  if (!imageInfo) {
    return { logoUrl: null, notice: 'Wikipedia did not provide a usable logo image.' };
  }

  const metadata = asRecord(imageInfo.extmetadata);
  const license = getMetadataValue(metadata, 'LicenseShortName');
  if (!license || !/\b(?:cc0|public domain)\b/i.test(license)) {
    return {
      logoUrl: null,
      notice: `The Wikipedia logo is marked "${license ?? 'unknown license'}"; only public-domain or CC0 logos can be imported automatically.`,
    };
  }

  const logoUrl = getString(imageInfo.thumburl) ?? getString(imageInfo.url);
  return logoUrl
    ? { logoUrl, notice: null }
    : { logoUrl: null, notice: 'Wikipedia did not provide a usable logo image.' };
}

export async function fetchWikipediaTeamBranding(title: string): Promise<WikipediaTeamBranding> {
  const normalizedTitle = title.trim();
  if (!normalizedTitle) throw new Error('Select a Wikipedia team article first.');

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
    throw new Error(`Wikipedia team details request failed with status ${response.status}.`);
  }

  const data = asRecord(await response.json());
  const parse = asRecord(data?.parse);
  const wikitext = asRecord(parse?.wikitext);
  const rawText = typeof wikitext?.['*'] === 'string' ? wikitext['*'] : null;
  if (!rawText) throw new Error('Wikipedia returned invalid team article data.');

  const fields = parseWikipediaInfoboxFields(rawText, 'cricket team');
  const colorHex = getTeamColor(fields);
  let logoNotice: string | null = null;
  for (const filename of getImageFilenames(fields)) {
    const image = await fetchFreeTeamLogo(filename);
    if (image.logoUrl) {
      return { colorHex, logoUrl: image.logoUrl, logoNotice: null };
    }
    if (!logoNotice) logoNotice = image.notice;
  }

  return {
    colorHex,
    logoUrl: null,
    logoNotice: logoNotice ?? 'No logo image was found in the Wikipedia team article.',
  };
}
