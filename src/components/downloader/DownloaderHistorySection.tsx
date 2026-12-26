import { useMemo, useState } from 'react';
import { Download, Search, Trash2 } from 'lucide-react';
import { getCompetitionDisplayFormat, getDisplayCompetitionName } from '../../lib/resultsLeague';
import type { HistoryEntry } from '../../types/downloader';

interface DownloaderHistorySectionProps {
  history: HistoryEntry[];
  onOpenItem: (entry: HistoryEntry) => void;
  onDownloadItemXlsx: (entry: HistoryEntry) => Promise<void>;
  onDeleteItem: (id: string) => void;
  onClearHistory: () => void;
}

export function DownloaderHistorySection({
  history,
  onOpenItem,
  onDownloadItemXlsx,
  onDeleteItem,
  onClearHistory,
}: DownloaderHistorySectionProps) {
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return history.filter((item) => {
      if (sourceFilter !== 'all' && item.source !== sourceFilter) return false;
      if (statusFilter !== 'all' && item.validationStatus !== statusFilter) return false;
      if (
        q &&
        !item.title.toLowerCase().includes(q) &&
        !item.sourceUrl.toLowerCase().includes(q) &&
        !(item.format ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [history, search, sourceFilter, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">History</h1>
          <p className="text-sm text-zinc-400">
            Search previously extracted matches and re-download cached scorecard datasets.
          </p>
        </div>

        {history.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] hover:border-white/[0.22] px-3 py-1.5 text-xs text-zinc-300 cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear History</span>
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search match title, format, or URL…"
            className="w-full rounded-lg border border-white/[0.08] bg-[#131413] pl-9 pr-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#007AFF] focus:ring-1 focus:ring-[#007AFF]/30"
          />
        </div>

        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          className="rounded-lg border border-white/[0.08] bg-[#131413] px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-[#007AFF] focus:ring-1 focus:ring-[#007AFF]/30"
        >
          <option value="all">All sources</option>
          <option value="cricsheet">Cricsheet</option>
          <option value="espncricinfo">ESPNcricinfo</option>
          <option value="cricbuzz">Cricbuzz</option>
          <option value="generic_html">Generic HTML</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-white/[0.08] bg-[#131413] px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-[#007AFF] focus:ring-1 focus:ring-[#007AFF]/30"
        >
          <option value="all">All statuses</option>
          <option value="complete">Complete</option>
          <option value="partial">Partial</option>
          <option value="failed">Failed</option>
        </select>
      </div>

      {/* Table */}
      <div className="border border-white/[0.08] rounded-xl bg-[#131413] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-5 py-12 text-center text-xs text-zinc-500">
            {history.length === 0
              ? 'No history recorded yet. Extracted matches appear here automatically.'
              : 'No matches match your current filters.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] bg-[#121714] text-zinc-400">
                  <th className="py-2.5 px-5 font-medium">Match</th>
                  <th className="py-2.5 px-3 font-medium">Source</th>
                  <th className="py-2.5 px-3 font-medium">Date</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filtered.map((entry) => (
                  <tr key={entry.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 px-5 max-w-sm">
                      <div className="font-medium text-zinc-100 truncate">
                        {getDisplayCompetitionName(entry.title)}
                      </div>
                      <div className="text-[11px] text-zinc-500 truncate mt-0.5">
                        {getCompetitionDisplayFormat(
                          entry.format || 'Match',
                          entry.scorecard?.match.competition || entry.title
                        )}{' '}
                        · {entry.inningsCount} innings
                      </div>
                    </td>
                    <td className="py-3 px-3 text-zinc-300 capitalize whitespace-nowrap">
                      {entry.source.replace('_', ' ')}
                    </td>
                    <td className="py-3 px-3 font-mono text-zinc-400 whitespace-nowrap">
                      {entry.matchDate || '—'}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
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
                    <td className="py-3 px-5 text-right whitespace-nowrap space-x-3">
                      {entry.scorecard && (
                        <>
                          <button
                            type="button"
                            onClick={() => onOpenItem(entry)}
                            className="text-zinc-200 hover:text-white cursor-pointer"
                          >
                            View
                          </button>
                          <button
                            type="button"
                            onClick={() => onDownloadItemXlsx(entry)}
                            className="inline-flex items-center gap-1 text-zinc-100 hover:text-white cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            <span>XLSX</span>
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteItem(entry.id)}
                        className="text-zinc-500 hover:text-white cursor-pointer"
                        aria-label="Delete history item"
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
