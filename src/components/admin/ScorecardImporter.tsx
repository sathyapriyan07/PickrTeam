import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Globe,
  History,
  Link2,
  Loader2,
  Play,
  RefreshCw,
  ShieldCheck,
  Square,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  fetchFromProviderProxy,
  useBulkCreateMissingPlayersMutation,
  useExistingMatchKeys,
  useMatchImportJobs,
  usePlayerExternalIds,
  useProviderStatus,
  useRecalculatePlayerStatsMutation,
  useRunMatchImportJobMutation,
  type PlayerResolutionChoice,
  type RunImportJobResult,
} from '../../hooks/useMatchQueries';
import {
  useLeagues,
  usePlayers,
  useTeams,
  useTournaments,
  useUpsertPlayerMutation,
} from '../../hooks/useQueries';
import { CRICKET_FORMATS, ROLES_ORDER } from '../../lib/constants';
import {
  getCompetitionDisplayFormat,
  getDisplayCompetitionName,
  getMatchDisplayFormat,
} from '../../lib/resultsLeague';
import {
  buildMatchPlayerPlan,
  type PlayerIdentityResolutionRow,
} from '../../lib/playerMatcher';
import type { AggregationMode } from '../../lib/playerStatsEngine';
import {
  parseCricsheetJson,
  parseProviderScorecardPayload,
  parseSpreadsheetScorecards,
} from '../../lib/scorecardParsers';
import type {
  CricketFormat,
  ImportScope,
  MatchDataSource,
  NormalizedScorecardPayload,
  PlayerRole,
} from '../../types/database';

const IMPORT_SCOPES: Array<{ value: ImportScope; label: string }> = [
  { value: 'individual', label: 'Individual Match' },
  { value: 'selected', label: 'Selected Matches' },
  { value: 'tournament', label: 'Entire Tournament' },
  { value: 'season', label: 'Entire Season' },
  { value: 'bilateral_series', label: 'Bilateral Series' },
  { value: 'multi_tournament', label: 'Multiple Tournaments' },
];

const DATA_SOURCES: Array<{
  id: MatchDataSource;
  label: string;
  desc: string;
  kind: 'file' | 'provider';
  isDefaultFree?: boolean;
}> = [
  {
    id: 'cricsheet',
    label: 'Cricsheet JSON',
    desc: 'Default free source — upload JSON files or fetch via cricsheet.org/downloads/',
    kind: 'file',
    isDefaultFree: true,
  },
  {
    id: 'excel',
    label: 'Excel Workbook (.xlsx)',
    desc: 'Multi-sheet or flat scorecard spreadsheets via SheetJS (no API key needed)',
    kind: 'file',
  },
  {
    id: 'csv',
    label: 'CSV Scorecard (.csv)',
    desc: 'Flat scorecard CSV via PapaParse (no API key needed)',
    kind: 'file',
  },
  {
    id: 'cricapi',
    label: 'Configured Cricket API',
    desc: 'Fetch via server-side CRICKET_PROVIDER_BASE_URL proxy',
    kind: 'provider',
  },
  {
    id: 'custom_provider',
    label: 'Custom JSON Provider',
    desc: 'Normalized or custom external cricket feed via server proxy',
    kind: 'provider',
  },
  {
    id: 'espncricinfo_authorized',
    label: 'Authorized ESPNcricinfo Feed',
    desc: 'Permitted / authenticated server-side data integration only',
    kind: 'provider',
  },
];

