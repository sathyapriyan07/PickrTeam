import Papa from 'papaparse';
import type {
  CsvDatasetKey,
  DownloaderSettings,
  DownloaderStats,
  ExtractedScorecard,
  HistoryEntry,
  SourceAdapterInfo,
  SourceType,
  UrlDetectionResult,
} from '../types/downloader';

const HISTORY_KEY = 'csd_history_v1';
const SETTINGS_KEY = 'csd_settings_v1';
const STATS_KEY = 'csd_stats_v1';

export const ALL_CSV_DATASETS: Array<{ key: CsvDatasetKey; label: string; description: string }> = [
  { key: 'matches', label: 'matches.csv', description: 'Match metadata, teams, toss, result, officials' },
  { key: 'batting', label: 'batting.csv', description: 'Per-batter dismissals, runs, balls, 4s, 6s, SR' },
  { key: 'bowling', label: 'bowling.csv', description: 'Overs, maidens, runs, wickets, economy, extras' },
  { key: 'innings', label: 'innings.csv', description: 'Totals, wickets, overs, run rates, targets' },
  { key: 'extras', label: 'extras.csv', description: 'Byes, leg byes, wides, no-balls, penalties' },
  { key: 'fall_of_wickets', label: 'fall_of_wickets.csv', description: 'Wicket order, dismissed batter, score, over' },
  { key: 'partnerships', label: 'partnerships.csv', description: 'Wicket partnerships with runs and balls' },
];

export const DEFAULT_SETTINGS: DownloaderSettings = {
  defaultExportFormat: 'xlsx',
  excelBulkMode: 'combined',
  csvDatasets: ALL_CSV_DATASETS.map((d) => d.key),
  concurrency: 3,
};

export const DEFAULT_STATS: DownloaderStats = {
  totalProcessed: 0,
  successful: 0,
  failed: 0,
  totalDownloaded: 0,
};

export async function fetchSources(): Promise<SourceAdapterInfo[]> {
  const res = await fetch('/api/downloader/sources');
  if (!res.ok) throw new Error('Failed to load supported sources');
  const data = (await res.json()) as { sources: SourceAdapterInfo[] };
  return data.sources;
}

export async function detectUrls(urls: string[]): Promise<UrlDetectionResult[]> {
  const res = await fetch('/api/downloader/detect', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ urls }),
  });
  const data = (await res.json()) as { results?: UrlDetectionResult[]; error?: string };
  if (!res.ok || !data.results) {
    throw new Error(data.error || 'Source detection failed');
  }
  return data.results;
}

export async function extractScorecardFromUrl(
  url: string,
  signal?: AbortSignal
): Promise<ExtractedScorecard> {
  const res = await fetch('/api/downloader/extract', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
    signal,
  });
  const data = (await res.json()) as { scorecard?: ExtractedScorecard; error?: string };
  if (!res.ok || !data.scorecard) {
    throw new Error(data.error || `Extraction failed (HTTP ${res.status})`);
  }
  return data.scorecard;
}

export async function extractScorecardFromFile(params: {
  filename: string;
  content: string;
  sourceHint?: SourceType;
}): Promise<ExtractedScorecard> {
  const res = await fetch('/api/downloader/extract-content', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as { scorecard?: ExtractedScorecard; error?: string };
  if (!res.ok || !data.scorecard) {
    throw new Error(data.error || `File extraction failed (HTTP ${res.status})`);
  }
  return data.scorecard;
}

function triggerBlobDownload(blob: Blob, fallbackName: string, contentDisposition: string | null): void {
  let fileName = fallbackName;
  if (contentDisposition) {
    const match = contentDisposition.match(/filename="([^"]+)"/i);
    if (match?.[1]) fileName = match[1];
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function downloadXlsx(params: {
  scorecards: ExtractedScorecard[];
  mode: 'single' | 'combined' | 'separate_sheets';
  filename?: string;
}): Promise<void> {
  const res = await fetch('/api/downloader/export/xlsx', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Failed to export Excel workbook');
  }
  const blob = await res.blob();
  triggerBlobDownload(
    blob,
    `${params.filename || 'cricket_scorecards'}.xlsx`,
    res.headers.get('Content-Disposition')
  );
}

export async function downloadPerMatchXlsxZip(
  scorecards: ExtractedScorecard[],
  filename?: string
): Promise<void> {
  const res = await fetch('/api/downloader/export/xlsx-zip', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scorecards, filename }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Failed to export Excel ZIP archive');
  }
  const blob = await res.blob();
  triggerBlobDownload(
    blob,
    `${filename || 'cricket_scorecards_xlsx'}.zip`,
    res.headers.get('Content-Disposition')
  );
}

export async function downloadCsv(
  scorecards: ExtractedScorecard[],
  dataset: CsvDatasetKey,
  filename?: string
): Promise<void> {
  const res = await fetch('/api/downloader/export/csv', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scorecards, dataset, filename }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Failed to export ${dataset}.csv`);
  }
  const blob = await res.blob();
  triggerBlobDownload(
    blob,
    `${filename || dataset}.csv`,
    res.headers.get('Content-Disposition')
  );
}

export async function downloadCsvZip(
  scorecards: ExtractedScorecard[],
  datasets?: CsvDatasetKey[],
  filename?: string
): Promise<void> {
  const res = await fetch('/api/downloader/export/csv-zip', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scorecards, datasets, filename }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Failed to export CSV ZIP archive');
  }
  const blob = await res.blob();
  triggerBlobDownload(
    blob,
    `${filename || 'cricket_scorecards_csv'}.zip`,
    res.headers.get('Content-Disposition')
  );
}

export function parseUrlsFromText(text: string): string[] {
  return text
    .split(/[\r\n,;]+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));
}

export function parseUrlsFromFile(file: File): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the uploaded file.'));
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      if (file.name.toLowerCase().endsWith('.csv')) {
        const parsed = Papa.parse<string[]>(text, { skipEmptyLines: true });
        const urls: string[] = [];
        for (const row of parsed.data) {
          for (const cell of row) {
            const trimmed = String(cell ?? '').trim();
            if (/^https?:\/\//i.test(trimmed)) {
              urls.push(trimmed);
            }
          }
        }
        resolve(urls.length > 0 ? urls : parseUrlsFromText(text));
      } else {
        resolve(parseUrlsFromText(text));
      }
    };
    reader.readAsText(file);
  });
}

export function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveHistory(entries: HistoryEntry[]): void {
  try {
    // Cap history to 40 entries to respect localStorage quota
    localStorage.setItem(HISTORY_KEY, JSON.stringify(entries.slice(0, 40)));
  } catch {
    // If quota exceeded, strip bulky scorecard payloads from older items
    try {
      const slim = entries.slice(0, 40).map((item, idx) =>
        idx < 10 ? item : { ...item, scorecard: undefined }
      );
      localStorage.setItem(HISTORY_KEY, JSON.stringify(slim));
    } catch {
      // Ignore storage errors silently
    }
  }
}

export function loadSettings(): DownloaderSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<DownloaderSettings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: DownloaderSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

export function loadStats(): DownloaderStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return DEFAULT_STATS;
    return { ...DEFAULT_STATS, ...(JSON.parse(raw) as Partial<DownloaderStats>) };
  } catch {
    return DEFAULT_STATS;
  }
}

export function saveStats(stats: DownloaderStats): void {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage errors
  }
}
