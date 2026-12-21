import express, { type Express } from 'express';
import { z } from 'zod';
import {
  detectSourceAdapter,
  listSourceAdapters,
  runContentExtractionPipeline,
  runUrlExtractionPipeline,
} from './adapters/index.ts';
import {
  ALL_CSV_DATASETS,
  generateBulkXlsxBuffer,
  generateCsvDataset,
  generateCsvZipBuffer,
  generatePerMatchXlsxZipBuffer,
  generateSingleMatchXlsxBuffer,
  type CsvDatasetKey,
} from './exporters.ts';
import { sanitizeFilename } from './security.ts';
import type { ExtractedScorecard } from './types.ts';

const detectSchema = z.object({
  urls: z.array(z.string().trim().min(1).max(2048)).min(1).max(100),
});

const extractUrlSchema = z.object({
  url: z.string().trim().min(1).max(2048),
});

const extractContentSchema = z.object({
  filename: z.string().trim().min(1).max(200),
  content: z.string().min(1).max(8 * 1024 * 1024),
  sourceHint: z.enum(['espncricinfo', 'cricbuzz', 'cricsheet', 'generic_html']).optional(),
});

const exportPayloadSchema = z.object({
  scorecards: z.array(z.any()).min(1).max(100),
  mode: z.enum(['single', 'combined', 'separate_sheets']).optional(),
  filename: z.string().trim().max(120).optional(),
  datasets: z
    .array(
      z.enum([
        'matches',
        'batting',
        'bowling',
        'innings',
        'extras',
        'fall_of_wickets',
        'partnerships',
      ])
    )
    .optional(),
  dataset: z
    .enum([
      'matches',
      'batting',
      'bowling',
      'innings',
      'extras',
      'fall_of_wickets',
      'partnerships',
    ])
    .optional(),
});

function isExtractedScorecardLike(item: unknown): item is ExtractedScorecard {
  if (!item || typeof item !== 'object') return false;
  const obj = item as Record<string, unknown>;
  return (
    Boolean(obj.match) &&
    typeof obj.match === 'object' &&
    Array.isArray(obj.innings) &&
    Array.isArray(obj.batting) &&
    Array.isArray(obj.bowling) &&
    Array.isArray(obj.extras) &&
    Array.isArray(obj.fall_of_wickets) &&
    Array.isArray(obj.partnerships) &&
    Boolean(obj.validation)
  );
}

