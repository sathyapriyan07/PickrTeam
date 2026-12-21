import dns from 'node:dns/promises';
import net from 'node:net';

export const MAX_FETCH_BYTES = 10 * 1024 * 1024; // 10 MB ceiling
const FETCH_TIMEOUT_MS = 12000;
const MAX_REDIRECTS = 3;
const ROBOTS_CACHE_TTL_MS = 10 * 60 * 1000;
const USER_AGENT =
  'CricketScorecardDownloader/1.0 (+public-scorecard-reader; respects robots.txt)';

const robotsCache = new Map<string, { expiresAt: number; disallowPaths: string[] }>();

function isDisallowedIp(address: string): boolean {
  const ip = address.trim().toLowerCase().replace(/^\[|\]$/g, '');
  const version = net.isIP(ip);

  if (version === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true; // Multicast & reserved
    return false;
  }

  if (version === 6) {
    if (
      ip === '::' ||
      ip === '::1' ||
      ip.startsWith('fe80:') ||
      ip.startsWith('fc') ||
      ip.startsWith('fd') ||
      ip.startsWith('ff') ||
      ip.startsWith('::ffff:')
    ) {
      if (ip.startsWith('::ffff:')) {
        const mappedV4 = ip.slice(7);
        if (net.isIP(mappedV4) === 4) return isDisallowedIp(mappedV4);
      }
      return true;
    }
    return false;
  }

  return true;
}

export function parseAndValidatePublicUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL format. Provide a full http:// or https:// match URL.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only http:// and https:// URLs are supported.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URLs containing embedded credentials are not allowed.');
  }

  const hostname = parsed.hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Local or internal hostnames are not permitted.');
  }

  if (net.isIP(hostname) && isDisallowedIp(hostname)) {
    throw new Error('Private, loopback, or reserved IP addresses are not permitted.');
  }

  return parsed;
}

async function assertHostResolvesPublic(hostname: string): Promise<void> {
  const cleanHost = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (net.isIP(cleanHost)) {
    if (isDisallowedIp(cleanHost)) {
      throw new Error('Target IP address is not publicly routable.');
    }
    return;
  }

  let results: Array<{ address: string; family: number }>;
  try {
    results = await dns.lookup(cleanHost, { all: true, verbatim: true });
  } catch {
    throw new Error(`Could not resolve hostname "${cleanHost}".`);
  }

  if (!results.length) {
    throw new Error(`Hostname "${cleanHost}" did not resolve to any address.`);
  }

  for (const entry of results) {
    if (isDisallowedIp(entry.address)) {
      throw new Error('Target hostname resolves to a non-public IP address.');
    }
  }
}

function parseRobotsDisallow(robotsText: string): string[] {
  const lines = robotsText.split(/\r?\n/);
  let appliesToAll = false;
  const disallows: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.split('#')[0]?.trim() ?? '';
    if (!line) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const field = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();

    if (field === 'user-agent') {
      appliesToAll = value === '*';
    } else if (appliesToAll && field === 'disallow' && value) {
      disallows.push(value);
    } else if (appliesToAll && field === 'allow' && value === '/') {
      // Explicit allow root overrides nothing unless matched; keep simple
    }
  }
  return disallows;
}

function matchesRobotsRule(pathname: string, rule: string): boolean {
  if (!rule || rule === '') return false;
  if (rule === '/') return true;
  if (rule.includes('*')) {
    const escaped = rule
      .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*');
    const regex = new RegExp(`^${escaped}`);
    return regex.test(pathname);
  }
  return pathname.startsWith(rule);
}

