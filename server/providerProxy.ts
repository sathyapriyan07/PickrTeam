export interface ApiRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

export interface ApiResponse {
  status(code: number): ApiResponse;
  json(body: unknown): void;
}

type ProviderName =
  | 'cricsheet'
  | 'cricapi'
  | 'custom_provider'
  | 'espncricinfo_authorized'
  | 'cricbuzz_scraper';

interface ProviderConfig {
  baseUrl: string;
  headers: Record<string, string>;
  queryKeyName?: string;
  queryKeyValue?: string;
  allowFullUrlHosts?: string[];
}

const DEFAULT_CRICSHEET_BASE_URL = 'https://cricsheet.org/downloads/';
const DEFAULT_CRICBUZZ_BASE_URL = 'https://cricbuzz-scraper.omkar.cloud';
const MAX_UPSTREAM_BYTES = 12 * 1024 * 1024;

export function headerValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function getSupabaseEnv() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  return url && anonKey ? { url, anonKey } : null;
}

export async function verifyAdminCaller(authHeader: string | undefined) {
  if (!authHeader?.startsWith('Bearer ')) {
    return { ok: false as const, status: 401, error: 'Missing Bearer authorization token' };
  }
  const token = authHeader.slice(7).trim();
  const sbEnv = getSupabaseEnv();
  if (!token) return { ok: false as const, status: 401, error: 'Invalid Bearer authorization token' };
  if (!sbEnv) return { ok: false as const, status: 503, error: 'Server Supabase credentials are not configured' };

  try {
    const userRes = await fetch(`${sbEnv.url}/auth/v1/user`, {
      headers: { apikey: sbEnv.anonKey, Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!userRes.ok) return { ok: false as const, status: 401, error: 'Authentication failed or expired session' };
    const user = await userRes.json() as { id?: string };
    if (!user.id) return { ok: false as const, status: 401, error: 'Unable to resolve authenticated user' };

    const profileRes = await fetch(
      `${sbEnv.url}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=role`,
      {
        headers: { apikey: sbEnv.anonKey, Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!profileRes.ok) return { ok: false as const, status: 403, error: 'Unable to verify admin profile role' };
    const profiles = await profileRes.json() as Array<{ role?: string }>;
    if (profiles[0]?.role !== 'admin') {
      return { ok: false as const, status: 403, error: 'Admin privileges required for provider requests' };
    }
    return { ok: true as const };
  } catch {
    return { ok: false as const, status: 502, error: 'Failed to verify authentication with Supabase' };
  }
}

export function getProviderStatus() {
  const cricsheetBaseUrl = (process.env.CRICSHEET_BASE_URL || DEFAULT_CRICSHEET_BASE_URL).trim();
  return {
    cricsheet: true,
    cricsheetBaseUrl,
    cricapi: Boolean(process.env.CRICKET_PROVIDER_BASE_URL?.trim() && process.env.CRICKET_PROVIDER_API_KEY?.trim()),
    custom_provider: Boolean(process.env.CRICKET_PROVIDER_BASE_URL?.trim()),
    espncricinfo_authorized: Boolean(
      process.env.ESPNCRICINFO_AUTHORIZED_BASE_URL?.trim() &&
      process.env.ESPNCRICINFO_AUTHORIZED_TOKEN?.trim()
    ),
    cricbuzz_scraper: Boolean(
      process.env.CRICBUZZ_SCRAPER_API_KEY?.trim() || process.env.CRICBUZZ_SCRAPER_BASE_URL?.trim()
    ),
  };
}

function resolveProviderConfig(provider: ProviderName): ProviderConfig | null {
  if (provider === 'cricsheet') {
    return {
      baseUrl: (process.env.CRICSHEET_BASE_URL || DEFAULT_CRICSHEET_BASE_URL).trim(),
      headers: { Accept: 'application/json' },
      allowFullUrlHosts: ['cricsheet.org', 'www.cricsheet.org'],
    };
  }
  if (provider === 'cricbuzz_scraper') {
    const baseUrl = (process.env.CRICBUZZ_SCRAPER_BASE_URL || DEFAULT_CRICBUZZ_BASE_URL).trim().replace(/\/+$/, '');
    const apiKey = (process.env.CRICBUZZ_SCRAPER_API_KEY || '').trim();
    return { baseUrl, headers: { Accept: 'application/json', ...(apiKey ? { 'API-Key': apiKey } : {}) } };
  }
  if (provider === 'espncricinfo_authorized') {
    const baseUrl = (process.env.ESPNCRICINFO_AUTHORIZED_BASE_URL || '').trim().replace(/\/+$/, '');
    const token = (process.env.ESPNCRICINFO_AUTHORIZED_TOKEN || '').trim();
    if (!baseUrl || !token) return null;
    return {
      baseUrl,
      headers: { Accept: 'application/json', Authorization: token.startsWith('Bearer ') ? token : `Bearer ${token}` },
    };
  }

  const baseUrl = (process.env.CRICKET_PROVIDER_BASE_URL || '').trim().replace(/\/+$/, '');
  const apiKey = (process.env.CRICKET_PROVIDER_API_KEY || '').trim();
  const headerName = (process.env.CRICKET_PROVIDER_HEADER_NAME || '').trim();
  if (!baseUrl || (provider === 'cricapi' && !apiKey)) return null;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (apiKey && headerName) headers[headerName] = apiKey;
  else if (apiKey && provider === 'custom_provider') headers.Authorization = `Bearer ${apiKey}`;
  return {
    baseUrl,
    headers,
    ...(provider === 'cricapi' && apiKey ? { queryKeyName: 'apikey', queryKeyValue: apiKey } : {}),
  };
}

function isPrivateOrDisallowedHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return true;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) {
    const [a, b] = host.split('.').map(Number);
    if (host.split('.').some((part) => Number(part) > 255)) return true;
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127);
  }
  if (host.includes(':') && /^[0-9a-f:]+$/.test(host)) {
    return host === '::' || host === '::1' || host.startsWith('fe80:') ||
      host.startsWith('fc') || host.startsWith('fd') || host.startsWith('::ffff:127.') ||
      host.startsWith('::ffff:10.') || host.startsWith('::ffff:192.168.') ||
      host.startsWith('::ffff:169.254.');
  }
  return false;
}

function buildSafeUpstreamUrl(config: ProviderConfig, endpoint: string, query?: Record<string, string | number | boolean>) {
  const baseUrl = config.baseUrl.replace(/\/+$/, '');
  const target = /^https?:\/\//i.test(endpoint)
    ? new URL(endpoint)
    : new URL(endpoint.replace(/^\/+/, ''), `${baseUrl}/`);
  if (target.protocol !== 'https:' || target.username || target.password || isPrivateOrDisallowedHost(target.hostname)) {
    throw new Error('Invalid or disallowed upstream provider URL');
  }
  const base = new URL(baseUrl);
  const allowedHosts = new Set([base.hostname.toLowerCase(), ...(config.allowFullUrlHosts ?? [])]);
  if (target.origin !== base.origin && !allowedHosts.has(target.hostname.toLowerCase())) {
    throw new Error('Requested URL does not match configured provider host');
  }
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== null && value !== undefined && String(value).trim()) target.searchParams.set(key, String(value));
  }
  if (config.queryKeyName && config.queryKeyValue && !target.searchParams.has(config.queryKeyName)) {
    target.searchParams.set(config.queryKeyName, config.queryKeyValue);
  }
  return target;
}

