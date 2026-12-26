import { ArrowRight, Download, FileSpreadsheet, RotateCcw } from 'lucide-react';
import { getCompetitionDisplayFormat, getDisplayCompetitionName } from '../../lib/resultsLeague';
import type { DownloaderStats, HistoryEntry } from '../../types/downloader';

interface DownloaderDashboardSectionProps {
  stats: DownloaderStats;
  history: HistoryEntry[];
  onGoToDownloader: () => void;
  onOpenHistoryItem: (entry: HistoryEntry) => void;
  onResetStats: () => void;
}

export function DownloaderDashboardSection({
  stats,
  history,
  onGoToDownloader,
  onOpenHistoryItem,
  onResetStats,
}: DownloaderDashboardSectionProps) {
  const recent = history.slice(0, 8);
  const successRate =
    stats.totalProcessed > 0
      ? `${Math.round((stats.successful / stats.totalProcessed) * 100)}%`
      : '—';

  const metrics = [
    { label: 'Total matches processed', value: stats.totalProcessed, hint: `Success rate ${successRate}` },
    { label: 'Successful extractions', value: stats.successful, hint: 'Complete or partial data' },
    { label: 'Failed extractions', value: stats.failed, hint: 'Blocked, invalid, or empty' },
    { label: 'Scorecards downloaded', value: stats.totalDownloaded, hint: 'XLSX, CSV, and ZIP exports' },
  ];

  return (
    <div className="space-y-8">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-100 [text-wrap:balance]">
            Cricket Scorecard Downloader
          </h1>
          <p className="text-sm text-zinc-400 max-w-2xl">
            Extract structured match scorecards from Cricsheet, ESPNcricinfo, Cricbuzz, and compatible HTML pages into formatted Excel workbooks and CSV archives.
          </p>
        </div>

        <button
          type="button"
          onClick={onGoToDownloader}
          className="inline-flex items-center gap-2 rounded-lg bg-[#007AFF] hover:bg-[#0066D6] text-white px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>New Batch Download</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* KPI Strip — Hairline Grid without nested cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-white/[0.08] rounded-xl bg-[#131413] divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08]">
        {metrics.map((m) => (
          <div key={m.label} className="p-5 space-y-1.5">
            <div className="text-xs font-medium text-zinc-400">{m.label}</div>
            <div className="text-3xl font-semibold text-zinc-100 tracking-tight">
              {m.value}
            </div>
            <div className="text-xs text-zinc-500">{m.hint}</div>
          </div>
        ))}
      </div>

      {/* Supported Pipeline Overview */}
      <div className="border border-white/[0.08] rounded-xl bg-[#131413] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-zinc-100">Extraction pipeline</h2>
          <span className="text-xs text-zinc-500">
            Respects robots.txt · Zero fabricated fields
          </span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs text-zinc-300">
          <div className="space-y-1">
            <div className="text-zinc-500 ">01</div>
            <div className="font-medium text-zinc-100">Validate &amp; detect</div>
            <div className="text-zinc-400">Checks URL safety, duplicates, and picks the right adapter automatically.</div>
          </div>
          <div className="space-y-1">
            <div className="text-zinc-500 ">02</div>
            <div className="font-medium text-zinc-100">Extract politely</div>
            <div className="text-zinc-400">Supports Cricsheet JSON, ESPNcricinfo, Cricbuzz, and generic HTML tables.</div>
          </div>
          <div className="space-y-1">
            <div className="text-zinc-500 ">03</div>
            <div className="font-medium text-zinc-100">Normalize &amp; audit</div>
            <div className="text-zinc-400">Preserves unavailable values as null and reports extracted vs missing fields.</div>
          </div>
          <div className="space-y-1">
            <div className="text-zinc-500 ">04</div>
            <div className="font-medium text-zinc-100">Export XLSX &amp; CSV</div>
            <div className="text-zinc-400">Styled multi-sheet workbooks, per-match ZIPs, and 7 linked CSV datasets.</div>
          </div>
        </div>
      </div>

      {/* Recent Processing History */}
      <div className="border border-white/[0.08] rounded-xl bg-[#131413] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-zinc-100">Recent processing history</h2>
          {stats.totalProcessed > 0 && (
            <button
              type="button"
              onClick={onResetStats}
              className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset counters</span>
            </button>
          )}
        </div>

        {recent.length === 0 ? (
          <div className="px-5 py-12 text-center space-y-3">
            <FileSpreadsheet className="w-8 h-8 text-zinc-600 mx-auto" />
            <div className="text-sm font-medium text-zinc-200">No matches processed yet</div>
            <p className="text-xs text-zinc-500 max-w-md mx-auto">
              Paste public match URLs, import a TXT/CSV list, or upload Cricsheet JSON files in the Downloader tab to extract your first scorecard.
            </p>
            <button
              type="button"
              onClick={onGoToDownloader}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] hover:border-white/[0.22] bg-[#141916] px-4 py-2 text-xs font-medium text-zinc-100 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-zinc-100" />
              <span>Open Downloader</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] bg-[#121714] text-zinc-400">
                  <th className="py-2.5 px-5 font-medium">Match</th>
                  <th className="py-2.5 px-3 font-medium">Source</th>
                  <th className="py-2.5 px-3 font-medium">Format</th>
                  <th className="py-2.5 px-3 font-medium text-right">Innings</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-5 font-medium text-right">Processed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {recent.map((entry) => (
                  <tr
                    key={entry.id}
                    onClick={() => entry.scorecard && onOpenHistoryItem(entry)}
                    className={`${
                      entry.scorecard ? 'cursor-pointer hover:bg-white/[0.03]' : ''
                    } transition-colors`}
                  >
                    <td className="py-2.5 px-5 font-medium text-zinc-100 max-w-xs truncate">
                      {getDisplayCompetitionName(entry.title)}
                    </td>
                    <td className="py-2.5 px-3 text-zinc-400 capitalize">
                      {entry.source.replace('_', ' ')}
                    </td>
                    <td className="py-2.5 px-3 text-zinc-400">
                      {getCompetitionDisplayFormat(
                        entry.format || '—',
                        entry.scorecard?.match.competition || entry.title
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right text-zinc-300 ">
                      {entry.inningsCount}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={
                          entry.validationStatus === 'complete'
                            ? 'text-[#4CC38A]'
                            : entry.validationStatus === 'partial'
                            ? 'text-zinc-300'
                            : 'text-[#E98A8E]'
                        }
                      >
                        {entry.validationStatus === 'complete'
                          ? 'Complete'
                          : entry.validationStatus === 'partial'
                          ? 'Partial'
                          : 'Failed'}
                      </span>
                    </td>
                    <td className="py-2.5 px-5 text-right font-mono text-zinc-500 whitespace-nowrap">
                      {new Date(entry.processedAt).toLocaleString()}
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
