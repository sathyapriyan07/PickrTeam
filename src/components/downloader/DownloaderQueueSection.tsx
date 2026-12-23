import { useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  FileJson,
  FileText,
  Play,
  Plus,
  RotateCcw,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { parseUrlsFromFile, parseUrlsFromText } from '../../lib/downloaderApi';
import type { QueueItem } from '../../types/downloader';

interface DownloaderQueueSectionProps {
  queue: QueueItem[];
  isRunning: boolean;
  concurrency: number;
  overallProgress: number;
  errorBanner: string | null;
  onDismissError: () => void;
  onAddUrls: (urls: string[]) => Promise<void>;
  onUploadScorecardFiles: (files: FileList) => Promise<void>;
  onRemoveItem: (id: string) => void;
  onClearQueue: () => void;
  onStartProcessing: () => void;
  onCancelProcessing: () => void;
  onRetryFailed: () => void;
  onOpenScorecard: (matchId: string) => void;
}

const STATUS_LABEL: Record<QueueItem['status'], string> = {
  pending: 'Pending',
  detecting: 'Detecting',
  extracting: 'Extracting',
  processing: 'Processing',
  completed: 'Completed',
  failed: 'Failed',
};

const STATUS_CLASS: Record<QueueItem['status'], string> = {
  pending: 'text-zinc-400',
  detecting: 'text-zinc-100',
  extracting: 'text-[#8ABEFF]',
  processing: 'text-[#8ABEFF]',
  completed: 'text-[#4CC38A]',
  failed: 'text-[#E98A8E]',
};

export function DownloaderQueueSection({
  queue,
  isRunning,
  concurrency,
  overallProgress,
  errorBanner,
  onDismissError,
  onAddUrls,
  onUploadScorecardFiles,
  onRemoveItem,
  onClearQueue,
  onStartProcessing,
  onCancelProcessing,
  onRetryFailed,
  onOpenScorecard,
}: DownloaderQueueSectionProps) {
  const [textInput, setTextInput] = useState('');
  const [adding, setAdding] = useState(false);
  const urlFileRef = useRef<HTMLInputElement>(null);
  const scorecardFileRef = useRef<HTMLInputElement>(null);

  const pendingCount = queue.filter((q) => q.status === 'pending').length;
  const failedCount = queue.filter((q) => q.status === 'failed').length;
  const completedCount = queue.filter((q) => q.status === 'completed').length;
  const duplicateCount = queue.filter((q) => q.isDuplicate).length;
  const hasBlockedItems = queue.some(
    (q) =>
      q.status === 'failed' &&
      q.error &&
      /HTTP 403|HTTP 401|robots\.txt/i.test(q.error)
  );

  const handleAddText = async () => {
    const urls = parseUrlsFromText(textInput);
    if (urls.length === 0) return;
    setAdding(true);
    try {
      await onAddUrls(urls);
      setTextInput('');
    } finally {
      setAdding(false);
    }
  };

  const handleUrlFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAdding(true);
    try {
      const urls = await parseUrlsFromFile(file);
      if (urls.length > 0) {
        await onAddUrls(urls);
      }
    } finally {
      setAdding(false);
    }
  };

  const handleScorecardFilesChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setAdding(true);
    try {
      await onUploadScorecardFiles(files);
    } finally {
      e.target.value = '';
      setAdding(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
            Batch URL Downloader
          </h1>
          <p className="text-sm text-zinc-400">
            Paste match URLs (one per line), import TXT/CSV lists, or upload Cricsheet JSON / saved HTML scorecard files.
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs text-zinc-400 ">
          <span className="font-mono">Concurrency {concurrency}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono">{queue.length} queued</span>
          {duplicateCount > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-zinc-100">{duplicateCount} duplicates flagged</span>
            </>
          )}
        </div>
      </div>

      {errorBanner && (
        <div className="border border-rose-500/30 bg-rose-950/30 rounded-xl px-4 py-3 text-xs text-zinc-200 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-zinc-100 shrink-0 mt-0.5" />
            <span>{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={onDismissError}
            className="text-zinc-200 hover:text-white cursor-pointer"
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* URL Input Workspace */}
      <div className="border border-white/[0.08] rounded-xl bg-[#131413] p-5 space-y-4">
        <label htmlFor="csd-url-input" className="block text-xs font-medium text-zinc-300">
          Match URLs (Cricsheet .json, ESPNcricinfo, Cricbuzz, or public HTML scorecard pages)
        </label>
        <textarea
          id="csd-url-input"
          value={textInput}
          onChange={(e) => setTextInput(e.target.value)}
          rows={5}
          placeholder={`https://cricsheet.org/downloads/match_id.json\nhttps://www.cricbuzz.com/live-cricket-scorecard/...\nhttps://www.espncricinfo.com/series/.../full-scorecard`}
          className="w-full rounded-lg border border-white/[0.08] bg-[#131413] px-3.5 py-2.5 text-xs font-mono text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-[#007AFF] focus:ring-1 focus:ring-[#007AFF]/40 resize-y"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={adding || !textInput.trim()}
              onClick={handleAddText}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#007AFF] hover:bg-[#0066D6] disabled:opacity-45 disabled:cursor-not-allowed text-white px-4 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{adding ? 'Detecting…' : 'Add URLs'}</span>
            </button>

            <input
              ref={urlFileRef}
              type="file"
              accept=".txt,.csv,text/plain,text/csv"
              onChange={handleUrlFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={adding}
              onClick={() => urlFileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] hover:border-white/[0.24] bg-[#141916] text-zinc-200 px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5 text-zinc-400" />
              <span>Import TXT / CSV</span>
            </button>

            <input
              ref={scorecardFileRef}
              type="file"
              accept=".json,.html,.htm,application/json,text/html"
              multiple
              onChange={handleScorecardFilesChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={adding}
              onClick={() => scorecardFileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] hover:border-white/[0.24] bg-[#141916] text-zinc-200 px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileJson className="w-3.5 h-3.5 text-zinc-100" />
              <span>Upload JSON / HTML Scorecards</span>
            </button>
          </div>

          <span className="text-[11px] text-zinc-500">
            Access-restricted sites may decline automated fetching; uploading official Cricsheet JSON always works offline.
          </span>
        </div>
      </div>

      {/* Processing Queue Controls & Live Progress */}
      <div className="border border-white/[0.08] rounded-xl bg-[#131413] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="font-semibold text-zinc-100">Processing queue</span>
            <span className="inline-flex items-center gap-2 font-mono">
              <span className="text-[#4CC38A]">{completedCount} completed</span>
              <span className="text-zinc-600">·</span>
              <span className="text-zinc-400">{pendingCount} pending</span>
              <span className="text-zinc-600">·</span>
              <span className="text-[#E98A8E]">{failedCount} failed</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isRunning ? (
              <button
                type="button"
                onClick={onCancelProcessing}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Square className="w-3 h-3" />
                <span>Cancel</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={pendingCount === 0}
                onClick={onStartProcessing}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#007AFF] hover:bg-[#0066D6] disabled:opacity-45 disabled:cursor-not-allowed text-white px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Start Processing</span>
              </button>
            )}

            {failedCount > 0 && !isRunning && (
              <button
                type="button"
                onClick={onRetryFailed}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] hover:border-white/[0.24] bg-[#141916] text-zinc-200 px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retry Failed</span>
              </button>
            )}

            {queue.length > 0 && !isRunning && (
              <button
                type="button"
                onClick={onClearQueue}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] hover:border-white/[0.2] text-zinc-400 hover:text-zinc-200 px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear All</span>
              </button>
            )}
          </div>
        </div>

        {/* Live Progress Bar */}
        {queue.length > 0 && (
          <div className="h-1 w-full bg-white/[0.06]">
            <div
              className="h-full bg-[#007AFF] transition-[width] duration-200"
              style={{ width: `${overallProgress}%` }}
            />
          </div>
        )}

        {hasBlockedItems && (
          <div className="px-5 py-3 border-b border-amber-500/20 bg-amber-950/20 text-[11px] text-zinc-300 flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong className="font-semibold text-zinc-200">Why HTTP 403 happens:</strong>{' '}
              ESPNcricinfo and Cricbuzz block direct server-side requests. This tool does not bypass site protections — instead, save the match page in your browser (Ctrl+S / Cmd+S as HTML) and upload it, or use open JSON files from{' '}
              <a
                href="https://cricsheet.org/matches/"
                target="_blank"
                rel="noopener noreferrer"
                className="underline text-zinc-100 hover:text-white"
              >
                cricsheet.org/matches
              </a>
              .
            </span>
            <button
              type="button"
              disabled={adding}
              onClick={() => scorecardFileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/30 bg-amber-500/10 hover:bg-amber-500/20 text-zinc-200 px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileJson className="w-3 h-3" />
              <span>Upload Saved HTML / JSON</span>
            </button>
          </div>
        )}

        {queue.length === 0 ? (
          <div className="px-5 py-12 text-center text-xs text-zinc-500">
            Queue is empty. Add URLs above or upload scorecard JSON/HTML files to begin.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] bg-[#121714] text-zinc-400">
                  <th className="py-2.5 px-5 font-medium">Match / URL</th>
                  <th className="py-2.5 px-3 font-medium">Source</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-3 font-medium text-right">Progress</th>
                  <th className="py-2.5 px-5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {queue.map((item) => (
                  <tr key={item.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="py-3 px-5 max-w-md">
                      <div className={`font-medium text-zinc-100 truncate ${item.detectedMatch ? '' : 'font-mono'}`}>
                        {item.detectedMatch || item.url}
                      </div>
                      {item.detectedMatch && (
                        <div className="text-[11px] font-mono text-zinc-500 truncate mt-0.5">
                          {item.url}
                        </div>
                      )}
                      {item.isDuplicate && (
                        <div className="text-[11px] text-zinc-100 mt-0.5">
                          Duplicate URL detected
                        </div>
                      )}
                      {item.error && (
                        <div className="text-[11px] text-zinc-100 mt-1 break-words">
                          {item.error}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-zinc-300 whitespace-nowrap">
                      {item.sourceLabel}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className={`font-medium ${STATUS_CLASS[item.status]}`}>
                        {STATUS_LABEL[item.status]}
                      </span>
                      {item.scorecard?.validation.status === 'partial' && (
                        <span className="text-zinc-300 ml-1.5">(partial)</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-zinc-400 whitespace-nowrap">
                      {item.progress}%
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap space-x-2">
                      {item.scorecard && (
                        <button
                          type="button"
                          onClick={() => onOpenScorecard(item.scorecard!.match.match_id)}
                          className="text-zinc-100 hover:text-white font-medium cursor-pointer"
                        >
                          Inspect
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isRunning && item.status === 'extracting'}
                        onClick={() => onRemoveItem(item.id)}
                        className="text-zinc-500 hover:text-white disabled:opacity-40 cursor-pointer"
                        aria-label="Remove item"
                      >
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
