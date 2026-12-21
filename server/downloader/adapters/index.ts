import { normalizeScorecard } from '../normalizer.ts';
import { parseAndValidatePublicUrl } from '../security.ts';
import type { ExtractedScorecard, SourceAdapter, SourceAdapterInfo, SourceType } from '../types.ts';
import { cricbuzzAdapter } from './cricbuzz.ts';
import { cricsheetAdapter } from './cricsheet.ts';
import { espncricinfoAdapter } from './espncricinfo.ts';
import { genericHtmlAdapter } from './genericHtml.ts';

const ADAPTERS: SourceAdapter[] = [
  cricsheetAdapter,
  espncricinfoAdapter,
  cricbuzzAdapter,
  genericHtmlAdapter, // Must remain last as fallback
];

export function listSourceAdapters(): SourceAdapterInfo[] {
  return ADAPTERS.map((a) => a.info);
}

export function detectSourceAdapter(rawUrl: string): { url: URL; adapter: SourceAdapter } {
  const url = parseAndValidatePublicUrl(rawUrl);
  const adapter = ADAPTERS.find((a) => a.canHandle(url)) ?? genericHtmlAdapter;
  return { url, adapter };
}

export function getAdapterById(id: SourceType): SourceAdapter {
  return ADAPTERS.find((a) => a.id === id) ?? genericHtmlAdapter;
}

export async function runUrlExtractionPipeline(rawUrl: string): Promise<ExtractedScorecard> {
  const { url, adapter } = detectSourceAdapter(rawUrl);
  const rawResult = await adapter.extractFromUrl(url);
  return normalizeScorecard(rawResult);
}

export async function runContentExtractionPipeline(params: {
  sourceHint?: SourceType;
  content: string;
  filename: string;
}): Promise<ExtractedScorecard> {
  const lowerName = params.filename.toLowerCase();
  let inferred: SourceType | undefined = params.sourceHint;
  if (!inferred) {
    if (lowerName.endsWith('.json')) {
      inferred = 'cricsheet';
    } else if (
      params.content.includes('inningBatsmen') ||
      params.content.includes('espncricinfo.com') ||
      params.content.includes('cricinfo.com')
    ) {
      inferred = 'espncricinfo';
    } else if (
      params.content.includes('cb-scrd-itms') ||
      params.content.includes('cricbuzz.com')
    ) {
      inferred = 'cricbuzz';
    } else {
      inferred = 'generic_html';
    }
  }

  const adapter = getAdapterById(inferred);
  if (!adapter.extractFromContent) {
    throw new Error(`Adapter "${adapter.info.label}" does not support direct file content parsing.`);
  }

  const pseudoUrl = `upload://${params.filename}`;
  const rawResult = await adapter.extractFromContent(params.content, pseudoUrl);
  return normalizeScorecard(rawResult);
}