export function registerDownloaderRoutes(app: Express): void {
  const router = express.Router();
  router.use(express.json({ limit: '12mb' }));

  // 1. Supported adapters metadata
  router.get('/sources', (_req, res) => {
    res.json({ sources: listSourceAdapters() });
  });

  // 2. Validate & detect sources + duplicates for a batch of URLs
  router.post('/detect', (req, res) => {
    const parsed = detectSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid URL list' });
      return;
    }

    const seen = new Set<string>();
    const results = parsed.data.urls.map((rawUrl) => {
      const normalizedKey = rawUrl.trim().replace(/\/+$/, '').toLowerCase();
      const isDuplicate = seen.has(normalizedKey);
      seen.add(normalizedKey);

      try {
        const { url, adapter } = detectSourceAdapter(rawUrl);
        return {
          url: url.toString(),
          rawUrl,
          valid: true,
          duplicate: isDuplicate,
          source: adapter.id,
          sourceLabel: adapter.info.label,
          error: null,
        };
      } catch (err) {
        return {
          url: rawUrl,
          rawUrl,
          valid: false,
          duplicate: isDuplicate,
          source: null,
          sourceLabel: null,
          error: err instanceof Error ? err.message : 'Invalid URL',
        };
      }
    });

    res.json({ results });
  });

  // 3. Extract a single match scorecard from URL
  router.post('/extract', async (req, res) => {
    const parsed = extractUrlSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid URL' });
      return;
    }

    try {
      const scorecard = await runUrlExtractionPipeline(parsed.data.url);
      res.json({ scorecard });
    } catch (err) {
      res.status(422).json({
        error: err instanceof Error ? err.message : 'Unable to extract match scorecard',
      });
    }
  });

  // 4. Extract a single match scorecard from uploaded JSON / HTML content
  router.post('/extract-content', async (req, res) => {
    const parsed = extractContentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid file payload' });
      return;
    }

    try {
      const scorecard = await runContentExtractionPipeline(parsed.data);
      res.json({ scorecard });
    } catch (err) {
      res.status(422).json({
        error: err instanceof Error ? err.message : 'Unable to parse uploaded scorecard file',
      });
    }
  });

  // 5. Export XLSX (single match, combined workbook, or separate sheets per match)
  router.post('/export/xlsx', async (req, res) => {
    const parsed = exportPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid export request' });
      return;
    }
    const scorecards = parsed.data.scorecards.filter(isExtractedScorecardLike);
    if (scorecards.length === 0) {
      res.status(400).json({ error: 'No valid extracted scorecards supplied for export.' });
      return;
    }

    try {
      const mode = parsed.data.mode ?? (scorecards.length === 1 ? 'single' : 'combined');
      const buffer =
        mode === 'single' && scorecards.length === 1
          ? await generateSingleMatchXlsxBuffer(scorecards[0])
          : await generateBulkXlsxBuffer(
              scorecards,
              mode === 'separate_sheets' ? 'separate_sheets' : 'combined'
            );

      const fileName = `${sanitizeFilename(
        parsed.data.filename ||
          (scorecards.length === 1
            ? scorecards[0].match.match_title || scorecards[0].match.match_id
            : `cricket_scorecards_${scorecards.length}_matches`)
      )}.xlsx`;

      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.send(buffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to generate Excel workbook',
      });
    }
  });

  // 6. Export ZIP of individual .xlsx workbooks (one workbook per match)
  router.post('/export/xlsx-zip', async (req, res) => {
    const parsed = exportPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid export request' });
      return;
    }
    const scorecards = parsed.data.scorecards.filter(isExtractedScorecardLike);
    if (scorecards.length === 0) {
      res.status(400).json({ error: 'No valid extracted scorecards supplied for export.' });
      return;
    }

    try {
      const buffer = await generatePerMatchXlsxZipBuffer(scorecards);
      const fileName = `${sanitizeFilename(
        parsed.data.filename || `cricket_scorecards_xlsx_${scorecards.length}_matches`
      )}.zip`;
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.send(buffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to generate Excel ZIP archive',
      });
    }
  });

  // 7. Export single CSV dataset
  router.post('/export/csv', (req, res) => {
    const parsed = exportPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid export request' });
      return;
    }
    const scorecards = parsed.data.scorecards.filter(isExtractedScorecardLike);
    if (scorecards.length === 0) {
      res.status(400).json({ error: 'No valid extracted scorecards supplied for export.' });
      return;
    }

    const dataset: CsvDatasetKey = parsed.data.dataset ?? 'batting';
    const csv = generateCsvDataset(scorecards, dataset);
    const fileName = `${sanitizeFilename(parsed.data.filename || dataset)}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(csv);
  });

  // 8. Export all (or selected) CSV files inside a single ZIP archive
  router.post('/export/csv-zip', async (req, res) => {
    const parsed = exportPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid export request' });
      return;
    }
    const scorecards = parsed.data.scorecards.filter(isExtractedScorecardLike);
    if (scorecards.length === 0) {
      res.status(400).json({ error: 'No valid extracted scorecards supplied for export.' });
      return;
    }

    try {
      const datasets =
        parsed.data.datasets && parsed.data.datasets.length > 0
          ? parsed.data.datasets
          : ALL_CSV_DATASETS;
      const buffer = await generateCsvZipBuffer(scorecards, datasets);
      const fileName = `${sanitizeFilename(
        parsed.data.filename || `cricket_scorecards_csv_${scorecards.length}_matches`
      )}.zip`;
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.send(buffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to generate CSV ZIP archive',
      });
    }
  });

  app.use('/api/downloader', router);
}
