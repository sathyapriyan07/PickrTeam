import { useEffect, useMemo, useState } from 'react';
import {
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  fetchMatchExportBundle,
  useMatches,
} from '../../hooks/useMatchQueries';
import { usePlayers, useTournaments } from '../../hooks/useQueries';
import { CRICKET_FORMATS } from '../../lib/constants';
import {
  getCompetitionDisplayFormat,
  getDisplayCompetitionName,
  getMatchDisplayFormat,
} from '../../lib/resultsLeague';
import {
  buildDatasetRowsForKind,
  exportDatasetCsv,
  exportDatasetJson,
  exportWorkbookXlsx,
  filterColumns,
  type ExportBundleInput,
  type ExportDatasetKind,
} from '../../lib/matchExporter';
import type { CricketFormat } from '../../types/database';

const EXPORT_KIND_OPTIONS: Array<{
  value: ExportDatasetKind;
  label: string;
}> = [
  { value: 'tournament_scorecards', label: 'Tournament Scorecards' },
  { value: 'series_scorecards', label: 'Series Scorecards' },
  { value: 'season_scorecards', label: 'Season Scorecards' },
  { value: 'match_scorecards', label: 'Individual Match Scorecards' },
  { value: 'team_stats', label: 'Team Statistics' },
  { value: 'player_tournament_stats', label: 'Player Tournament Statistics' },
  { value: 'player_career_stats', label: 'Player Career Statistics' },
  { value: 'batting_leaderboard', label: 'Batting Leaderboard' },
  { value: 'bowling_leaderboard', label: 'Bowling Leaderboard' },
  { value: 'allrounder_leaderboard', label: 'All-Rounder Leaderboard' },
  { value: 'fielding_stats', label: 'Fielding Statistics' },
  { value: 'ball_by_ball', label: 'Ball-by-Ball Data' },
];

