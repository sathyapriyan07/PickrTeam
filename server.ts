import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { z } from 'zod';
import { registerDownloaderRoutes } from './server/downloader/routes.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const MAX_UPSTREAM_BYTES = 12 * 1024 * 1024; // 12 MB ceiling
const DEFAULT_CRICSHEET_BASE_URL = 'https://cricsheet.org/downloads/';

const providerRequestSchema = z.object({
  provider: z.enum(['cricsheet', 'cricapi', 'custom_provider', 'espncricinfo_authorized', 'cricbuzz_scraper']),
  endpoint: z.string().trim().min(1).max(600),
  query: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
});

function isPrivateOrDisallowedHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return true;
  }

  const ipVersion = net.isIP(host);
  if (ipVersion === 4) {
    const parts = host.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }

  if (ipVersion === 6) {
    if (
      host === '::' ||
      host === '::1' ||
      host.startsWith('fe80:') ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('::ffff:127.') ||
      host.startsWith('::ffff:10.') ||
      host.startsWith('::ffff:192.168.') ||
      host.startsWith('::ffff:169.254.')
    ) {
      return true;
    }
    return false;
  }

  return false;
}

function getSupabaseEnv(): { url: string; anonKey: string } | null {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

async function verifyAdminCaller(authHeader: string | undefined): Promise<{ ok: true; userId: string } | { ok: false; status: number; error: string }> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Missing Bearer authorization token' };
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    return { ok: false, status: 401, error: 'Invalid Bearer authorization token' };
  }

  const sbEnv = getSupabaseEnv();
  if (!sbEnv) {
    return { ok: false, status: 503, error: 'Server Supabase credentials are not configured' };
  }

  try {
    const userRes = await fetch(`${sbEnv.url}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: sbEnv.anonKey,
        Authorization: `Bearer ${token}`,
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!userRes.ok) {
      return { ok: false, status: 401, error: 'Authentication failed or expired session' };
    }

    const userJson = (await userRes.json()) as { id?: string };
    if (!userJson?.id) {
      return { ok: false, status: 401, error: 'Unable to resolve authenticated user' };
    }

    const profileRes = await fetch(
      `${sbEnv.url}/rest/v1/profiles?id=eq.${encodeURIComponent(userJson.id)}&select=role`,
      {
        method: 'GET',
        headers: {
          apikey: sbEnv.anonKey,
          Authorization: `Bearer ${token}`,
        },
        signal: AbortSignal.timeout(8000),
      }
    );

    if (!profileRes.ok) {
      return { ok: false, status: 403, error: 'Unable to verify admin profile role' };
    }

    const rows = (await profileRes.json()) as Array<{ role?: string }>;
    if (!Array.isArray(rows) || rows[0]?.role !== 'admin') {
      return { ok: false, status: 403, error: 'Admin privileges required for provider requests' };
    }

    return { ok: true, userId: userJson.id };
  } catch {
    return { ok: false, status: 502, error: 'Failed to verify authentication with Supabase' };
  }
}

interface ProviderConfig {
  baseUrl: string;
  headers: Record<string, string>;
  queryKeyName?: string;
  queryKeyValue?: string;
  allowFullUrlHosts?: string[];
}

function resolveProviderConfig(provider: z.infer<typeof providerRequestSchema>['provider']): ProviderConfig | null {
  if (provider === 'cricsheet') {
    const rawBase = (process.env.CRICSHEET_BASE_URL || DEFAULT_CRICSHEET_BASE_URL).trim();
    const baseUrl = rawBase || DEFAULT_CRICSHEET_BASE_URL;
    return {
      baseUrl,
      headers: { Accept: 'application/json' },
      allowFullUrlHosts: ['cricsheet.org', 'www.cricsheet.org'],
    };
  }

  if (provider === 'espncricinfo_authorized') {
    const baseUrl = (process.env.ESPNCRICINFO_AUTHORIZED_BASE_URL || '').trim().replace(/\/+$/, '');
    const token = (process.env.ESPNCRICINFO_AUTHORIZED_TOKEN || '').trim();
    if (!baseUrl || !token) return null;
    const headers: Record<string, string> = {
      Accept: 'application/json',
      Authorization: token.startsWith('Bearer ') ? token : `Bearer ${token}`,
    };
    return { baseUrl, headers };
  }

  if (provider === 'cricbuzz_scraper') {
    const baseUrl = (process.env.CRICBUZZ_SCRAPER_BASE_URL || 'https://cricbuzz-scraper.omkar.cloud').trim().replace(/\/+$/, '');
    const apiKey = (process.env.CRICBUZZ_SCRAPER_API_KEY || '').trim();
    return {
      baseUrl,
      headers: {
        Accept: 'application/json',
        ...(apiKey ? { 'API-Key': apiKey } : {}),
      },
    };
  }

  // cricapi or custom_provider (all env vars optional; only active when configured)
  const baseUrl = (process.env.CRICKET_PROVIDER_BASE_URL || '').trim().replace(/\/+$/, '');
  const apiKey = (process.env.CRICKET_PROVIDER_API_KEY || '').trim();
  const headerName = (process.env.CRICKET_PROVIDER_HEADER_NAME || '').trim();
  if (!baseUrl) return null;
  if (provider === 'cricapi' && !apiKey) return null;

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (apiKey && headerName) {
    headers[headerName] = apiKey;
  } else if (apiKey && provider === 'custom_provider') {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  return {
    baseUrl,
    headers,
    ...(provider === 'cricapi' && apiKey ? { queryKeyName: 'apikey', queryKeyValue: apiKey } : {}),
  };
}

function buildSafeUpstreamUrl(
  config: ProviderConfig,
  endpoint: string,
  query?: Record<string, string | number | boolean>
): URL {
  let targetUrl: URL;
  if (/^https?:\/\//i.test(endpoint)) {
    targetUrl = new URL(endpoint);
  } else {
    const baseWithSlash = config.baseUrl.endsWith('/') ? config.baseUrl : `${config.baseUrl}/`;
    const cleanRelative = endpoint.replace(/^\/+/, '');
    targetUrl = new URL(cleanRelative, baseWithSlash);
  }

  if (targetUrl.protocol !== 'https:') {
    throw new Error('Upstream provider URLs must use HTTPS');
  }
  if (targetUrl.username || targetUrl.password) {
    throw new Error('Credentials in upstream URL are not permitted');
  }
  if (isPrivateOrDisallowedHost(targetUrl.hostname)) {
    throw new Error('Disallowed upstream host');
  }

  const configuredOrigin = new URL(config.baseUrl).origin;
  const allowedHosts = new Set([new URL(config.baseUrl).hostname.toLowerCase(), ...(config.allowFullUrlHosts ?? [])]);
  if (targetUrl.origin !== configuredOrigin && !allowedHosts.has(targetUrl.hostname.toLowerCase())) {
    throw new Error('Requested URL does not match configured provider host');
  }

  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        targetUrl.searchParams.set(k, String(v));
      }
    }
  }

  if (config.queryKeyName && config.queryKeyValue && !targetUrl.searchParams.has(config.queryKeyName)) {
    targetUrl.searchParams.set(config.queryKeyName, config.queryKeyValue);
  }

  return targetUrl;
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  registerDownloaderRoutes(app);
  app.use(express.json({ limit: '5mb' }));

  // Health & Provider Configuration Status (Admin-gated, never leaks secrets)
  app.get('/api/providers/status', async (req, res) => {
    const auth = await verifyAdminCaller(req.headers.authorization);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const cricsheetBaseUrl = (
      process.env.CRICSHEET_BASE_URL || DEFAULT_CRICSHEET_BASE_URL
    ).trim();

    res.json({
      cricsheet: true,
      cricsheetBaseUrl,
      cricapi: Boolean(
        process.env.CRICKET_PROVIDER_BASE_URL?.trim() &&
          process.env.CRICKET_PROVIDER_API_KEY?.trim()
      ),
      custom_provider: Boolean(process.env.CRICKET_PROVIDER_BASE_URL?.trim()),
      espncricinfo_authorized: Boolean(
        process.env.ESPNCRICINFO_AUTHORIZED_BASE_URL?.trim() &&
          process.env.ESPNCRICINFO_AUTHORIZED_TOKEN?.trim()
      ),
      cricbuzz_scraper: Boolean(process.env.CRICBUZZ_SCRAPER_API_KEY?.trim() || process.env.CRICBUZZ_SCRAPER_BASE_URL?.trim()),
    });
  });

  // Safe Server-Side Cricket Data Provider Proxy
  app.post('/api/providers/fetch', async (req, res) => {
    const auth = await verifyAdminCaller(req.headers.authorization);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const parsed = providerRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid provider fetch request',
      });
      return;
    }

    const { provider, endpoint, query } = parsed.data;
    const config = resolveProviderConfig(provider);
    if (!config) {
      res.status(400).json({
        error: `Provider "${provider}" is not configured on the server. Set its environment variables first.`,
      });
      return;
    }

    let upstreamUrl: URL;
    try {
      upstreamUrl = buildSafeUpstreamUrl(config, endpoint, query);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid provider endpoint URL',
      });
      return;
    }

    try {
      const upstreamRes = await fetch(upstreamUrl.toString(), {
        method: 'GET',
        headers: config.headers,
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
      });

      const contentLength = Number(upstreamRes.headers.get('content-length') || 0);
      if (contentLength > MAX_UPSTREAM_BYTES) {
        res.status(413).json({ error: 'Upstream response exceeds 12 MB safety limit' });
        return;
      }

      const rawText = await upstreamRes.text();
      if (rawText.length > MAX_UPSTREAM_BYTES) {
        res.status(413).json({ error: 'Upstream response exceeds 12 MB safety limit' });
        return;
      }

      if (!upstreamRes.ok) {
        res.status(502).json({
          error: `Upstream provider returned HTTP ${upstreamRes.status}`,
        });
        return;
      }

      let data: unknown;
      try {
        data = JSON.parse(rawText);
      } catch {
        res.status(502).json({ error: 'Upstream provider did not return valid JSON' });
        return;
      }

      res.json({ provider, data });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Upstream provider request failed',
      });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`the20twenty server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