async function checkRobotsAllowed(targetUrl: URL): Promise<void> {
  const origin = targetUrl.origin;
  const cached = robotsCache.get(origin);
  let disallowPaths: string[];

  if (cached && cached.expiresAt > Date.now()) {
    disallowPaths = cached.disallowPaths;
  } else {
    disallowPaths = [];
    try {
      const robotsUrl = new URL('/robots.txt', origin);
      await assertHostResolvesPublic(robotsUrl.hostname);
      const res = await fetch(robotsUrl.toString(), {
        method: 'GET',
        headers: { 'User-Agent': USER_AGENT, Accept: 'text/plain' },
        redirect: 'manual',
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) {
        const text = (await res.text()).slice(0, 200_000);
        disallowPaths = parseRobotsDisallow(text);
      }
    } catch {
      // If robots.txt is unreachable or absent, proceed politely
      disallowPaths = [];
    }
    robotsCache.set(origin, {
      expiresAt: Date.now() + ROBOTS_CACHE_TTL_MS,
      disallowPaths,
    });
  }

  for (const rule of disallowPaths) {
    if (matchesRobotsRule(targetUrl.pathname, rule)) {
      throw new Error(
        `Access restricted by site robots.txt for path "${targetUrl.pathname}". Try downloading the official JSON/CSV (e.g. from Cricsheet) and uploading it directly.`
      );
    }
  }
}

export interface SafeFetchOptions {
  accept?: string;
  respectRobots?: boolean;
  retries?: number;
}

export async function safeFetchText(
  inputUrl: URL,
  options: SafeFetchOptions = {}
): Promise<{ text: string; finalUrl: URL; contentType: string; status: number }> {
  const {
    accept = 'text/html,application/json,text/plain;q=0.9,*/*;q=0.8',
    respectRobots = true,
    retries = 2,
  } = options;

  let currentUrl = parseAndValidatePublicUrl(inputUrl.toString());
  if (respectRobots) {
    await checkRobotsAllowed(currentUrl);
  }

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    let urlForAttempt = currentUrl;
    try {
      for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        await assertHostResolvesPublic(urlForAttempt.hostname);

        const res = await fetch(urlForAttempt.toString(), {
          method: 'GET',
          headers: {
            'User-Agent': USER_AGENT,
            Accept: accept,
            'Accept-Language': 'en-US,en;q=0.9',
          },
          redirect: 'manual',
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        });

        if (res.status >= 300 && res.status < 400) {
          const location = res.headers.get('location');
          if (!location) {
            throw new Error(`Site returned HTTP ${res.status} redirect without Location header.`);
          }
          if (hop === MAX_REDIRECTS) {
            throw new Error('Too many redirects while fetching the match page.');
          }
          const nextUrl = parseAndValidatePublicUrl(new URL(location, urlForAttempt).toString());
          urlForAttempt = nextUrl;
          continue;
        }

        if (res.status === 403 || res.status === 401) {
          throw new Error(
            `Site declined automated access (HTTP ${res.status}). This source restricts direct fetching — please respect its terms of service or upload a permitted JSON/HTML export instead.`
          );
        }
        if (res.status === 429) {
          throw new Error(
            'Rate limited by source site (HTTP 429). Wait a moment and retry with lower concurrency.'
          );
        }
        if (res.status === 404) {
          throw new Error('Match page not found (HTTP 404). Verify the URL and try again.');
        }
        if (res.status >= 500) {
          throw new Error(`Source server returned HTTP ${res.status}.`);
        }
        if (!res.ok) {
          throw new Error(`Unexpected HTTP ${res.status} response from source.`);
        }

        const contentLength = Number(res.headers.get('content-length') || 0);
        if (contentLength > MAX_FETCH_BYTES) {
          throw new Error('Response exceeds the 10 MB safety limit.');
        }

        const buffer = await res.arrayBuffer();
        if (buffer.byteLength > MAX_FETCH_BYTES) {
          throw new Error('Response exceeds the 10 MB safety limit.');
        }

        const contentType = res.headers.get('content-type') || '';
        const text = new TextDecoder('utf-8').decode(buffer);
        return { text, finalUrl: urlForAttempt, contentType, status: res.status };
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Network fetch failed.';
      // Do not retry non-transient errors
      const nonTransient =
        message.includes('HTTP 403') ||
        message.includes('HTTP 401') ||
        message.includes('HTTP 404') ||
        message.includes('HTTP 429') ||
        message.includes('robots.txt') ||
        message.includes('not permitted') ||
        message.includes('not publicly routable') ||
        message.includes('10 MB');

      lastError = new Error(message);
      if (nonTransient || attempt === retries) {
        throw lastError;
      }
      await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
    }
  }

  throw lastError ?? new Error('Unable to fetch URL.');
}

export function sanitizeFilename(name: string, fallback = 'scorecards'): string {
  const cleaned = name
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
  return cleaned || fallback;
}

export function sanitizeExcelSheetName(name: string, usedNames: Set<string>): string {
  let base = name
    .replace(/[\\/?*[\]:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!base) base = 'Sheet';
  if (base.length > 31) base = base.slice(0, 31).trim();

  let candidate = base;
  let counter = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    const suffix = ` (${counter})`;
    candidate = `${base.slice(0, Math.max(1, 31 - suffix.length))}${suffix}`;
    counter++;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}
