import { useMemo, useState } from 'react';
import { Download, FileArchive, FileSpreadsheet, Info } from 'lucide-react';
import { ALL_CSV_DATASETS } from '../../lib/downloaderApi';
import { getCompetitionDisplayFormat, getDisplayCompetitionName } from '../../lib/resultsLeague';
import type { CsvDatasetKey, DownloaderSettings, ExtractedScorecard } from '../../types/downloader';

interface DownloaderResultsSectionProps {
  scorecards: ExtractedScorecard[];
  selectedMatchId: string | null;
  settings: DownloaderSettings;
  onSelectMatch: (matchId: string) => void;
  onDownloadSingleXlsx: (sc: ExtractedScorecard) => Promise<void>;
  onDownloadBulkXlsx: (mode: 'combined' | 'separate_sheets') => Promise<void>;
  onDownloadPerMatchXlsxZip: () => Promise<void>;
  onDownloadCsv: (dataset: CsvDatasetKey, single?: ExtractedScorecard) => Promise<void>;
  onDownloadCsvZip: (single?: ExtractedScorecard) => Promise<void>;
  onGoToDownloader: () => void;
}

export function DownloaderResultsSection({
  scorecards,
  selectedMatchId,
  settings,
  onSelectMatch,
  onDownloadSingleXlsx,
  onDownloadBulkXlsx,
  onDownloadPerMatchXlsxZip,
  onDownloadCsv,
  onDownloadCsvZip,
  onGoToDownloader,
}: DownloaderResultsSectionProps) {
  const [activeInningsIdx, setActiveInningsIdx] = useState(0);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [showAudit, setShowAudit] = useState(false);

  const activeScorecard = useMemo(() => {
    if (scorecards.length === 0) return null;
    return scorecards.find((s) => s.match.match_id === selectedMatchId) ?? scorecards[0];
  }, [scorecards, selectedMatchId]);

  const activeInnings = useMemo(() => {
    if (!activeScorecard || activeScorecard.innings.length === 0) return null;
    return activeScorecard.innings[activeInningsIdx] ?? activeScorecard.innings[0];
  }, [activeScorecard, activeInningsIdx]);

  const runExport = async (key: string, fn: () => Promise<void>) => {
    setExportError(null);
    setBusyAction(key);
    try {
      await fn();
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setBusyAction(null);
    }
  };

  if (scorecards.length === 0 || !activeScorecard) {
    return (
      <div className="border border-white/[0.08] rounded-xl bg-[#131413] px-6 py-16 text-center space-y-3">
        <FileSpreadsheet className="w-8 h-8 text-zinc-600 mx-auto" />
        <h2 className="text-base font-semibold text-zinc-100">No extracted scorecards yet</h2>
        <p className="text-xs text-zinc-400 max-w-md mx-auto">
          Process URLs or upload Cricsheet JSON / HTML scorecards in the Downloader tab to preview and export Excel and CSV datasets.
        </p>
        <button
          type="button"
          onClick={onGoToDownloader}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#007AFF] hover:bg-[#0066D6] text-white px-4 py-2 text-xs font-semibold transition-colors cursor-pointer"
        >
          <span>Go to Downloader</span>
        </button>
      </div>
    );
  }

  const m = activeScorecard.match;
  const innBatting = activeInnings
    ? activeScorecard.batting.filter((b) => b.innings_id === activeInnings.innings_id)
    : [];
  const innBowling = activeInnings
    ? activeScorecard.bowling.filter((bw) => bw.innings_id === activeInnings.innings_id)
    : [];
  const innExtras = activeInnings
    ? activeScorecard.extras.find((e) => e.innings_id === activeInnings.innings_id) ?? null
    : null;
  const innFow = activeInnings
    ? activeScorecard.fall_of_wickets.filter((f) => f.innings_id === activeInnings.innings_id)
    : [];
  const innPartnerships = activeInnings
    ? activeScorecard.partnerships.filter((p) => p.innings_id === activeInnings.innings_id)
    : [];

  return (
    <div className="space-y-6">
      {/* Header + Bulk Export Bar */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
            Extracted Scorecards
          </h1>
          <p className="text-xs text-zinc-400 ">
            {scorecards.length} {scorecards.length === 1 ? 'match' : 'matches'} ready for preview and export
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => runExport('bulk-xlsx', () => onDownloadBulkXlsx('combined'))}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#007AFF] hover:bg-[#0066D6] disabled:opacity-45 text-white px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>{busyAction === 'bulk-xlsx' ? 'Generating…' : 'Bulk XLSX (Combined)'}</span>
          </button>

          {scorecards.length > 1 && (
            <>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => runExport('sep-xlsx', () => onDownloadBulkXlsx('separate_sheets'))}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] hover:border-white/[0.24] bg-[#141916] text-zinc-200 px-3 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>XLSX (Sheet/Match)</span>
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => runExport('zip-xlsx', () => onDownloadPerMatchXlsxZip())}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] hover:border-white/[0.24] bg-[#141916] text-zinc-200 px-3 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileArchive className="w-3.5 h-3.5 text-zinc-400" />
                <span>XLSX ZIP</span>
              </button>
            </>
          )}

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => runExport('csv-zip', () => onDownloadCsvZip())}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] hover:border-white/[0.24] bg-[#141916] text-zinc-200 px-3 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-zinc-100" />
            <span>
              {busyAction === 'csv-zip'
                ? 'Archiving…'
                : `All CSVs ZIP (${settings.csvDatasets.length})`}
            </span>
          </button>
        </div>
      </div>

      {exportError && (
        <div className="border border-rose-500/30 bg-rose-950/30 rounded-xl px-4 py-3 text-xs text-zinc-200">
          {exportError}
        </div>
      )}

      {/* Match Switcher */}
      {scorecards.length > 1 && (
        <div className="flex overflow-x-auto gap-1.5 pb-1">
          {scorecards.map((sc) => {
            const active = sc.match.match_id === activeScorecard.match.match_id;
            return (
              <button
                key={sc.match.match_id}
                type="button"
                onClick={() => {
                  onSelectMatch(sc.match.match_id);
                  setActiveInningsIdx(0);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#007AFF]/15 text-[#B9D7FF] border border-[#007AFF]/30'
                    : 'bg-[#131413] text-zinc-400 border border-white/[0.08] hover:text-zinc-200'
                }`}
              >
                {sc.match.match_title || sc.match.match_id}
              </button>
            );
          })}
        </div>
      )}

      {/* Selected Match Metadata */}
      <div className="border border-white/[0.08] rounded-xl bg-[#131413] p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
              <span className="capitalize">{m.source_name.replace('_', ' ')}</span>
              {m.match_format && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{getCompetitionDisplayFormat(m.match_format, m.competition)}</span>
                </>
              )}
              {m.competition && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{getDisplayCompetitionName(m.competition)}</span>
                </>
              )}
              {m.season && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="">{m.season}</span>
                </>
              )}
            </div>
            <h2 className="text-xl font-semibold text-zinc-100">
              {m.match_title || m.match_id}
            </h2>
            {m.result_description && (
              <p className="text-sm font-medium text-zinc-100">{m.result_description}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowAudit((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] hover:border-white/[0.2] bg-[#141916] px-3 py-1.5 text-xs text-zinc-300 cursor-pointer whitespace-nowrap"
            >
              <Info className="w-3.5 h-3.5" />
              <span>
                {activeScorecard.validation.extracted_fields.length}/
                {activeScorecard.validation.extracted_fields.length +
                  activeScorecard.validation.missing_fields.length}{' '}
                fields
              </span>
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                runExport('single-xlsx', () => onDownloadSingleXlsx(activeScorecard))
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] hover:border-white/[0.24] bg-[#141916] px-3 py-1.5 text-xs font-medium text-zinc-100 cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-zinc-100" />
              <span>Download XLSX</span>
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                runExport('single-csv-zip', () => onDownloadCsvZip(activeScorecard))
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] hover:border-white/[0.24] bg-[#141916] px-3 py-1.5 text-xs font-medium text-zinc-100 cursor-pointer whitespace-nowrap"
            >
              <FileArchive className="w-3.5 h-3.5 text-zinc-400" />
              <span>CSV ZIP</span>
            </button>
          </div>
        </div>

        {/* Metadata Key-Value Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-5 gap-y-3 text-xs">
          {[
            ['Date', m.match_date],
            ['Venue', m.venue],
            ['City / Country', [m.city, m.country].filter(Boolean).join(', ') || null],
            [
              'Toss',
              m.toss_winner
                ? `${m.toss_winner}${m.toss_decision ? ` (${m.toss_decision})` : ''}`
                : null,
            ],
            ['Player of Match', m.player_of_match],
            ['Winner', m.match_winner],
            ['Umpires', m.umpires],
            ['Match Referee', m.match_referee],
            ['Match ID', m.match_id],
            ['Validation', activeScorecard.validation.status],
          ].map(([label, val]) => (
            <div key={String(label)} className="space-y-0.5 min-w-0">
              <div className="text-[11px] text-zinc-500">{label}</div>
              <div className={`text-zinc-200 font-medium truncate ${label === 'Match ID' ? 'font-mono' : ''} ${
                label === 'Validation' && val === 'complete'
                  ? 'text-[#4CC38A]'
                  : label === 'Validation' && val === 'failed'
                  ? 'text-[#E98A8E]'
                  : ''
              }`}>
                {val || '—'}
              </div>
            </div>
          ))}
        </div>

        {/* Optional Extraction Audit Drawer */}
        {showAudit && (
          <div className="border-t border-white/[0.08] pt-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1">
              <div className="font-medium text-zinc-100">
                Extracted fields ({activeScorecard.validation.extracted_fields.length})
              </div>
              <div className="text-zinc-400 leading-relaxed">
                {activeScorecard.validation.extracted_fields.join(', ') || 'None'}
              </div>
            </div>
            <div className="space-y-1">
              <div className="font-medium text-zinc-100">
                Missing / unavailable ({activeScorecard.validation.missing_fields.length})
              </div>
              <div className="text-zinc-400 leading-relaxed">
                {activeScorecard.validation.missing_fields.join(', ') || 'None'}
              </div>
            </div>
            {activeScorecard.validation.warnings.length > 0 && (
              <div className="md:col-span-2 text-zinc-200">
                Notes: {activeScorecard.validation.warnings.join(' · ')}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Individual CSV quick links */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
        <span className="text-zinc-500">Download CSV table:</span>
        {ALL_CSV_DATASETS.map((ds) => (
          <button
            key={ds.key}
            type="button"
            disabled={busyAction !== null}
            onClick={() => runExport(`csv-${ds.key}`, () => onDownloadCsv(ds.key, activeScorecard))}
            className="text-zinc-300 hover:text-white underline-offset-4 hover:underline transition-colors cursor-pointer whitespace-nowrap"
          >
            {ds.label}
          </button>
        ))}
      </div>

      {/* Innings Tabs */}
      {activeScorecard.innings.length > 0 && activeInnings && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {activeScorecard.innings.map((inn, idx) => {
              const isSelected = inn.innings_id === activeInnings.innings_id;
              return (
                <button
                  key={inn.innings_id}
                  type="button"
                  onClick={() => setActiveInningsIdx(idx)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isSelected
                      ? 'bg-[#007AFF] text-white'
                      : 'bg-[#131413] border border-white/[0.08] text-zinc-300 hover:border-white/[0.2]'
                  }`}
                >
                  <span>
                    {inn.super_over ? 'Super Over' : `Innings ${inn.innings_number}`}
                    {inn.team_name ? ` · ${inn.team_name}` : ''}
                  </span>
                  {inn.total_runs !== null && (
                    <span className="ml-2 opacity-90 ">
                      {inn.total_runs}/{inn.wickets ?? 0}
                      {inn.declared ? 'd' : ''}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Batting Scorecard */}
          <div className="border border-white/[0.08] rounded-xl bg-[#131413] overflow-hidden">
            <div className="px-5 py-3 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-zinc-100">
                {activeInnings.team_name || `Innings ${activeInnings.innings_number}`} Batting
              </h3>
              <span className="text-xs text-zinc-300 ">
                {activeInnings.total_runs ?? '—'}/{activeInnings.wickets ?? '—'} ({activeInnings.overs ?? '—'} ov
                {activeInnings.run_rate !== null ? ` · RR ${activeInnings.run_rate.toFixed(2)}` : ''})
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] bg-[#121714] text-zinc-400">
                    <th className="py-2.5 px-5 font-medium">Batter</th>
                    <th className="py-2.5 px-3 font-medium">Dismissal</th>
                    <th className="py-2.5 px-3 font-medium text-right">R</th>
                    <th className="py-2.5 px-3 font-medium text-right">B</th>
                    <th className="py-2.5 px-3 font-medium text-right">4s</th>
                    <th className="py-2.5 px-3 font-medium text-right">6s</th>
                    <th className="py-2.5 px-5 font-medium text-right">SR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {innBatting.map((b, i) => (
                    <tr key={`${b.batter_name}-${i}`} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 px-5 font-medium text-zinc-100 whitespace-nowrap">
                        {b.batter_name}
                        {b.is_not_out ? <span className="text-zinc-100 ml-0.5">*</span> : null}
                      </td>
                      <td className="py-2.5 px-3 text-zinc-400">
                        {b.dismissal_description || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-zinc-100 ">
                        {b.runs ?? '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right text-zinc-400 ">
                        {b.balls_faced ?? '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right text-zinc-400 ">
                        {b.fours ?? '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right text-zinc-400 ">
                        {b.sixes ?? '—'}
                      </td>
                      <td className="py-2.5 px-5 text-right text-zinc-300 ">
                        {b.strike_rate !== null ? b.strike_rate.toFixed(2) : '—'}
                      </td>
                    </tr>
                  ))}
                  {innExtras && (
                    <tr className="bg-[#111613]">
                      <td className="py-2.5 px-5 font-medium text-zinc-200">Extras</td>
                      <td className="py-2.5 px-3 text-zinc-400 " colSpan={5}>
                        {innExtras.raw_text ||
                          `b ${innExtras.byes ?? '—'}, lb ${innExtras.leg_byes ?? '—'}, w ${
                            innExtras.wides ?? '—'
                          }, nb ${innExtras.no_balls ?? '—'}, p ${innExtras.penalty_runs ?? '—'}`}
                      </td>
                      <td className="py-2.5 px-5 text-right font-semibold text-zinc-100 ">
                        {innExtras.total_extras ?? '—'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Bowling Scorecard */}
          <div className="border border-white/[0.08] rounded-xl bg-[#131413] overflow-hidden">
            <div className="px-5 py-3 border-b border-white/[0.08]">
              <h3 className="text-sm font-semibold text-zinc-100">
                {activeInnings.bowling_team || 'Bowling'}
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] bg-[#121714] text-zinc-400">
                    <th className="py-2.5 px-5 font-medium">Bowler</th>
                    <th className="py-2.5 px-3 font-medium text-right">O</th>
                    <th className="py-2.5 px-3 font-medium text-right">M</th>
                    <th className="py-2.5 px-3 font-medium text-right">R</th>
                    <th className="py-2.5 px-3 font-medium text-right">W</th>
                    <th className="py-2.5 px-3 font-medium text-right">Econ</th>
                    <th className="py-2.5 px-3 font-medium text-right">WD</th>
                    <th className="py-2.5 px-5 font-medium text-right">NB</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {innBowling.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-6 px-5 text-center text-zinc-500">
                        Bowling scorecard unavailable for this innings.
                      </td>
                    </tr>
                  ) : (
                    innBowling.map((bw, i) => (
                      <tr key={`${bw.bowler_name}-${i}`} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 px-5 font-medium text-zinc-100 whitespace-nowrap">
                          {bw.bowler_name}
                        </td>
                        <td className="py-2.5 px-3 text-right text-zinc-300 ">
                          {bw.overs ?? '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right text-zinc-400 ">
                          {bw.maidens ?? '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right text-zinc-300 ">
                          {bw.runs_conceded ?? '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-zinc-100 ">
                          {bw.wickets ?? '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right text-zinc-300 ">
                          {bw.economy !== null ? bw.economy.toFixed(2) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right text-zinc-400 ">
                          {bw.wides ?? '—'}
                        </td>
                        <td className="py-2.5 px-5 text-right text-zinc-400 ">
                          {bw.no_balls ?? '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* FOW & Partnerships */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="border border-white/[0.08] rounded-xl bg-[#131413] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-zinc-100">Fall of wickets</h3>
              {innFow.length === 0 ? (
                <p className="text-xs text-zinc-500">Not recorded by source.</p>
              ) : (
                <div className="space-y-1.5 text-xs ">
                  {innFow.map((f, i) => (
                    <div
                      key={`${f.wicket_number}-${i}`}
                      className="flex items-center justify-between gap-2 border-b border-white/[0.05] pb-1.5 last:border-b-0 last:pb-0"
                    >
                      <span className="text-zinc-200">
                        <span className="font-semibold text-zinc-100 mr-1.5">
                          {f.score_at_dismissal ?? `Wkt ${f.wicket_number ?? i + 1}`}
                        </span>
                        <span className="text-zinc-400">{f.batter_name ?? '—'}</span>
                      </span>
                      <span className="text-zinc-500">{f.over_of_dismissal ?? '—'} ov</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="border border-white/[0.08] rounded-xl bg-[#131413] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-zinc-100">Partnerships</h3>
              {innPartnerships.length === 0 ? (
                <p className="text-xs text-zinc-500">Not recorded by source.</p>
              ) : (
                <div className="space-y-1.5 text-xs ">
                  {innPartnerships.map((p, i) => (
                    <div
                      key={`${p.wicket_number}-${i}`}
                      className="flex items-center justify-between gap-2 border-b border-white/[0.05] pb-1.5 last:border-b-0 last:pb-0"
                    >
                      <span className="text-zinc-300 truncate">
                        <span className="text-zinc-500 mr-1.5">Wkt {p.wicket_number ?? i + 1}</span>
                        {[p.batter_1, p.batter_2].filter(Boolean).join(' & ') || '—'}
                      </span>
                      <span className="text-zinc-100 font-medium whitespace-nowrap">
                        {p.runs ?? '—'} ({p.balls ?? '—'})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