export function DataExporter() {
  const { data: allMatches = [] } = useMatches({});
  const { data: tournaments = [] } = useTournaments(false);
  const { data: players = [] } = usePlayers(undefined, false);

  const [datasetKind, setDatasetKind] = useState<ExportDatasetKind>('tournament_scorecards');
  const [tournamentId, setTournamentId] = useState('');
  const [seasonFilter, setSeasonFilter] = useState('');
  const [seriesFilter, setSeriesFilter] = useState('');
  const [formatFilter, setFormatFilter] = useState<CricketFormat | ''>('');
  const [careerFormat, setCareerFormat] = useState<CricketFormat>('T20');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [exportScopeMode, setExportScopeMode] = useState<'all' | 'selected'>('all');
  const [selectedMatchIds, setSelectedMatchIds] = useState<Set<string>>(new Set());
  const [includeBallByBall, setIncludeBallByBall] = useState(true);

  const [bundle, setBundle] = useState<ExportBundleInput | null>(null);
  const [isLoadingBundle, setIsLoadingBundle] = useState(false);
  const [progress, setProgress] = useState<{ pct: number; label: string } | null>(null);
  const [selectedColumns, setSelectedColumns] = useState<string[]>([]);

  const seasons = useMemo(() => {
    const s = new Set<string>();
    for (const m of allMatches) if (m.season) s.add(m.season);
    return [...s].sort().reverse();
  }, [allMatches]);

  const seriesList = useMemo(() => {
    const s = new Set<string>();
    for (const m of allMatches) if (m.series_name) s.add(m.series_name);
    return [...s].sort();
  }, [allMatches]);

  const filteredMatches = useMemo(() => {
    return allMatches.filter((m) => {
      if (tournamentId && m.tournament_id !== tournamentId) return false;
      if (seasonFilter && m.season !== seasonFilter) return false;
      if (seriesFilter && m.series_name !== seriesFilter) return false;
      if (formatFilter && m.format !== formatFilter) return false;
      if (dateFrom && m.match_date < dateFrom) return false;
      if (dateTo && m.match_date > dateTo) return false;
      return true;
    });
  }, [allMatches, tournamentId, seasonFilter, seriesFilter, formatFilter, dateFrom, dateTo]);

  const matchesToExport = useMemo(() => {
    if (exportScopeMode === 'selected') {
      return filteredMatches.filter((m) => selectedMatchIds.has(m.id));
    }
    return filteredMatches;
  }, [filteredMatches, exportScopeMode, selectedMatchIds]);

  const refreshBundle = async () => {
    setIsLoadingBundle(true);
    try {
      const next = await fetchMatchExportBundle({
        matches: matchesToExport,
        players,
        includeDeliveries: includeBallByBall || datasetKind === 'ball_by_ball',
        careerFormat,
      });
      setBundle(next);
    } finally {
      setIsLoadingBundle(false);
    }
  };

  useEffect(() => {
    refreshBundle();
  }, [matchesToExport, players.length, includeBallByBall, datasetKind, careerFormat]);

  const rawRows = useMemo(() => {
    if (!bundle) return [];
    return buildDatasetRowsForKind(datasetKind, bundle);
  }, [bundle, datasetKind]);

  const availableColumns = useMemo(() => {
    if (rawRows.length === 0) return [];
    return Object.keys(rawRows[0]);
  }, [rawRows]);

  useEffect(() => {
    setSelectedColumns(availableColumns);
  }, [datasetKind, availableColumns.join('|')]);

  const filteredPreviewRows = useMemo(() => {
    return filterColumns(rawRows, selectedColumns);
  }, [rawRows, selectedColumns]);

  const handleDownloadMultiSheetWorkbook = async () => {
    if (!bundle) return;
    setProgress({ pct: 5, label: 'Generating 9-sheet Excel workbook…' });
    try {
      await exportWorkbookXlsx(
        bundle,
        `team11squad_export_${new Date().toISOString().slice(0, 10)}.xlsx`,
        (pct, label) => setProgress({ pct, label })
      );
    } finally {
      setTimeout(() => setProgress(null), 1200);
    }
  };

  const handleDownloadSingleDatasetCsv = () => {
    exportDatasetCsv(
      filteredPreviewRows,
      `team11squad_${datasetKind}_${new Date().toISOString().slice(0, 10)}.csv`
    );
  };

  const handleDownloadSingleDatasetXlsx = () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(
      filteredPreviewRows.length > 0 ? filteredPreviewRows : [{ notice: 'No rows' }]
    );
    XLSX.utils.book_append_sheet(wb, ws, 'Export');
    XLSX.writeFile(
      wb,
      `team11squad_${datasetKind}_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };

  const handleDownloadJson = () => {
    exportDatasetJson(
      filteredPreviewRows,
      `team11squad_${datasetKind}_${new Date().toISOString().slice(0, 10)}.json`
    );
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="apple-card rounded-3xl bg-white p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-semibold text-[#1D1D1F]">
            Data Exporter
          </div>
          <h2 className="font-display text-2xl font-semibold text-[#1D1D1F]">
            Excel, CSV &amp; JSON Scorecard Exporter
          </h2>
          <p className="text-xs text-[#6E6E73] mt-0.5">
            Generate structured 9-worksheet Excel workbooks or column-filtered CSV/JSON datasets across matches, teams, players, leaderboards, and ball-by-ball records.
          </p>
        </div>

        <button
          type="button"
          onClick={refreshBundle}
          disabled={isLoadingBundle}
          className="apple-btn-secondary rounded-xl px-4 py-2 text-xs inline-flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh Data</span>
        </button>
      </div>

      {/* Filters & Dataset Selection */}
      <div className="apple-card rounded-3xl bg-white p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-[#6E6E73] mb-1">
              Dataset / Leaderboard View
            </label>
            <select
              value={datasetKind}
              onChange={(e) => setDatasetKind(e.target.value as ExportDatasetKind)}
              className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3 py-2 text-[#1D1D1F] font-medium"
            >
              {EXPORT_KIND_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-[#6E6E73] mb-1">
              Tournament
            </label>
            <select
              value={tournamentId}
              onChange={(e) => setTournamentId(e.target.value)}
              className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3 py-2 text-[#1D1D1F]"
            >
              <option value="">All Tournaments</option>
              {tournaments.map((t) => (
                <option key={t.id} value={t.id}>
                  {getDisplayCompetitionName(t.name)} (
                  {t.season || getCompetitionDisplayFormat(t.format, t.name)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-[#6E6E73] mb-1">Season</label>
            <select
              value={seasonFilter}
              onChange={(e) => setSeasonFilter(e.target.value)}
              className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3 py-2 text-[#1D1D1F]"
            >
              <option value="">All Seasons</option>
              {seasons.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-[#6E6E73] mb-1">
              Series
            </label>
            <select
              value={seriesFilter}
              onChange={(e) => setSeriesFilter(e.target.value)}
              className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3 py-2 text-[#1D1D1F]"
            >
              <option value="">All Series</option>
              {seriesList.map((sr) => (
                <option key={sr} value={sr}>
                  {sr}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-[#6E6E73] mb-1">Format</label>
            <select
              value={formatFilter}
              onChange={(e) => setFormatFilter(e.target.value as CricketFormat | '')}
              className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3 py-2 text-[#1D1D1F]"
            >
              <option value="">All Formats</option>
              {CRICKET_FORMATS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-[#6E6E73] mb-1">
              Date From
            </label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3 py-2 text-[#1D1D1F]"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#6E6E73] mb-1">Date To</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3 py-2 text-[#1D1D1F]"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#6E6E73] mb-1">
              Match Scope
            </label>
            <select
              value={exportScopeMode}
              onChange={(e) =>
                setExportScopeMode(e.target.value as 'all' | 'selected')
              }
              className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3 py-2 text-[#1D1D1F]"
            >
              <option value="all">
                All Filtered Matches ({filteredMatches.length})
              </option>
              <option value="selected">
                Selected Matches Only ({selectedMatchIds.size})
              </option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
          <label className="inline-flex items-center gap-2 font-medium text-[#1D1D1F]">
            <input
              type="checkbox"
              checked={includeBallByBall}
              onChange={(e) => setIncludeBallByBall(e.target.checked)}
            />
            <span>Include Ball-by-Ball worksheet in multi-sheet XLSX (when available)</span>
          </label>

          {datasetKind === 'player_career_stats' && (
            <div className="inline-flex items-center gap-2">
              <span className="text-[#6E6E73]">Career Format:</span>
              <select
                value={careerFormat}
                onChange={(e) => setCareerFormat(e.target.value as CricketFormat)}
                className="rounded-lg border border-black/10 bg-[#F5F5F7] px-2.5 py-1 text-xs"
              >
                {CRICKET_FORMATS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Selected Matches Checklist */}
        {exportScopeMode === 'selected' && (
          <div className="border border-black/[0.06] rounded-2xl p-3 max-h-48 overflow-y-auto space-y-1.5 text-xs">
            <div className="flex items-center justify-between pb-1 border-b border-black/[0.05]">
              <span className="font-semibold text-[#6E6E73]">
                Pick Specific Matches
              </span>
              <button
                type="button"
                onClick={() =>
                  setSelectedMatchIds(new Set(filteredMatches.map((m) => m.id)))
                }
                className="text-[#1D1D1F] font-semibold"
              >
                Select All ({filteredMatches.length})
              </button>
            </div>
            {filteredMatches.map((m) => (
              <label key={m.id} className="flex items-center gap-2 py-0.5">
                <input
                  type="checkbox"
                  checked={selectedMatchIds.has(m.id)}
                  onChange={(e) => {
                    const next = new Set(selectedMatchIds);
                    if (e.target.checked) next.add(m.id);
                    else next.delete(m.id);
                    setSelectedMatchIds(next);
                  }}
                />
                <span className="font-medium text-[#1D1D1F]">{m.title}</span>
                <span className="text-[#6E6E73] ">
                  ({m.match_date} · {getMatchDisplayFormat(m)})
                </span>
              </label>
            ))}
          </div>
        )}
      </div>

      {/* Column Picker & Action Buttons */}
      <div className="apple-card rounded-3xl bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-semibold text-[#1D1D1F]">
            Columns ({selectedColumns.length} / {availableColumns.length})
          </h3>
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setSelectedColumns(availableColumns)}
              className="text-[#1D1D1F] font-semibold"
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setSelectedColumns([])}
              className="text-[#6E6E73] font-semibold"
            >
              Clear
            </button>
          </div>
        </div>

        {availableColumns.length > 0 && (
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            {availableColumns.map((col) => {
              const checked = selectedColumns.includes(col);
              return (
                <button
                  key={col}
                  type="button"
                  onClick={() =>
                    setSelectedColumns((prev) =>
                      prev.includes(col)
                        ? prev.filter((c) => c !== col)
                        : [...prev, col]
                    )
                  }
                  className={`px-2.5 py-1 rounded-lg border font-medium transition-colors cursor-pointer ${
                    checked
                      ? 'bg-[#EEF5FF] border-[#007AFF]/40 text-[#1D1D1F]'
                      : 'bg-[#F5F5F7] border-black/10 text-[#6E6E73]'
                  }`}
                >
                  {col}
                </button>
              );
            })}
          </div>
        )}

        {progress && (
          <div className="rounded-xl border border-black/[0.08] bg-[#F5F5F7] p-3 space-y-1.5 text-xs">
            <div className="flex justify-between font-medium text-[#1D1D1F]">
              <span>{progress.label}</span>
              <span className="">{progress.pct}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-black/10 overflow-hidden">
              <div
                className="h-full bg-[#007AFF] transition-colors"
                style={{ width: `${progress.pct}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5 pt-2">
          <button
            type="button"
            disabled={!bundle || isLoadingBundle}
            onClick={handleDownloadMultiSheetWorkbook}
            className="apple-btn-primary rounded-xl px-4 py-2.5 text-xs inline-flex items-center gap-2"
          >
            {isLoadingBundle ? (
              <Loader2 className="w-4 h-4" />
            ) : (
              <FileSpreadsheet className="w-4 h-4" />
            )}
            <span>Download Full 9-Sheet Workbook (.xlsx)</span>
          </button>

          <button
            type="button"
            disabled={filteredPreviewRows.length === 0}
            onClick={handleDownloadSingleDatasetCsv}
            className="apple-btn-secondary rounded-xl px-4 py-2.5 text-xs inline-flex items-center gap-1.5"
          >
            <FileText className="w-4 h-4" />
            <span>Export View (.csv)</span>
          </button>

          <button
            type="button"
            disabled={filteredPreviewRows.length === 0}
            onClick={handleDownloadSingleDatasetXlsx}
            className="apple-btn-secondary rounded-xl px-4 py-2.5 text-xs inline-flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            <span>Export View (.xlsx)</span>
          </button>

          <button
            type="button"
            disabled={filteredPreviewRows.length === 0}
            onClick={handleDownloadJson}
            className="apple-btn-secondary rounded-xl px-4 py-2.5 text-xs inline-flex items-center gap-1.5"
          >
            <FileJson className="w-4 h-4" />
            <span>Export View (.json)</span>
          </button>
        </div>
      </div>

      {/* Live Preview Table */}
      <div className="apple-card rounded-3xl bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-black/[0.06] flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-[#1D1D1F]">
            Export Preview
          </h3>
          <span className="text-xs text-[#6E6E73] ">
            Showing {Math.min(50, filteredPreviewRows.length)} of{' '}
            {filteredPreviewRows.length} rows
          </span>
        </div>

        {isLoadingBundle ? (
          <div className="p-8 text-center text-xs text-[#6E6E73]">
            Preparing export preview…
          </div>
        ) : filteredPreviewRows.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#6E6E73]">
            No rows match the selected filters and dataset.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-96">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F5F5F7] sticky top-0 border-b border-black/[0.06] text-[#6E6E73]">
                <tr>
                  {selectedColumns.map((col) => (
                    <th key={col} className="py-2.5 px-3 font-semibold whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05]">
                {filteredPreviewRows.slice(0, 50).map((row, idx) => (
                  <tr key={idx} className="hover:bg-[#F5F5F7]/40">
                    {selectedColumns.map((col) => (
                      <td
                        key={col}
                        className="py-2 px-3 whitespace-nowrap  text-[#1D1D1F]"
                      >
                        {String(row[col] ?? '')}
                      </td>
                    ))}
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
