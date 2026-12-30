interface ApiRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ApiResponse {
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

const MAX_UPSTREAM_BYTES = 12 * 1024 * 1024;
const PROVIDERS: ProviderName[] = [
  'cricsheet',
  'cricapi',
  'custom_provider',
  'espncricinfo_authorized',
  'cricbuzz_scraper',
];

function getHeader(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

async function verifyAdminCaller(authHeader: string | undefined): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (!authHeader?.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Missing Bearer authorization token' };
  }
  const token = authHeader.slice(7).trim();
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  if (!url || !anonKey) {
    return { ok: false, status: 503, error: 'Supabase environment variables are missing on the Vercel function.' };
  }
  try {
    const userResponse = await fetch(`${url}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!userResponse.ok) return { ok: false, status: 401, error: 'Authentication failed or expired session' };
    const user = await userResponse.json() as { id?: string };
    if (!user.id) return { ok: false, status: 401, error: 'Unable to resolve authenticated user' };
    const profileResponse = await fetch(
      `${url}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=role`,
      {
        headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!profileResponse.ok) return { ok: false, status: 403, error: 'Unable to verify admin profile role' };
    const profiles = await profileResponse.json() as Array<{ role?: string }>;
    if (profiles[0]?.role !== 'admin') {
      return { ok: false, status: 403, error: 'Admin privileges required for provider requests' };
    }
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      status: 502,
      error: error instanceof Error ? `Supabase verification failed: ${error.message}` : 'Supabase verification failed',
    };
  }
}

function resolveProviderConfig(provider: ProviderName): ProviderConfig | null {
  if (provider === 'cricsheet') {
    return {
      baseUrl: (process.env.CRICSHEET_BASE_URL || 'https://cricsheet.org/downloads/').trim(),
      headers: { Accept: 'application/json' },
      allowFullUrlHosts: ['cricsheet.org', 'www.cricsheet.org'],
    };
  }
  if (provider === 'cricbuzz_scraper') {
    const baseUrl = (process.env.CRICBUZZ_SCRAPER_BASE_URL || 'https://cricbuzz-scraper.omkar.cloud').trim().replace(/\/+$/, '');
    const apiKey = (process.env.CRICBUZZ_SCRAPER_API_KEY || '').trim();
    return { baseUrl, headers: { Accept: 'application/json', ...(apiKey ? { 'API-Key': apiKey } : {}) } };
  }
  if (provider === 'espncricinfo_authorized') {
    const baseUrl = (process.env.ESPNCRICINFO_AUTHORIZED_BASE_URL || '').trim().replace(/\/+$/, '');
    const token = (process.env.ESPNCRICINFO_AUTHORIZED_TOKEN || '').trim();
    if (!baseUrl || !token) return null;
    return {
      baseUrl,
      headers: {
        Accept: 'application/json',
        Authorization: token.startsWith('Bearer ') ? token : `Bearer ${token}`,
      },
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

function isPrivateOrDisallowedHost(hostname: string) {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return true;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) {
    const parts = host.split('.').map(Number);
    if (parts.some((part) => part > 255)) return true;
    const [a, b] = parts;
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127);
  }
  if (host.includes(':') && /^[0-9a-f:]+$/.test(host)) {
    return host === '::' || host === '::1' || host.startsWith('fe80:') || host.startsWith('fc') ||
      host.startsWith('fd') || host.startsWith('::ffff:127.') || host.startsWith('::ffff:10.') ||
      host.startsWith('::ffff:192.168.') || host.startsWith('::ffff:169.254.');
  }
  return false;
}

function buildUpstreamUrl(config: ProviderConfig, endpoint: string, query?: Record<string, string | number | boolean>) {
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

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const auth = await verifyAdminCaller(getHeader(req.headers.authorization));
    if (!auth.ok) return res.status(auth.status).json({ error: auth.error });
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({ error: 'Invalid provider fetch request' });
    }
    const body = req.body as Record<string, unknown>;
    const provider = body.provider;
    const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : '';
    const query = body.query;
    if (!PROVIDERS.includes(provider as ProviderName) || !endpoint || endpoint.length > 600) {
      return res.status(400).json({ error: 'Invalid provider fetch request' });
    }
    if (query !== undefined && (!query || typeof query !== 'object' || Array.isArray(query) ||
      Object.values(query).some((value) => !['string', 'number', 'boolean'].includes(typeof value)))) {
      return res.status(400).json({ error: 'Invalid provider query parameters' });
    }

    const providerName = provider as ProviderName;
    const config = resolveProviderConfig(providerName);
    if (!config) {
      return res.status(400).json({ error: `Provider "${providerName}" is not configured on the server.` });
    }
    let upstreamUrl: URL;
    try {
      upstreamUrl = buildUpstreamUrl(config, endpoint, query as Record<string, string | number | boolean> | undefined);
    } catch (error) {
      return res.status(400).json({ error: error instanceof Error ? error.message : 'Invalid provider endpoint URL' });
    }

    const upstreamResponse = await fetch(upstreamUrl, {
      headers: config.headers,
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
    const contentLength = Number(upstreamResponse.headers.get('content-length') || 0);
    if (contentLength > MAX_UPSTREAM_BYTES) {
      return res.status(413).json({ error: 'Upstream response exceeds 12 MB safety limit' });
    }
    const rawText = await upstreamResponse.text();
    if (rawText.length > MAX_UPSTREAM_BYTES) {
      return res.status(413).json({ error: 'Upstream response exceeds 12 MB safety limit' });
    }
    if (!upstreamResponse.ok) {
      const detail = rawText.replace(/\s+/g, ' ').trim().slice(0, 300);
      return res.status(502).json({
        error: `Upstream provider returned HTTP ${upstreamResponse.status}${detail ? `: ${detail}` : ''}`,
      });
    }
    let data: unknown;
    try {
      data = JSON.parse(rawText);
    } catch {
      return res.status(502).json({ error: 'Upstream provider did not return valid JSON' });
    }
    return res.status(200).json({ provider: providerName, data });
  } catch (error) {
    console.error('Provider fetch function failed', error);
    return res.status(500).json({
      error: error instanceof Error ? `Provider fetch function failed: ${error.message}` : 'Provider fetch function failed',
    });
  }
}