export async function fetchProviderData(body: unknown): Promise<{ status: number; body: unknown }> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { status: 400, body: { error: 'Invalid provider fetch request' } };
  }
  const request = body as Record<string, unknown>;
  const providers: ProviderName[] = ['cricsheet', 'cricapi', 'custom_provider', 'espncricinfo_authorized', 'cricbuzz_scraper'];
  const provider = request.provider;
  const endpoint = typeof request.endpoint === 'string' ? request.endpoint.trim() : '';
  const query = request.query;
  if (!providers.includes(provider as ProviderName) || !endpoint || endpoint.length > 600) {
    return { status: 400, body: { error: 'Invalid provider fetch request' } };
  }
  if (query !== undefined && (!query || typeof query !== 'object' || Array.isArray(query) ||
    Object.values(query).some((value) => !['string', 'number', 'boolean'].includes(typeof value)))) {
    return { status: 400, body: { error: 'Invalid provider query parameters' } };
  }

  const providerName = provider as ProviderName;
  const config = resolveProviderConfig(providerName);
  if (!config) return { status: 400, body: { error: `Provider "${providerName}" is not configured on the server. Set its environment variables first.` } };

  let upstreamUrl: URL;
  try {
    upstreamUrl = buildSafeUpstreamUrl(config, endpoint, query as Record<string, string | number | boolean> | undefined);
  } catch (error) {
    return { status: 400, body: { error: error instanceof Error ? error.message : 'Invalid provider endpoint URL' } };
  }
  try {
    const response = await fetch(upstreamUrl, {
      headers: config.headers,
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
    const contentLength = Number(response.headers.get('content-length') || 0);
    if (contentLength > MAX_UPSTREAM_BYTES) return { status: 413, body: { error: 'Upstream response exceeds 12 MB safety limit' } };
    const rawText = await response.text();
    if (rawText.length > MAX_UPSTREAM_BYTES) return { status: 413, body: { error: 'Upstream response exceeds 12 MB safety limit' } };
    if (!response.ok) return { status: 502, body: { error: `Upstream provider returned HTTP ${response.status}` } };
    try {
      return { status: 200, body: { provider: providerName, data: JSON.parse(rawText) } };
    } catch {
      return { status: 502, body: { error: 'Upstream provider did not return valid JSON' } };
    }
  } catch (error) {
    return { status: 502, body: { error: error instanceof Error ? error.message : 'Upstream provider request failed' } };
  }
}
