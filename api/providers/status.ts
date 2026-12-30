interface ApiRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
}

interface ApiResponse {
  status(code: number): ApiResponse;
  json(body: unknown): void;
}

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
    if (profiles[0]?.role !== 'admin') return { ok: false, status: 403, error: 'Admin privileges required for provider requests' };
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      status: 502,
      error: error instanceof Error ? `Supabase verification failed: ${error.message}` : 'Supabase verification failed',
    };
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const auth = await verifyAdminCaller(getHeader(req.headers.authorization));
    if (!auth.ok) return res.status(auth.status).json({ error: auth.error });
    return res.status(200).json({
      cricsheet: true,
      cricsheetBaseUrl: (process.env.CRICSHEET_BASE_URL || 'https://cricsheet.org/downloads/').trim(),
      cricapi: Boolean(process.env.CRICKET_PROVIDER_BASE_URL?.trim() && process.env.CRICKET_PROVIDER_API_KEY?.trim()),
      custom_provider: Boolean(process.env.CRICKET_PROVIDER_BASE_URL?.trim()),
      espncricinfo_authorized: Boolean(
        process.env.ESPNCRICINFO_AUTHORIZED_BASE_URL?.trim() &&
        process.env.ESPNCRICINFO_AUTHORIZED_TOKEN?.trim()
      ),
      cricbuzz_scraper: Boolean(
        process.env.CRICBUZZ_SCRAPER_API_KEY?.trim() || process.env.CRICBUZZ_SCRAPER_BASE_URL?.trim()
      ),
    });
  } catch (error) {
    console.error('Provider status function failed', error);
    return res.status(500).json({ error: 'Provider status function failed to initialize.' });
  }
}