export function ScorecardImporter() {
  const { data: leagues = [] } = useLeagues(false);
  const { data: teams = [] } = useTeams(undefined, false);
  const { data: tournaments = [] } = useTournaments(false);
  const { data: players = [] } = usePlayers(undefined, false);
  const { data: existingMatchKeys = [] } = useExistingMatchKeys(true);
  const { data: externalIds = [] } = usePlayerExternalIds(true);
  const { data: importJobs = [] } = useMatchImportJobs(true);
  const { data: providerStatus } = useProviderStatus(true);

  const runImport = useRunMatchImportJobMutation();
  const recalcStats = useRecalculatePlayerStatsMutation();
  const createPlayer = useUpsertPlayerMutation();
  const bulkCreateMissing = useBulkCreateMissingPlayersMutation();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [dataSource, setDataSource] = useState<MatchDataSource>('cricsheet');
  const [scope, setScope] = useState<ImportScope>('selected');
  const [leagueId, setLeagueId] = useState('');
  const [tournamentId, setTournamentId] = useState('');
  const [season, setSeason] = useState(String(new Date().getFullYear()));
  const [defaultFormat, setDefaultFormat] = useState<CricketFormat>('T20');

  const [providerEndpoint, setProviderEndpoint] = useState('');
  const [rawJsonInput, setRawJsonInput] = useState('');
  const [isFetchingSource, setIsFetchingSource] = useState(false);
  const [sourceError, setSourceError] = useState<string | null>(null);

  const [parsedMatches, setParsedMatches] = useState<NormalizedScorecardPayload[]>([]);
  const [selectedMatchKeys, setSelectedMatchKeys] = useState<Set<string>>(new Set());
  const [previewMatchIdx, setPreviewMatchIdx] = useState<number>(0);

  // Step 2 Match Selection filters
  const [matchYearFilter, setMatchYearFilter] = useState<string>('all');
  const [matchSearch, setMatchSearch] = useState<string>('');
  const [matchDupFilter, setMatchDupFilter] = useState<'all' | 'new' | 'existing'>('all');
  const [visibleMatchLimit, setVisibleMatchLimit] = useState<number>(200);

  // Player resolution map keyed by row.key
  const [manualResolutions, setManualResolutions] = useState<
    Record<string, string | null>
  >({});
  const [identityFilter, setIdentityFilter] = useState<'all' | 'review' | 'matched'>('all');

  // Create Player Inline Modal
  const [quickCreateTarget, setQuickCreateTarget] = useState<{
    rowKey: string;
    externalName: string;
  } | null>(null);
  const [quickRole, setQuickRole] = useState<PlayerRole>('BAT');
  const [quickNationality, setQuickNationality] = useState('India');
  const [quickOverseas, setQuickOverseas] = useState(false);

  // Execution options
  const [duplicatePolicy, setDuplicatePolicy] = useState<'skip' | 'update'>('update');
  const [autoCreateMissingPlayers, setAutoCreateMissingPlayers] = useState(true);
  const [defaultPlayerNationality, setDefaultPlayerNationality] = useState('Unknown');
  const [autoAggregate, setAutoAggregate] = useState(true);
  const [aggMode, setAggMode] = useState<AggregationMode>('preserve_manual');
  const [bulkCreateNotice, setBulkCreateNotice] = useState<string | null>(null);
  const [batchProgress, setBatchProgress] = useState<{
    processed: number;
    total: number;
    imported: number;
    updated: number;
    skipped: number;
    failed: number;
    currentTitle: string;
  } | null>(null);
  const [jobResult, setJobResult] = useState<RunImportJobResult | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const availableDataSources = useMemo(() => {
    return DATA_SOURCES.filter((src) => {
      if (src.kind === 'file') return true;
      return Boolean(providerStatus?.[src.id as keyof typeof providerStatus]);
    });
  }, [providerStatus]);

  useEffect(() => {
    const stillAvailable = availableDataSources.some((s) => s.id === dataSource);
    if (!stillAvailable) {
      setDataSource('cricsheet');
    }
  }, [availableDataSources, dataSource]);

  const existingDuplicateSet = useMemo(() => {
    return new Set(existingMatchKeys);
  }, [existingMatchKeys]);

  const selectedTournamentName = useMemo(
    () => tournaments.find((t) => t.id === tournamentId)?.name ?? '',
    [tournaments, tournamentId]
  );

  const selectedPayloads = useMemo(
    () =>
      parsedMatches.filter((m) =>
        selectedMatchKeys.has(`${m.data_source}::${m.external_match_id}`)
      ),
    [parsedMatches, selectedMatchKeys]
  );

  const identityPlan: PlayerIdentityResolutionRow[] = useMemo(() => {
    if (selectedPayloads.length === 0) return [];
    const basePlan = buildMatchPlayerPlan(
      selectedPayloads,
      players,
      externalIds,
      dataSource
    );
    return basePlan.map((row) => {
      if (row.key in manualResolutions) {
        return {
          ...row,
          matchedPlayerId: manualResolutions[row.key] ?? null,
        };
      }
      return row;
    });
  }, [selectedPayloads, players, externalIds, dataSource, manualResolutions]);

  const unresolvedIdentityCount = identityPlan.filter(
    (r) => !r.matchedPlayerId
  ).length;

  const filteredIdentityRows = useMemo(() => {
    if (identityFilter === 'review') {
      return identityPlan.filter((r) => !r.matchedPlayerId || r.status === 'ambiguous');
    }
    if (identityFilter === 'matched') {
      return identityPlan.filter((r) => Boolean(r.matchedPlayerId));
    }
    return identityPlan;
  }, [identityPlan, identityFilter]);

  const getMatchYear = (m: NormalizedScorecardPayload): string => {
    const dateMatch = (m.match_date ?? '').match(/^(\d{4})/);
    if (dateMatch) return dateMatch[1];
    const seasonMatch = (m.season ?? '').match(/(\d{4})/);
    return seasonMatch ? seasonMatch[1] : 'Unknown';
  };

  const availableMatchYears = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of parsedMatches) {
      const yr = getMatchYear(m);
      counts.set(yr, (counts.get(yr) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [parsedMatches]);

  const filteredMatches = useMemo(() => {
    const term = matchSearch.trim().toLowerCase();
    return parsedMatches
      .filter((m) => {
        if (matchYearFilter !== 'all' && getMatchYear(m) !== matchYearFilter) {
          return false;
        }
        const key = `${m.data_source}::${m.external_match_id}`;
        const isDup = existingDuplicateSet.has(key);
        if (matchDupFilter === 'new' && isDup) return false;
        if (matchDupFilter === 'existing' && !isDup) return false;
        if (term) {
          const hay = `${m.title} ${m.venue} ${m.season} ${m.external_match_id} ${m.home_team_name} ${m.away_team_name}`.toLowerCase();
          if (!hay.includes(term)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.match_date || '').localeCompare(a.match_date || ''));
  }, [parsedMatches, matchYearFilter, matchSearch, matchDupFilter, existingDuplicateSet]);

  const loadScorecardsIntoState = (cards: NormalizedScorecardPayload[]) => {
    setParsedMatches(cards);
    const keys = new Set(cards.map((c) => `${c.data_source}::${c.external_match_id}`));
    setSelectedMatchKeys(keys);
    setMatchYearFilter('all');
    setMatchSearch('');
    setMatchDupFilter('all');
    setVisibleMatchLimit(200);
    setManualResolutions({});
    setJobResult(null);
    setPreviewMatchIdx(0);
    if (cards.length > 0) setStep(2);
  };

  const handleFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setSourceError(null);
    setIsFetchingSource(true);
    try {
      const allCards: NormalizedScorecardPayload[] = [];
      const context = {
        dataSource,
        leagueId: leagueId || null,
        tournamentId: tournamentId || null,
        tournamentName: selectedTournamentName,
        defaultSeason: season,
        defaultFormat,
      };

      for (const file of Array.from(files)) {
        const lower = file.name.toLowerCase();
        if (lower.endsWith('.json')) {
          const text = await file.text();
          const json = JSON.parse(text);
          if (dataSource === 'cricsheet' || json?.info) {
            allCards.push(...parseCricsheetJson(json, context));
          } else {
            allCards.push(...parseProviderScorecardPayload(dataSource, json, context));
          }
        } else {
          const cards = await parseSpreadsheetScorecards(file, context);
          allCards.push(...cards);
        }
      }
      loadScorecardsIntoState(allCards);
    } catch (err) {
      setSourceError(
        err instanceof Error ? err.message : 'Failed to parse uploaded scorecard file(s)'
      );
    } finally {
      setIsFetchingSource(false);
    }
  };

  const handleParseRawJson = () => {
    if (!rawJsonInput.trim()) return;
    setSourceError(null);
    try {
      const parsed = JSON.parse(rawJsonInput);
      const context = {
        dataSource,
        leagueId: leagueId || null,
        tournamentId: tournamentId || null,
        tournamentName: selectedTournamentName,
        defaultSeason: season,
        defaultFormat,
      };
      const cards =
        dataSource === 'cricsheet' || parsed?.info
          ? parseCricsheetJson(parsed, context)
          : parseProviderScorecardPayload(dataSource, parsed, context);
      loadScorecardsIntoState(cards);
    } catch (err) {
      setSourceError(
        err instanceof Error ? err.message : 'Invalid scorecard JSON payload'
      );
    }
  };

  const handleFetchFromProvider = async () => {
    if (!providerEndpoint.trim()) {
      setSourceError('Enter a valid HTTPS endpoint or relative provider path.');
      return;
    }
    setSourceError(null);
    setIsFetchingSource(true);
    try {
      const proxyProvider =
        dataSource === 'cricapi' ||
        dataSource === 'custom_provider' ||
        dataSource === 'espncricinfo_authorized'
          ? dataSource
          : 'cricsheet';

      const payload = await fetchFromProviderProxy({
        provider: proxyProvider,
        endpoint: providerEndpoint.trim(),
      });
      const context = {
        dataSource,
        leagueId: leagueId || null,
        tournamentId: tournamentId || null,
        tournamentName: selectedTournamentName,
        defaultSeason: season,
        defaultFormat,
      };
      const cards = parseProviderScorecardPayload(dataSource, payload, context);
      loadScorecardsIntoState(cards);
    } catch (err) {
      setSourceError(
        err instanceof Error ? err.message : 'Unable to fetch scorecards from provider'
      );
    } finally {
      setIsFetchingSource(false);
    }
  };

  const handleDownloadSampleTemplate = () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        {
          external_match_id: 'SAMPLE_T20_001',
          match_date: '2026-04-12',
          format: 'T20',
          season: '2026',
          series_name: 'Premier T20',
          match_number: '1',
          title: 'CSK vs MI',
          home_team: 'CSK',
          away_team: 'MI',
          venue: 'Chepauk Stadium, Chennai',
          toss_winner: 'CSK',
          toss_decision: 'field',
          winning_team: 'CSK',
          match_result: 'CSK won by 5 wickets',
          player_of_match: 'Ruturaj Gaikwad',
          status: 'Completed',
        },
      ]),
      'Match Summary'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        {
          external_match_id: 'SAMPLE_T20_001',
          innings_number: 1,
          batting_team: 'MI',
          bowling_team: 'CSK',
          batting_position: 1,
          batter: 'Rohit Sharma',
          dismissal: 'c Jadeja b Pathirana',
          dismissal_kind: 'caught',
          bowler_name: 'Matheesha Pathirana',
          fielder_name: 'Ravindra Jadeja',
          runs: 64,
          balls: 39,
          fours: 7,
          sixes: 3,
        },
      ]),
      'Batting'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        {
          external_match_id: 'SAMPLE_T20_001',
          innings_number: 1,
          bowling_team: 'CSK',
          batting_team: 'MI',
          bowling_order: 1,
          bowler: 'Matheesha Pathirana',
          overs: '4.0',
          maidens: 0,
          runs_conceded: 26,
          wickets: 3,
          wides: 2,
          no_balls: 0,
        },
      ]),
      'Bowling'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        {
          external_match_id: 'SAMPLE_T20_001',
          innings_number: 1,
          batting_team: 'MI',
          innings_total: 178,
          overs: '20.0',
          byes: 1,
          leg_byes: 2,
          wides: 4,
          no_balls: 1,
          penalty: 0,
          total_extras: 8,
        },
      ]),
      'Extras'
    );
    XLSX.writeFile(wb, 'team11squad_scorecard_template.xlsx');
  };

  const handleQuickCreatePlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickCreateTarget) return;
    try {
      const createdId = await createPlayer.mutateAsync({
        name: quickCreateTarget.externalName,
        role: quickRole,
        nationality: quickNationality,
        is_overseas: quickOverseas,
        league_id: leagueId || null,
        team_id: null,
        team_ids: [],
        overall_rating: null,
        image_url: null,
        card_image_url: null,
        batting_style: null,
        bowling_style: null,
        t20_matches: 0,
        t20_innings: 0,
        t20_runs: 0,
        t20_not_outs: 0,
        t20_highest: '0',
        t20_avg: 0,
        t20_50s: 0,
        t20_100s: 0,
        t20_strike_rate: 0,
        t20_4s: 0,
        t20_6s: 0,
        t20_wickets: 0,
        t20_economy: 0,
        t20_bowling_avg: 0,
        t20_best_bowling: '0/0',
        is_active: true,
      });
      if (createdId) {
        setManualResolutions((prev) => ({
          ...prev,
          [quickCreateTarget.rowKey]: createdId,
        }));
      }
      setQuickCreateTarget(null);
    } catch (err) {
      setSourceError(err instanceof Error ? err.message : 'Unable to create player');
    }
  };

  const inferRoleHint = (rolesSeen: string[]): PlayerRole => {
    const hasBat = rolesSeen.includes('BAT');
    const hasBowl = rolesSeen.includes('BOWL');
    if (hasBat && hasBowl) return 'AR';
    if (hasBowl) return 'BOWL';
    return 'BAT';
  };

  const handleBulkCreateAllMissing = async () => {
    const missingRows = identityPlan.filter((r) => !r.matchedPlayerId);
    if (missingRows.length === 0) return;
    setSourceError(null);
    setBulkCreateNotice(null);
    try {
      const result = await bulkCreateMissing.mutateAsync({
        dataSource,
        leagueId: leagueId || null,
        defaultNationality: defaultPlayerNationality,
        teams,
        items: missingRows.map((r) => ({
          key: r.key,
          externalName: r.externalName,
          externalPlayerId: r.externalPlayerId,
          roleHint: inferRoleHint(r.rolesSeen),
          teamNames: r.teamNames,
        })),
      });
      setManualResolutions((prev) => ({
        ...prev,
        ...result.resolutions,
      }));
      setBulkCreateNotice(
        `Created ${result.created} new player${result.created === 1 ? '' : 's'} and linked ${result.linkedExisting} existing.`
      );
    } catch (err) {
      setSourceError(
        err instanceof Error ? err.message : 'Unable to auto-create missing players'
      );
    }
  };

  const executeImport = async (cardsToRun: NormalizedScorecardPayload[]) => {
    if (cardsToRun.length === 0) return;
    setSourceError(null);
    setJobResult(null);

    const controller = new AbortController();
    abortRef.current = controller;

    const resolutionsRecord: Record<string, PlayerResolutionChoice> = {};
    for (const row of identityPlan) {
      resolutionsRecord[row.key] = {
        playerId: row.matchedPlayerId,
        externalPlayerId: row.externalPlayerId,
        externalName: row.externalName,
        roleHint: inferRoleHint(row.rolesSeen),
        teamNames: row.teamNames,
      };
    }

    try {
      const result = await runImport.mutateAsync({
        jobName: `${dataSource.toUpperCase()} Import (${cardsToRun.length} matches)`,
        dataSource,
        scope,
        tournamentId: tournamentId || null,
        leagueId: leagueId || null,
        season,
        scorecards: cardsToRun,
        duplicatePolicy,
        autoCreateMissingPlayers,
        defaultPlayerNationality,
        playerResolutions: resolutionsRecord,
        teams,
        tournaments,
        batchSize: 5,
        signal: controller.signal,
        onProgress: (p) => setBatchProgress(p),
      });

      setJobResult(result);

      if (autoAggregate && (result.imported > 0 || result.updated > 0)) {
        const statsRes = await recalcStats.mutateAsync({
          mode: aggMode,
          onProgress: (message) =>
            setBatchProgress((prev) =>
              prev ? { ...prev, currentTitle: message } : null
            ),
        });
        setBulkCreateNotice(
          `Auto-calculated & updated player stats for ${statsRes.playersAffected} players across ${statsRes.completedMatchesCount} completed matches.`
        );
        setBatchProgress((prev) =>
          prev
            ? {
                ...prev,
                currentTitle: `Done — updated ${statsRes.playersAffected} players across ${statsRes.completedMatchesCount} matches.`,
              }
            : null
        );
      }
    } catch (err) {
      setSourceError(err instanceof Error ? err.message : 'Import job failed');
    } finally {
      abortRef.current = null;
    }
  };

  const previewCard = selectedPayloads[previewMatchIdx] ?? selectedPayloads[0] ?? null;

  return (
    <div className="space-y-3 sm:space-y-5">
      {/* Header + Stepper */}
      <div className="apple-card rounded-2xl sm:rounded-3xl bg-white p-3 sm:p-5 space-y-3 sm:space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold text-[#1D1D1F]">
              Bulk Scorecard Importer
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#1D1D1F]">
              Import Match Scorecards
            </h2>
          </div>

          <button
            type="button"
            onClick={handleDownloadSampleTemplate}
            className="apple-btn-secondary rounded-xl px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Excel Template</span>
          </button>
        </div>

        {/* 4-Step Nav */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2">
          {[
            { id: 1, label: '1. Source & Scope' },
            { id: 2, label: `2. Match Selection (${parsedMatches.length})` },
            { id: 3, label: `3. Player Identity (${identityPlan.length})` },
            { id: 4, label: '4. Preview & Import' },
          ].map((s) => (
            <button
              key={s.id}
              type="button"
              disabled={s.id > 1 && parsedMatches.length === 0}
              onClick={() => setStep(s.id as 1 | 2 | 3 | 4)}
              className={`rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2 text-[11px] sm:text-xs font-semibold text-left border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                step === s.id
                  ? 'bg-[#EEF5FF] border-[#007AFF]/40 text-[#1D1D1F]'
                  : 'bg-[#F5F5F7]/70 border-black/[0.06] text-[#6E6E73]'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {sourceError && (
        <div className="rounded-2xl bg-[#FEECEE] border border-[#B42318]/20 px-4 py-3 text-xs font-medium text-[#1D1D1F] flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {sourceError}
          </span>
          <button type="button" onClick={() => setSourceError(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* STEP 1: DATA SOURCE, COMPETITION & RETRIEVAL */}
      {step === 1 && (
        <div className="space-y-3 sm:space-y-4">
          <div className="apple-card rounded-2xl sm:rounded-3xl bg-white p-3 sm:p-5 space-y-3 sm:space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-lg font-semibold text-[#1D1D1F]">
                Select Data Source
              </h3>
              <span className="text-[11px] font-medium text-[#1D1D1F]">
                No external API key required for Cricsheet, Excel, or CSV
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 sm:gap-3">
              {availableDataSources.map((src) => {
                const active = dataSource === src.id;
                return (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => setDataSource(src.id)}
                    className={`rounded-2xl p-3 sm:p-4 text-left border transition-colors cursor-pointer space-y-1 sm:space-y-1.5 ${
                      active
                        ? 'border-[#007AFF] bg-[#EEF5FF]/50'
                        : 'border-black/[0.08] bg-[#F5F5F7]/50 hover:bg-[#F5F5F7]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-xs text-[#1D1D1F]">
                        {src.label}
                      </span>
                      {src.isDefaultFree ? (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#EAF8EE] text-[#1D1D1F]">
                          Default · Free
                        </span>
                      ) : src.kind === 'provider' ? (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#EAF8EE] text-[#1D1D1F]">
                          Configured
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-black/[0.06] text-[#6E6E73]">
                          File Upload
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#6E6E73]">{src.desc}</p>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 sm:gap-3 pt-1.5 sm:pt-2 text-xs">
              <div>
                <label className="block font-semibold text-[#6E6E73] mb-1">
                  Import Scope
                </label>
                <select
                  value={scope}
                  onChange={(e) => setScope(e.target.value as ImportScope)}
                  className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3 py-2 text-[#1D1D1F]"
                >
                  {IMPORT_SCOPES.map((sc) => (
                    <option key={sc.value} value={sc.value}>
                      {sc.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#6E6E73] mb-1">
                  League (optional)
                </label>
                <select
                  value={leagueId}
                  onChange={(e) => setLeagueId(e.target.value)}
                  className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3 py-2 text-[#1D1D1F]"
                >
                  <option value="">Auto / None</option>
                  {leagues.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code} · {l.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#6E6E73] mb-1">
                  Tournament (optional)
                </label>
                <select
                  value={tournamentId}
                  onChange={(e) => setTournamentId(e.target.value)}
                  className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3 py-2 text-[#1D1D1F]"
                >
                  <option value="">None / Unassigned</option>
                  {tournaments.map((t) => (
                    <option key={t.id} value={t.id}>
                      {getDisplayCompetitionName(t.name)} (
                      {t.season || getCompetitionDisplayFormat(t.format, t.name)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#6E6E73] mb-1">
                  Default Season
                </label>
                <input
                  type="text"
                  value={season}
                  onChange={(e) => setSeason(e.target.value)}
                  placeholder="2026"
                  className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3 py-2 text-[#1D1D1F]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#6E6E73] mb-1">
                  Fallback Format
                </label>
                <select
                  value={defaultFormat}
                  onChange={(e) => setDefaultFormat(e.target.value as CricketFormat)}
                  className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3 py-2 text-[#1D1D1F]"
                >
                  {CRICKET_FORMATS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Upload / Provider Fetch Box */}
          <div className="apple-card rounded-2xl sm:rounded-3xl bg-white p-3 sm:p-5 space-y-3 sm:space-y-4">
            <h3 className="font-display text-lg font-semibold text-[#1D1D1F]">
              Upload or Retrieve Scorecard Payloads
            </h3>

            {(dataSource === 'cricsheet' ||
              dataSource === 'excel' ||
              dataSource === 'csv') && (
              <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-black/15 bg-[#F5F5F7]/60 hover:bg-[#F5F5F7] p-8 cursor-pointer transition-colors text-center">
                {isFetchingSource ? (
                  <Loader2 className="w-7 h-7 text-[#1D1D1F] mb-2" />
                ) : dataSource === 'cricsheet' ? (
                  <Upload className="w-7 h-7 text-[#1D1D1F] mb-2" />
                ) : (
                  <FileSpreadsheet className="w-7 h-7 text-[#1D1D1F] mb-2" />
                )}
                <div className="text-sm font-semibold text-[#1D1D1F]">
                  {dataSource === 'cricsheet'
                    ? 'Select one or multiple Cricsheet JSON files'
                    : dataSource === 'excel'
                    ? 'Select Excel Scorecard Workbook (.xlsx / .xls)'
                    : 'Select CSV Scorecard File (.csv)'}
                </div>
                <div className="text-xs text-[#6E6E73] mt-1">
                  Multiple Cricsheet files are automatically batched together for identity mapping and upsert.
                </div>
                <input
                  type="file"
                  multiple={dataSource === 'cricsheet'}
                  accept={
                    dataSource === 'cricsheet'
                      ? '.json,application/json'
                      : dataSource === 'excel'
                      ? '.xlsx,.xls'
                      : '.csv,text/csv'
                  }
                  className="hidden"
                  onChange={(e) => handleFileUpload(e.target.files)}
                />
              </label>
            )}

            {/* Server-side Proxy Fetch (shown for Cricsheet and configured external APIs only) */}
            {(dataSource === 'cricsheet' ||
              Boolean(providerStatus?.[dataSource as keyof typeof providerStatus])) && (
              <div className="rounded-2xl border border-black/[0.06] bg-[#F5F5F7]/50 p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#1D1D1F]">
                  <Globe className="w-4 h-4 text-[#1D1D1F]" />
                  <span>
                    {dataSource === 'cricsheet'
                      ? 'Fetch Remote Cricsheet JSON (No API Key Required)'
                      : `Fetch via Authenticated Server Proxy (${dataSource})`}
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={providerEndpoint}
                    onChange={(e) => setProviderEndpoint(e.target.value)}
                    placeholder={
                      dataSource === 'cricsheet'
                        ? `${providerStatus?.cricsheetBaseUrl ?? 'https://cricsheet.org/downloads/'}... or relative JSON path`
                        : '/v1/match_scorecard?id=...'
                    }
                    className="flex-1 rounded-xl border border-black/10 bg-white px-3 py-2 text-xs text-[#1D1D1F]"
                  />
                  <button
                    type="button"
                    disabled={isFetchingSource}
                    onClick={handleFetchFromProvider}
                    className="apple-btn-primary rounded-xl px-4 py-2 text-xs inline-flex items-center justify-center gap-1.5"
                  >
                    {isFetchingSource ? (
                      <Loader2 className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    <span>Retrieve Matches</span>
                  </button>
                </div>
                <p className="text-[11px] text-[#6E6E73]">
                  {dataSource === 'cricsheet'
                    ? `Defaults to ${providerStatus?.cricsheetBaseUrl ?? 'https://cricsheet.org/downloads/'} via /api/providers/fetch with no external API key needed.`
                    : 'Requests run through /api/providers/fetch using server-side credentials.'}
                </p>
              </div>
            )}

            {/* Raw JSON Paste option (shown for JSON / Provider sources) */}
            {dataSource !== 'csv' && dataSource !== 'excel' && (
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#6E6E73]">
                  Or Paste Cricsheet / Match JSON Payload Directly
                </label>
                <textarea
                  rows={4}
                  value={rawJsonInput}
                  onChange={(e) => setRawJsonInput(e.target.value)}
                  placeholder='{"info": {"teams": [...], "dates": [...]}, "innings": [...]}'
                  className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] p-3 text-xs text-[#1D1D1F]"
                />
                <button
                  type="button"
                  disabled={!rawJsonInput.trim()}
                  onClick={handleParseRawJson}
                  className="apple-btn-secondary rounded-xl px-4 py-2 text-xs disabled:opacity-40"
                >
                  Parse JSON Payload
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* STEP 2: MATCH SELECTION TABLE */}
      {step === 2 && (
        <div className="apple-card rounded-2xl sm:rounded-3xl bg-white p-3 sm:p-5 space-y-3 sm:space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-semibold text-[#1D1D1F]">
                Select Matches to Import
              </h3>
              <p className="text-xs text-[#6E6E73] ">
                {selectedMatchKeys.size} of {parsedMatches.length} retrieved matches selected
                {filteredMatches.length !== parsedMatches.length
                  ? ` · Showing ${filteredMatches.length} matching filter`
                  : ''}
                .
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {filteredMatches.length !== parsedMatches.length && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedMatchKeys(
                      new Set(
                        filteredMatches.map(
                          (m) => `${m.data_source}::${m.external_match_id}`
                        )
                      )
                    )
                  }
                  className="apple-btn-secondary rounded-lg px-3 py-1.5 text-xs font-semibold text-[#1D1D1F]"
                >
                  Select Only Filtered ({filteredMatches.length})
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  setSelectedMatchKeys(
                    new Set(
                      parsedMatches.map(
                        (m) => `${m.data_source}::${m.external_match_id}`
                      )
                    )
                  )
                }
                className="apple-btn-secondary rounded-lg px-3 py-1.5 text-xs"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={() => setSelectedMatchKeys(new Set())}
                className="apple-btn-secondary rounded-lg px-3 py-1.5 text-xs"
              >
                Clear
              </button>
              <button
                type="button"
                disabled={selectedMatchKeys.size === 0}
                onClick={() => setStep(3)}
                className="apple-btn-primary rounded-xl px-4 py-1.5 text-xs disabled:opacity-40"
              >
                Continue to Player Identity
              </button>
            </div>
          </div>

          {/* Year / Search / Status Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            <select
              value={matchYearFilter}
              onChange={(e) => {
                const yr = e.target.value;
                setMatchYearFilter(yr);
                setVisibleMatchLimit(200);
                // When picking a specific year, automatically narrow the selection to that year
                if (yr !== 'all') {
                  const yearKeys = parsedMatches
                    .filter((m) => getMatchYear(m) === yr)
                    .map((m) => `${m.data_source}::${m.external_match_id}`);
                  setSelectedMatchKeys(new Set(yearKeys));
                }
              }}
              aria-label="Filter matches by year"
              className="rounded-xl border border-black/10 bg-[#F5F5F7] px-3 py-2 font-semibold text-[#1D1D1F]"
            >
              <option value="all">All Years ({parsedMatches.length})</option>
              {availableMatchYears.map(([yr, count]) => (
                <option key={yr} value={yr}>
                  {yr} ({count} matches)
                </option>
              ))}
            </select>

            <input
              type="text"
              value={matchSearch}
              onChange={(e) => {
                setMatchSearch(e.target.value);
                setVisibleMatchLimit(200);
              }}
              placeholder="Search team, venue, or match ID…"
              className="lg:col-span-2 rounded-xl border border-black/10 bg-[#F5F5F7] px-3 py-2 text-[#1D1D1F]"
            />

            <select
              value={matchDupFilter}
              onChange={(e) => {
                setMatchDupFilter(e.target.value as 'all' | 'new' | 'existing');
                setVisibleMatchLimit(200);
              }}
              aria-label="Filter matches by import status"
              className="rounded-xl border border-black/10 bg-[#F5F5F7] px-3 py-2 text-[#1D1D1F]"
            >
              <option value="all">All Statuses</option>
              <option value="new">New Matches Only</option>
              <option value="existing">Already Imported</option>
            </select>
          </div>

          <div className="overflow-x-auto border border-black/[0.06] rounded-2xl max-h-[520px] overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-[#F5F5F7] z-10 border-b border-black/[0.06]">
                <tr className="text-[#6E6E73]">
                  <th className="py-2.5 px-3 w-10">Pick</th>
                  <th className="py-2.5 px-3 font-semibold">Match &amp; Date</th>
                  <th className="py-2.5 px-3 font-semibold">Format / Ext ID</th>
                  <th className="py-2.5 px-3 font-semibold">Innings &amp; Result</th>
                  <th className="py-2.5 px-3 font-semibold">Duplicate Check</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05]">
                {filteredMatches.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#6E6E73]">
                      No matches match the current year or search filter.
                    </td>
                  </tr>
                ) : (
                  filteredMatches.slice(0, visibleMatchLimit).map((m) => {
                    const key = `${m.data_source}::${m.external_match_id}`;
                    const checked = selectedMatchKeys.has(key);
                    const isDup = existingDuplicateSet.has(key);
                    const totalDeliveries = m.innings.reduce(
                      (s, i) => s + i.deliveries.length,
                      0
                    );
                    return (
                      <tr key={key} className="hover:bg-[#F5F5F7]/40">
                        <td className="py-2.5 px-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const next = new Set(selectedMatchKeys);
                              if (e.target.checked) next.add(key);
                              else next.delete(key);
                              setSelectedMatchKeys(next);
                            }}
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-[#1D1D1F]">{m.title}</div>
                          <div className="text-[11px] text-[#6E6E73] ">
                            {m.match_date} {m.venue ? `· ${m.venue}` : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 ">
                          <div className="font-semibold text-[#1D1D1F]">
                            {getMatchDisplayFormat(m)} · {m.season}
                          </div>
                          <div className="text-[11px] text-[#6E6E73]">
                            {m.external_match_id}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="text-[#1D1D1F]">
                            {m.innings.length} innings
                            {totalDeliveries > 0 ? ` · ${totalDeliveries} balls` : ''}
                          </div>
                          <div className="text-[11px] text-[#6E6E73]">
                            {m.match_result || m.status}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          {isDup ? (
                            <span className="px-2 py-0.5 rounded bg-[#FFF7E6] text-[#1D1D1F] font-semibold">
                              Exists (Will {duplicatePolicy})
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-[#EAF8EE] text-[#1D1D1F] font-semibold">
                              New Match
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {filteredMatches.length > visibleMatchLimit && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleMatchLimit((limit) => limit + 200)}
                className="apple-btn-secondary rounded-xl px-4 py-1.5 text-xs"
              >
                Load next {Math.min(200, filteredMatches.length - visibleMatchLimit)} matches (
                {visibleMatchLimit} of {filteredMatches.length})
              </button>
            </div>
          )}
        </div>
      )}

      {/* STEP 3: PLAYER IDENTITY MATCHING */}
      {step === 3 && (
        <div className="apple-card rounded-2xl sm:rounded-3xl bg-white p-3 sm:p-5 space-y-3 sm:space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-semibold text-[#1D1D1F]">
                Player Identity Mapping
              </h3>
              <p className="text-xs text-[#6E6E73]">
                Existing players are matched and updated automatically by default. Unmatched players will be auto-created on import (or create them all now below).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-black/10 p-0.5 text-xs">
                {(['all', 'review', 'matched'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setIdentityFilter(f)}
                    className={`px-2.5 py-1 rounded-md font-semibold capitalize ${
                      identityFilter === f
                        ? 'bg-[#1D1D1F] text-white'
                        : 'text-[#6E6E73]'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
              {unresolvedIdentityCount > 0 && (
                <button
                  type="button"
                  disabled={bulkCreateMissing.isPending}
                  onClick={handleBulkCreateAllMissing}
                  className="apple-btn-secondary rounded-xl px-3.5 py-2 text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {bulkCreateMissing.isPending ? (
                    <Loader2 className="w-3.5 h-3.5" />
                  ) : (
                    <UserPlus className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {bulkCreateMissing.isPending
                      ? 'Creating All…'
                      : `Auto-Create Missing (${unresolvedIdentityCount})`}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setStep(4)}
                className="apple-btn-primary rounded-xl px-4 py-2 text-xs"
              >
                Preview &amp; Import
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-[#F5F5F7] px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-3">
            <span className="text-[#6E6E73] ">
              Total identities: <strong className="text-[#1D1D1F]">{identityPlan.length}</strong> ·{' '}
              Mapped: <strong className="text-[#1D1D1F]">{identityPlan.length - unresolvedIdentityCount}</strong> ·{' '}
              {autoCreateMissingPlayers ? (
                <>
                  Will Auto-Create: <strong className="text-[#1D1D1F]">{unresolvedIdentityCount}</strong>
                </>
              ) : (
                <>
                  Unmapped: <strong className="text-[#1D1D1F]">{unresolvedIdentityCount}</strong>
                </>
              )}
            </span>
            <label className="inline-flex items-center gap-2 font-medium text-[#1D1D1F] cursor-pointer">
              <input
                type="checkbox"
                checked={autoCreateMissingPlayers}
                onChange={(e) => setAutoCreateMissingPlayers(e.target.checked)}
              />
              <span>Auto-create missing players &amp; update existing by default</span>
            </label>
          </div>

          {bulkCreateNotice && (
            <div className="rounded-xl bg-[#EAF8EE] border border-[#157347]/20 px-4 py-2.5 text-xs font-medium text-[#1D1D1F] flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {bulkCreateNotice}
              </span>
              <button type="button" onClick={() => setBulkCreateNotice(null)}>
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="overflow-x-auto border border-black/[0.06] rounded-2xl max-h-[480px] overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-[#F5F5F7] z-10 border-b border-black/[0.06] text-[#6E6E73]">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">External Player</th>
                  <th className="py-2.5 px-3 font-semibold">Match Status</th>
                  <th className="py-2.5 px-3 font-semibold">the20twenty Player</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Quick Create</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05]">
                {filteredIdentityRows.map((row) => (
                  <tr key={row.key} className="hover:bg-[#F5F5F7]/40">
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-[#1D1D1F]">
                        {row.externalName}
                      </div>
                      <div className="text-[11px] text-[#6E6E73] ">
                        ID: {row.externalPlayerId}
                        {row.teamNames.length > 0 ? ` · ${row.teamNames.join(', ')}` : ''}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      {row.matchedPlayerId ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#EAF8EE] text-[#1D1D1F] font-semibold">
                          <Link2 className="w-3 h-3" />
                          {row.status === 'exact_external_id'
                            ? 'External ID'
                            : row.status === 'exact_name'
                            ? 'Exact Name'
                            : row.status === 'initial_surname'
                            ? 'Initial + Surname (editable)'
                            : 'Mapped'}
                        </span>
                      ) : row.status === 'ambiguous' ? (
                        <span className="px-2 py-0.5 rounded bg-[#FFF7E6] text-[#1D1D1F] font-semibold">
                          Review ({row.candidates.length} candidates)
                        </span>
                      ) : autoCreateMissingPlayers ? (
                        <span className="px-2 py-0.5 rounded bg-[#EEF5FF] text-[#1D1D1F] font-semibold">
                          Auto-Create
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-[#FEECEE] text-[#1D1D1F] font-semibold">
                          Unmatched
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 min-w-[260px]">
                      <select
                        value={row.matchedPlayerId ?? ''}
                        onChange={(e) =>
                          setManualResolutions((prev) => ({
                            ...prev,
                            [row.key]: e.target.value || null,
                          }))
                        }
                        className="w-full rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-xs text-[#1D1D1F]"
                      >
                        <option value="">
                          {autoCreateMissingPlayers
                            ? '-- Auto-Create on Import --'
                            : '-- Leave Unlinked --'}
                        </option>
                        {row.candidates.length > 0 && (
                          <optgroup label="Suggested Candidates">
                            {row.candidates.map((c) => (
                              <option key={`cand-${c.player.id}`} value={c.player.id}>
                                {c.player.name} ({c.player.role} · {Math.round(c.score * 100)}%)
                              </option>
                            ))}
                          </optgroup>
                        )}
                        <optgroup label="All Players">
                          {players.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.role})
                            </option>
                          ))}
                        </optgroup>
                      </select>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {!row.matchedPlayerId && (
                        <button
                          type="button"
                          onClick={() =>
                            setQuickCreateTarget({
                              rowKey: row.key,
                              externalName: row.externalName,
                            })
                          }
                          className="apple-btn-secondary rounded-lg px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
                        >
                          <UserPlus className="w-3 h-3" />
                          <span>Create</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* STEP 4: PREVIEW, OPTIONS & BULK IMPORT */}
      {step === 4 && (
        <div className="space-y-4">
          {/* Options & Launch */}
          <div className="apple-card rounded-2xl sm:rounded-3xl bg-white p-3 sm:p-5 space-y-3 sm:space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#1D1D1F]">
                  Import Settings &amp; Execution
                </h3>
                <p className="text-xs text-[#6E6E73]">
                  Ready to import {selectedPayloads.length} match scorecards into Supabase.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {runImport.isPending ? (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="rounded-xl px-4 py-2 text-xs font-semibold bg-[#B42318] text-white inline-flex items-center gap-1.5"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>Cancel Import</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={selectedPayloads.length === 0}
                    onClick={() => executeImport(selectedPayloads)}
                    className="apple-btn-primary rounded-xl px-5 py-2 text-xs inline-flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Start Bulk Import ({selectedPayloads.length})</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="rounded-2xl border border-black/[0.06] bg-[#F5F5F7]/60 p-3.5 space-y-1.5">
                <label className="font-semibold text-[#1D1D1F] block">
                  Duplicate Match Handling
                </label>
                <select
                  value={duplicatePolicy}
                  onChange={(e) =>
                    setDuplicatePolicy(e.target.value as 'skip' | 'update')
                  }
                  className="w-full rounded-lg border border-black/10 bg-white px-2.5 py-1.5"
                >
                  <option value="update">Re-import &amp; Update existing (Default)</option>
                  <option value="skip">Skip existing matches</option>
                </select>
              </div>

              <div className="rounded-2xl border border-black/[0.06] bg-[#F5F5F7]/60 p-3.5 space-y-1.5">
                <label className="font-semibold text-[#1D1D1F] flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={autoCreateMissingPlayers}
                    onChange={(e) => setAutoCreateMissingPlayers(e.target.checked)}
                  />
                  <span>Auto-create Missing Players</span>
                </label>
                <input
                  type="text"
                  value={defaultPlayerNationality}
                  onChange={(e) => setDefaultPlayerNationality(e.target.value)}
                  placeholder="Default nationality (e.g. Unknown)"
                  disabled={!autoCreateMissingPlayers}
                  className="w-full rounded-lg border border-black/10 bg-white px-2.5 py-1 text-[11px] disabled:opacity-50"
                />
              </div>

              <div className="rounded-2xl border border-black/[0.06] bg-[#F5F5F7]/60 p-3.5 space-y-1.5">
                <label className="font-semibold text-[#1D1D1F] flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={autoAggregate}
                    onChange={(e) => setAutoAggregate(e.target.checked)}
                  />
                  <span>Auto-update Player Statistics</span>
                </label>
                <div className="text-[11px] text-[#6E6E73]">
                  Aggregates runs, wickets, catches, POTM &amp; hauls after import.
                </div>
              </div>

              <div className="rounded-2xl border border-black/[0.06] bg-[#F5F5F7]/60 p-3.5 space-y-1.5">
                <label className="font-semibold text-[#1D1D1F] flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#1D1D1F]" />
                  <span>Manual Stats Protection</span>
                </label>
                <select
                  value={aggMode}
                  onChange={(e) => setAggMode(e.target.value as AggregationMode)}
                  className="w-full rounded-lg border border-black/10 bg-white px-2.5 py-1.5"
                >
                  <option value="preserve_manual">
                    Preserve &amp; Merge Manual Baseline (Safe)
                  </option>
                  <option value="derived_only">Derived from Imported Matches Only</option>
                </select>
              </div>
            </div>

            {/* Live Progress */}
            {batchProgress && (
              <div className="rounded-2xl border border-black/[0.08] p-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#1D1D1F]">
                    Processing: {batchProgress.currentTitle}
                  </span>
                  <span className=" text-[#6E6E73]">
                    {batchProgress.processed} / {batchProgress.total}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-black/[0.08] overflow-hidden">
                  <div
                    className="h-full bg-[#007AFF] transition-colors"
                    style={{
                      width: `${Math.round(
                        (batchProgress.processed / Math.max(1, batchProgress.total)) * 100
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {/* Final Job Result + Retry Failed */}
            {jobResult && (
              <div
                className={`rounded-2xl border p-4 space-y-3 text-xs ${
                  jobResult.failed > 0
                    ? 'bg-[#FFF7E6] border-[#B45309]/25'
                    : 'bg-[#EAF8EE] border-[#157347]/25'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-[#1D1D1F] flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#1D1D1F]" />
                    <span>
                      Import {jobResult.status.toUpperCase()} — {jobResult.imported} imported ·{' '}
                      {jobResult.updated} updated · {jobResult.skipped} skipped ·{' '}
                      {jobResult.failed} failed
                      {(jobResult.teamsCreated > 0 ||
                        jobResult.playersCreated > 0 ||
                        jobResult.playersLinkedExisting > 0) && (
                        <>
                          {jobResult.teamsCreated > 0 &&
                            ` · ${jobResult.teamsCreated} teams created`}
                          {jobResult.playersCreated > 0 &&
                            ` · ${jobResult.playersCreated} players created`}
                          {jobResult.playersLinkedExisting > 0 &&
                            ` · ${jobResult.playersLinkedExisting} players linked existing`}
                        </>
                      )}
                    </span>
                  </div>

                  {jobResult.errors.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const failedIds = new Set(
                          jobResult.errors
                            .map((e) => e.externalMatchId)
                            .filter(Boolean)
                        );
                        const retryCards = selectedPayloads.filter((p) =>
                          failedIds.has(p.external_match_id)
                        );
                        if (retryCards.length > 0) executeImport(retryCards);
                      }}
                      className="apple-btn-secondary rounded-lg px-3 py-1.5 text-xs inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Retry Failed ({jobResult.errors.length})</span>
                    </button>
                  )}
                </div>

                {jobResult.errors.length > 0 && (
                  <ul className="space-y-1 text-[#1D1D1F]">
                    {jobResult.errors.map((err, i) => (
                      <li key={i}>
                        {err.title || err.externalMatchId}: {err.message}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Scorecard Preview Inspector */}
          {previewCard && (
            <div className="apple-card rounded-2xl sm:rounded-3xl bg-white p-3 sm:p-5 space-y-3 sm:space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] pb-3">
                <h3 className="font-display text-base font-semibold text-[#1D1D1F]">
                  Scorecard Preview
                </h3>
                <select
                  value={previewMatchIdx}
                  onChange={(e) => setPreviewMatchIdx(Number(e.target.value))}
                  className="rounded-xl border border-black/10 bg-[#F5F5F7] px-3 py-1.5 text-xs"
                >
                  {selectedPayloads.map((m, idx) => (
                    <option key={m.external_match_id} value={idx}>
                      {m.title} ({m.match_date})
                    </option>
                  ))}
                </select>
              </div>

              {previewCard.innings.map((inn) => (
                <div key={inn.innings_number} className="space-y-2 border-b border-black/[0.05] pb-4 last:border-b-0">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#1D1D1F]">
                    <span>
                      Innings {inn.innings_number}: {inn.batting_team_name} vs{' '}
                      {inn.bowling_team_name}
                    </span>
                    <span className="">
                      {inn.total_runs}/{inn.total_wickets} ({inn.overs} ov · {inn.deliveries.length} deliveries)
                    </span>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-[11px]">
                    <div className="overflow-x-auto border border-black/[0.05] rounded-xl">
                      <table className="w-full text-left">
                        <thead className="bg-[#F5F5F7] text-[#6E6E73]">
                          <tr>
                            <th className="p-2">Batter</th>
                            <th className="p-2 text-right">R</th>
                            <th className="p-2 text-right">B</th>
                            <th className="p-2 text-right">4s/6s</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black/[0.04]">
                          {inn.batting.slice(0, 6).map((b, bi) => (
                            <tr key={bi}>
                              <td className="p-2 font-medium">{b.player_name}</td>
                              <td className="p-2 text-right ">{b.runs}</td>
                              <td className="p-2 text-right ">{b.balls}</td>
                              <td className="p-2 text-right ">
                                {b.fours}/{b.sixes}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="overflow-x-auto border border-black/[0.05] rounded-xl">
                      <table className="w-full text-left">
                        <thead className="bg-[#F5F5F7] text-[#6E6E73]">
                          <tr>
                            <th className="p-2">Bowler</th>
                            <th className="p-2 text-right">O</th>
                            <th className="p-2 text-right">R</th>
                            <th className="p-2 text-right">W</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black/[0.04]">
                          {inn.bowling.slice(0, 6).map((bw, bwi) => (
                            <tr key={bwi}>
                              <td className="p-2 font-medium">{bw.player_name}</td>
                              <td className="p-2 text-right ">{bw.overs}</td>
                              <td className="p-2 text-right ">
                                {bw.runs_conceded}
                              </td>
                              <td className="p-2 text-right ">
                                {bw.wickets}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Import Job Logs History */}
      <div className="apple-card rounded-2xl sm:rounded-3xl bg-white p-3 sm:p-5 space-y-2 sm:space-y-3">
        <div className="flex items-center gap-2 border-b border-black/[0.06] pb-2.5">
          <History className="w-4 h-4 text-[#1D1D1F]" />
          <h3 className="font-display text-base font-semibold text-[#1D1D1F]">
            Import Job History
          </h3>
        </div>
        {importJobs.length === 0 ? (
          <div className="text-xs text-[#6E6E73]">No import jobs recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-[#6E6E73] border-b border-black/[0.06]">
                  <th className="py-2 pr-3 font-semibold">Job</th>
                  <th className="py-2 px-3 font-semibold">Source / Scope</th>
                  <th className="py-2 px-3 font-semibold">Results</th>
                  <th className="py-2 px-3 font-semibold">Status</th>
                  <th className="py-2 pl-3 font-semibold text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05]">
                {importJobs.map((job) => (
                  <tr key={job.id}>
                    <td className="py-2 pr-3 font-medium text-[#1D1D1F]">
                      {job.job_name}
                    </td>
                    <td className="py-2 px-3 text-[#6E6E73]">
                      {job.data_source} · {job.scope}
                    </td>
                    <td className="py-2 px-3  text-[#1D1D1F]">
                      +{job.imported_matches} new · {job.updated_matches} upd ·{' '}
                      {job.skipped_matches} skip · {job.failed_matches} fail
                    </td>
                    <td className="py-2 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                          job.status === 'completed'
                            ? 'bg-[#EAF8EE] text-[#1D1D1F]'
                            : job.status === 'failed'
                            ? 'bg-[#FEECEE] text-[#1D1D1F]'
                            : 'bg-[#FFF7E6] text-[#1D1D1F]'
                        }`}
                      >
                        {job.status}
                      </span>
                    </td>
                    <td className="py-2 pl-3 text-right text-[#6E6E73] ">
                      {new Date(job.created_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Quick Create Player Page */}
      {quickCreateTarget && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-[#F5F5F3] p-4 dark:bg-[#111312] sm:p-8">
          <form
            onSubmit={handleQuickCreatePlayer}
            className="apple-card mx-auto w-full max-w-3xl space-y-4 bg-white p-6 dark:bg-[#1C1C21]"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-display text-lg font-semibold text-[#1D1D1F]">
                Create Player &amp; Link Identity
              </h4>
              <button
                type="button"
                onClick={() => setQuickCreateTarget(null)}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-[#6E6E73] hover:bg-[#F5F5F7] dark:hover:bg-white/[0.06]"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Importer
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#6E6E73] mb-1">
                  Player Name
                </label>
                <input
                  type="text"
                  readOnly
                  value={quickCreateTarget.externalName}
                  className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3 py-2 font-semibold text-[#1D1D1F]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-[#6E6E73] mb-1">Role</label>
                  <select
                    value={quickRole}
                    onChange={(e) => setQuickRole(e.target.value as PlayerRole)}
                    className="w-full rounded-xl border border-black/10 px-3 py-2"
                  >
                    {ROLES_ORDER.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#6E6E73] mb-1">
                    Nationality
                  </label>
                  <input
                    type="text"
                    required
                    value={quickNationality}
                    onChange={(e) => setQuickNationality(e.target.value)}
                    className="w-full rounded-xl border border-black/10 px-3 py-2"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 font-semibold text-[#1D1D1F]">
                <input
                  type="checkbox"
                  checked={quickOverseas}
                  onChange={(e) => setQuickOverseas(e.target.checked)}
                />
                <span>Overseas Player</span>
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setQuickCreateTarget(null)}
                className="apple-btn-secondary rounded-xl px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createPlayer.isPending}
                className="apple-btn-primary rounded-xl px-4 py-2 text-xs"
              >
                {createPlayer.isPending ? 'Creating…' : 'Create & Link'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
