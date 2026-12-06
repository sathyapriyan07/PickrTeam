import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDownUp,
  BarChart3,
  Check,
  CheckCircle2,
  Crown,
  RotateCcw,
  Save,
  Search,
  Shield,
  X,
  XCircle,
} from 'lucide-react';
import { AuthModal } from '../components/AuthModal';
import { PlayerCard } from '../components/PlayerCard';
import { PlayerStatsModal } from '../components/PlayerStatsModal';
import { SetupBanner } from '../components/SetupBanner';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  useLeagueByCode,
  useLeagues,
  usePlayers,
  useSaveSquadMutation,
  useSquadById,
  useTeams,
} from '../hooks/useQueries';
import {
  getLeagueTheme,
  MAX_OVERSEAS,
  MAX_SQUAD_PLAYERS,
  ROLE_META,
  ROLES_ORDER,
  sanitizeUrl,
} from '../lib/constants';
import { isSupabaseConfigured } from '../lib/supabase';
import { squadSaveSchema, validateSquad } from '../lib/validation';
import type { Player, PlayerRole } from '../types/database';

type SortOption = 'NAME_ASC' | 'OVR_DESC' | 'RUNS_DESC' | 'WICKETS_DESC' | 'MATCHES_DESC';
type OverseasFilter = 'ALL' | 'DOMESTIC' | 'OVERSEAS';

export function SquadBuilderPage() {
  const { leagueCode = 'IPL', squadId } = useParams<{
    leagueCode: string;
    squadId?: string;
  }>();
  const [searchParams] = useSearchParams();
  const teamParam = searchParams.get('team');
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isDark } = useTheme();

  const { data: allLeagues } = useLeagues(true);
  const {
    data: league,
    isLoading: leagueLoading,
    isError: leagueError,
  } = useLeagueByCode(leagueCode);
  const { data: teams = [] } = useTeams(undefined, true);
  const {
    data: players = [],
    isLoading: playersLoading,
    isError: playersError,
  } = usePlayers(undefined, true);

  const isEditMode = Boolean(squadId);
  const { data: existingSquad, isLoading: existingLoading } = useSquadById(
    squadId,
    isEditMode && Boolean(user)
  );

  const saveMutation = useSaveSquadMutation();

  // Selection state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [captainId, setCaptainId] = useState<string | null>(null);
  const [viceCaptainId, setViceCaptainId] = useState<string | null>(null);
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [squadName, setSquadName] = useState('');
  const [hydratedSquadId, setHydratedSquadId] = useState<string | null>(null);

  // Filter & sort state
  const [search, setSearch] = useState('');
  const [teamFilter, setTeamFilter] = useState<string>('ALL');
  const [roleFilter, setRoleFilter] = useState<PlayerRole | 'ALL'>('ALL');
  const [overseasFilter, setOverseasFilter] = useState<OverseasFilter>('ALL');
  const [sortBy, setSortBy] = useState<SortOption>('NAME_ASC');

  // UI feedback state
  const [actionAlert, setActionAlert] = useState<string | null>(null);
  const [saveSuccessId, setSaveSuccessId] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const [statsPlayer, setStatsPlayer] = useState<Player | null>(null);

  const leagueTeams = useMemo(
    () => (league ? teams.filter((t) => t.league_id === league.id) : []),
    [teams, league]
  );

  const selectedTeam = useMemo(
    () => leagueTeams.find((t) => t.id === selectedTeamId) ?? null,
    [leagueTeams, selectedTeamId]
  );

  // Reset draft when switching leagues in create mode
  useEffect(() => {
    if (!isEditMode) {
      setSelectedIds([]);
      setCaptainId(null);
      setViceCaptainId(null);
      setSelectedTeamId('');
      setSquadName('');
      setTeamFilter('ALL');
      setRoleFilter('ALL');
      setOverseasFilter('ALL');
      setSearch('');
      setActionAlert(null);
      setSaveSuccessId(null);
    }
  }, [leagueCode, isEditMode]);

  // Pre-select team from URL query (?team=MI or ?team=<uuid>) if provided
  useEffect(() => {
    if (!isEditMode && teamParam && leagueTeams.length > 0 && !selectedTeamId) {
      const normalized = teamParam.trim().toUpperCase();
      const matched = leagueTeams.find(
        (t) => t.id === teamParam || t.short_code.toUpperCase() === normalized
      );
      if (matched) {
        setSelectedTeamId(matched.id);
      }
    }
  }, [isEditMode, teamParam, leagueTeams, selectedTeamId]);

  // Hydrate edit mode squad once loaded
  useEffect(() => {
    if (isEditMode && existingSquad && hydratedSquadId !== existingSquad.id) {
      setSelectedIds((existingSquad.players ?? []).map((p) => p.id));
      setCaptainId(existingSquad.captain_id);
      setViceCaptainId(existingSquad.vice_captain_id);
      setSquadName(existingSquad.name);
      if (existingSquad.team_id) {
        setSelectedTeamId(existingSquad.team_id);
      }
      setHydratedSquadId(existingSquad.id);
    }
  }, [isEditMode, existingSquad, hydratedSquadId]);

  // Fallback team match by name in edit mode when team_id column isn't populated yet
  useEffect(() => {
    if (
      isEditMode &&
      existingSquad &&
      !existingSquad.team_id &&
      !selectedTeamId &&
      leagueTeams.length > 0
    ) {
      const matched = leagueTeams.find(
        (t) => t.name.toLowerCase() === existingSquad.name.trim().toLowerCase()
      );
      if (matched) {
        setSelectedTeamId(matched.id);
      }
    }
  }, [isEditMode, existingSquad, selectedTeamId, leagueTeams]);

  const playerMap = useMemo(() => {
    const map = new Map<string, Player>();
    for (const p of players) map.set(p.id, p);
    if (existingSquad?.players) {
      for (const p of existingSquad.players) {
        if (!map.has(p.id)) map.set(p.id, p);
      }
    }
    return map;
  }, [players, existingSquad]);

  const selectedPlayers = useMemo(() => {
    return selectedIds
      .map((id) => playerMap.get(id))
      .filter((p): p is Player => Boolean(p))
      .sort((a, b) => ROLES_ORDER.indexOf(a.role) - ROLES_ORDER.indexOf(b.role));
  }, [selectedIds, playerMap]);

  const validation = useMemo(
    () =>
      validateSquad(selectedPlayers, captainId, viceCaptainId, {
        required: leagueTeams.length > 0,
        teamLabel: selectedTeam ? `${selectedTeam.short_code} — ${selectedTeam.name}` : null,
      }),
    [selectedPlayers, captainId, viceCaptainId, leagueTeams.length, selectedTeam]
  );

  const filteredPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = players.filter((p) => {
      if (teamFilter === 'UNASSIGNED' && p.team_id !== null) return false;
      if (teamFilter !== 'ALL' && teamFilter !== 'UNASSIGNED' && p.team_id !== teamFilter) {
        return false;
      }
      if (roleFilter !== 'ALL' && p.role !== roleFilter) return false;
      if (overseasFilter === 'OVERSEAS' && !p.is_overseas) return false;
      if (overseasFilter === 'DOMESTIC' && p.is_overseas) return false;
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.nationality.toLowerCase().includes(q) &&
        !(p.team?.short_code ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'OVR_DESC') {
        return (b.overall_rating ?? -1) - (a.overall_rating ?? -1) || a.name.localeCompare(b.name);
      }
      if (sortBy === 'RUNS_DESC') return b.t20_runs - a.t20_runs || a.name.localeCompare(b.name);
      if (sortBy === 'WICKETS_DESC') {
        return b.t20_wickets - a.t20_wickets || a.name.localeCompare(b.name);
      }
      if (sortBy === 'MATCHES_DESC') {
        return b.t20_matches - a.t20_matches || a.name.localeCompare(b.name);
      }
      return a.name.localeCompare(b.name);
    });
  }, [players, search, teamFilter, roleFilter, overseasFilter, sortBy]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const togglePlayer = (player: Player) => {
    setActionAlert(null);
    setSaveSuccessId(null);

    if (selectedSet.has(player.id)) {
      setSelectedIds((prev) => prev.filter((id) => id !== player.id));
      if (captainId === player.id) setCaptainId(null);
      if (viceCaptainId === player.id) setViceCaptainId(null);
      return;
    }

    if (selectedIds.length >= MAX_SQUAD_PLAYERS) {
      setActionAlert(
        `Squad is full (${MAX_SQUAD_PLAYERS}/${MAX_SQUAD_PLAYERS}). Remove a player before adding ${player.name}.`
      );
      return;
    }

    setSelectedIds((prev) => [...prev, player.id]);
  };

  const assignCaptain = (id: string) => {
    setActionAlert(null);
    if (viceCaptainId === id) {
      setViceCaptainId(captainId);
    }
    setCaptainId(id === captainId ? null : id);
  };

  const assignViceCaptain = (id: string) => {
    setActionAlert(null);
    if (captainId === id) {
      setCaptainId(viceCaptainId);
    }
    setViceCaptainId(id === viceCaptainId ? null : id);
  };

  const handleReset = () => {
    setSelectedIds([]);
    setCaptainId(null);
    setViceCaptainId(null);
    setActionAlert(null);
    setSaveSuccessId(null);
  };

  const handleSave = async () => {
    setActionAlert(null);
    setSaveSuccessId(null);

    if (!league) return;

    let finalName = squadName;
    let finalTeamId: string | null = null;

    if (leagueTeams.length > 0) {
      if (!selectedTeam) {
        setActionAlert(`Select a team from ${league.code} before saving your squad.`);
        return;
      }
      finalName = selectedTeam.name;
      finalTeamId = selectedTeam.id;
    } else {
      const nameParsed = squadSaveSchema.safeParse({ name: squadName });
      if (!nameParsed.success) {
        setActionAlert(nameParsed.error.issues[0]?.message ?? 'Enter a valid squad name');
        return;
      }
      finalName = nameParsed.data.name;
    }

    if (!validation.isValid) {
      setActionAlert(validation.errors[0] ?? 'Complete all squad rules before saving.');
      return;
    }

    if (!user) {
      setAuthModalOpen(true);
      return;
    }

    try {
      const savedId = await saveMutation.mutateAsync({
        squadId: isEditMode ? squadId : undefined,
        userId: user.id,
        leagueId: league.id,
        teamId: finalTeamId,
        name: finalName,
        captainId: captainId as string,
        viceCaptainId: viceCaptainId as string,
        playerIds: selectedIds,
      });
      setSaveSuccessId(savedId);
    } catch (err) {
      setActionAlert(err instanceof Error ? err.message : 'Failed to save squad');
    }
  };

  if (!isSupabaseConfigured) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <SetupBanner />
      </main>
    );
  }

  const theme = getLeagueTheme(leagueCode, isDark);

  if (leagueLoading || (isEditMode && existingLoading)) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="apple-card bg-white p-6 h-28 animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 apple-card bg-white h-96 animate-pulse" />
          <div className="lg:col-span-5 apple-card bg-white h-96 animate-pulse" />
        </div>
      </main>
    );
  }

  if (leagueError || !league) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <div className="apple-card bg-[#FEECEE] border-[#FF3B30]/20 p-8 space-y-4">
          <h1 className="font-display text-2xl text-[#B42318]">League Not Found</h1>
          <p className="text-sm text-[#B42318]">
            No league matched code &ldquo;{leagueCode.toUpperCase()}&rdquo;.
          </p>
          <Link to="/" className="inline-block apple-btn-white px-5 py-2.5 text-xs">
            Back to Leagues
          </Link>
        </div>
      </main>
    );
  }

  const passedRulesCount = validation.rules.filter((r) => r.passed).length;

  const LivePanelContent = (
    <div className="space-y-4">
      {/* League Team Selection (or fallback custom name if league has no teams) */}
      {leagueTeams.length > 0 ? (
        <div className="space-y-2">
          <label
            htmlFor="squad-team-select"
            className="block text-xs font-medium text-[#6E6E73]"
          >
            Team to Build ({league.code})
          </label>
          <select
            id="squad-team-select"
            value={selectedTeamId}
            onChange={(e) => {
              setSelectedTeamId(e.target.value);
              setActionAlert(null);
              setSaveSuccessId(null);
            }}
            className="apple-input w-full px-3.5 py-2.5 text-sm font-semibold"
          >
            <option value="">Select any {league.code} team...</option>
            {leagueTeams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.short_code} — {team.name}
              </option>
            ))}
          </select>

          {selectedTeam && (
            <div className="rounded-xl bg-[#FAFAFC] border border-black/[0.06] px-3 py-2 flex items-center gap-2.5">
              {sanitizeUrl(selectedTeam.logo_url) ? (
                <img
                  src={sanitizeUrl(selectedTeam.logo_url) as string}
                  alt={selectedTeam.name}
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-lg object-cover border border-black/[0.08] bg-white shrink-0"
                />
              ) : (
                <span
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-[11px] font-bold text-white shrink-0"
                  style={{ backgroundColor: selectedTeam.color_hex }}
                >
                  {selectedTeam.short_code}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-[#1D1D1F] truncate">
                  {selectedTeam.name}
                </div>
                <div className="text-[11px] text-[#6E6E73]">
                  {selectedTeam.short_code} · {league.code}
                </div>
              </div>
              <CheckCircle2 className="w-4 h-4 text-[#136B36] shrink-0" />
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-1.5">
          <label
            htmlFor="squad-name-input"
            className="block text-xs font-medium text-[#6E6E73]"
          >
            Squad Name
          </label>
          <input
            id="squad-name-input"
            type="text"
            value={squadName}
            onChange={(e) => setSquadName(e.target.value)}
            placeholder={`${league.code} Matchday Squad`}
            maxLength={80}
            className="apple-input w-full px-3.5 py-2.5 text-sm font-medium"
          />
        </div>
      )}

      {/* Live Metrics */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl bg-[#EEF5FF] border border-[#007AFF]/15 p-3.5">
          <div className="text-[11px] font-medium text-[#0056B3]">Players</div>
          <div className="font-display text-2xl font-bold text-[#1D1D1F] tabular-nums mt-0.5">
            {validation.totalPlayers}
            <span className="text-sm font-semibold text-[#6E6E73]">/{MAX_SQUAD_PLAYERS}</span>
          </div>
        </div>

        <div
          className={`rounded-2xl border p-3.5 ${
            validation.overseasCount > MAX_OVERSEAS
              ? 'bg-[#FEECEE] border-[#FF3B30]/25'
              : 'bg-[#F5F5F7] border-black/[0.04]'
          }`}
        >
          <div className="text-[11px] font-medium text-[#6E6E73]">Overseas</div>
          <div className="font-display text-2xl font-bold text-[#1D1D1F] tabular-nums mt-0.5">
            {validation.overseasCount}
            <span className="text-sm font-semibold text-[#6E6E73]">/{MAX_OVERSEAS}</span>
          </div>
        </div>
      </div>

      {/* Role Counts */}
      <div className="grid grid-cols-4 gap-2">
        {ROLES_ORDER.map((role) => {
          const meta = ROLE_META[role];
          const count = validation.roleCounts[role];
          const ok = count >= meta.min && count <= meta.max;
          return (
            <div
              key={role}
              className={`rounded-xl border p-2 text-center transition-colors ${
                ok
                  ? 'bg-[#E8F8EE] border-[#28A745]/20'
                  : 'bg-[#F5F5F7] border-black/[0.04]'
              }`}
            >
              <div className="text-[11px] font-semibold text-[#6E6E73]">{meta.label}</div>
              <div className="font-display text-lg font-bold text-[#1D1D1F] tabular-nums">
                {count}
              </div>
              <div className="font-display text-[10px] font-semibold tabular-nums text-[#86868B]">
                {meta.min}–{meta.max}
              </div>
            </div>
          );
        })}
      </div>

      {/* Live Rule Checklist */}
      <div className="apple-surface p-3 space-y-2">
        <div className="flex items-center justify-between text-xs font-semibold text-[#1D1D1F] pb-1">
          <span>Rule Checklist</span>
          <span className="font-display tabular-nums text-[#6E6E73]">
            {passedRulesCount}/{validation.rules.length}
          </span>
        </div>
        <ul className="space-y-1.5">
          {validation.rules.map((rule) => (
            <li
              key={rule.id}
              className={`flex items-start gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                rule.passed
                  ? 'bg-[#E8F8EE] text-[#136B36]'
                  : 'bg-[#FEECEE] text-[#B42318]'
              }`}
            >
              {rule.passed ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              )}
              <span className="min-w-0 leading-snug">{rule.message}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Selected Players + Captain / VC Picker */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm text-[#1D1D1F]">
            Selected Squad &amp; Captains
          </h3>
          {selectedPlayers.length > 0 && (
            <button
              type="button"
              onClick={handleReset}
              className="text-xs font-medium text-[#007AFF] hover:text-[#0066D6] inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[#EEF5FF] transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Clear</span>
            </button>
          )}
        </div>

        {selectedPlayers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-black/15 bg-[#FAFAFC] p-5 text-center text-xs text-[#6E6E73]">
            Tap players from the pool to build your squad (max {MAX_SQUAD_PLAYERS} players).
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-1.5 sm:gap-2 max-h-[440px] overflow-y-auto pr-1">
            {selectedPlayers.map((p) => {
              const isC = captainId === p.id;
              const isVC = viceCaptainId === p.id;
              return (
                <PlayerCard
                  key={p.id}
                  player={p}
                  compact
                  showStats={false}
                  isCaptain={isC}
                  isViceCaptain={isVC}
                  footer={
                    <div className="flex items-center gap-0.5 sm:gap-1">
                      <button
                        type="button"
                        onClick={() => assignCaptain(p.id)}
                        title="Set Captain (2x points)"
                        className={`flex-1 py-0.5 sm:py-1 rounded-md text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer ${
                          isC
                            ? 'bg-[#FF9500] text-white'
                            : 'bg-white border border-black/[0.08] text-[#6E6E73] hover:text-[#1D1D1F]'
                        }`}
                      >
                        C
                      </button>
                      <button
                        type="button"
                        onClick={() => assignViceCaptain(p.id)}
                        title="Set Vice-Captain (1.5x points)"
                        className={`flex-1 py-0.5 sm:py-1 rounded-md text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer ${
                          isVC
                            ? 'bg-[#5856D6] text-white'
                            : 'bg-white border border-black/[0.08] text-[#6E6E73] hover:text-[#1D1D1F]'
                        }`}
                      >
                        VC
                      </button>
                      <button
                        type="button"
                        onClick={() => togglePlayer(p)}
                        aria-label={`Remove ${p.name}`}
                        title={`Remove ${p.name}`}
                        className="px-1 sm:px-1.5 py-0.5 sm:py-1 rounded-md bg-white border border-black/[0.08] text-[#86868B] hover:text-[#FF3B30] hover:border-[#FF3B30]/30 hover:bg-[#FEECEE] transition-colors cursor-pointer"
                      >
                        <X className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                      </button>
                    </div>
                  }
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Feedback & Save Button */}
      {actionAlert && (
        <div className="rounded-xl bg-[#FEECEE] border border-[#FF3B30]/20 p-3 text-xs font-medium text-[#B42318] flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{actionAlert}</span>
        </div>
      )}

      {saveSuccessId && (
        <div className="rounded-xl bg-[#E8F8EE] border border-[#28A745]/20 p-3 space-y-2.5 text-xs font-medium text-[#136B36]">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>Squad saved to your profile.</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to={`/squad/${saveSuccessId}`}
              className="apple-btn-white px-3 py-1.5 text-[11px]"
            >
              View Share Link
            </Link>
            <Link
              to="/my-squads"
              className="apple-btn-primary px-3 py-1.5 text-[11px]"
            >
              Go to My Squads
            </Link>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={handleSave}
        disabled={saveMutation.isPending}
        className={`w-full py-3 text-sm rounded-xl font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
          validation.isValid
            ? 'apple-btn-primary'
            : 'apple-btn-dark'
        }`}
      >
        <Save className="w-4 h-4" />
        <span>
          {saveMutation.isPending
            ? 'Saving Squad...'
            : !user
            ? 'Sign In & Save Squad'
            : isEditMode
            ? 'Update Squad'
            : 'Save Squad'}
        </span>
      </button>
    </div>
  );

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 pb-24 lg:pb-10">
      {/* League Banner & Switcher */}
      <section
        className="apple-card rounded-3xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4"
        style={{ backgroundColor: theme.tintBg }}
      >
        <div className="flex items-center gap-4">
          {sanitizeUrl(league.logo_url) && (
            <img
              src={sanitizeUrl(league.logo_url) as string}
              alt={league.name}
              referrerPolicy="no-referrer"
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl object-cover border border-black/[0.08] bg-white shrink-0 shadow-xs"
            />
          )}
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-[#6E6E73]">
              {isEditMode ? 'Editing Saved Squad' : 'Squad Builder'} · {league.country} · {league.season}
              {selectedTeam ? ` · Building ${selectedTeam.short_code}` : ''}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl tracking-tight text-[#1D1D1F]">
              {league.code} — {league.name}
            </h1>
          </div>
        </div>

        {!isEditMode && allLeagues && allLeagues.length > 0 && (
          <div className="apple-segmented inline-flex flex-wrap items-center gap-0.5 self-start md:self-auto">
            {allLeagues.map((l) => {
              const active = l.code.toUpperCase() === league.code.toUpperCase();
              return (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => navigate(`/build/${l.code}`)}
                  className={`px-3.5 py-1.5 text-xs font-semibold transition-all ${
                    active
                      ? 'apple-segment-active'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  {l.code}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Select Team from League Strip */}
      {leagueTeams.length > 0 && (
        <section className="apple-card rounded-3xl bg-white p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base sm:text-lg text-[#1D1D1F]">
                Select Team from {league.code}
              </h2>
              <p className="text-xs text-[#6E6E73]">
                Pick the franchise you are building your matchday squad for.
              </p>
            </div>
            {selectedTeam ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F8EE] border border-[#28A745]/20 px-3 py-1 text-xs font-semibold text-[#136B36]">
                <Check className="w-3.5 h-3.5" />
                <span>
                  {selectedTeam.short_code} — {selectedTeam.name}
                </span>
              </span>
            ) : (
              <span className="text-xs font-semibold text-[#B42318] bg-[#FEECEE] border border-[#FF3B30]/20 rounded-full px-3 py-1">
                Choose 1 Team ({leagueTeams.length} available)
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2 sm:gap-2.5">
            {leagueTeams.map((team) => {
              const active = team.id === selectedTeamId;
              const logoUrl = sanitizeUrl(team.logo_url);
              return (
                <button
                  key={team.id}
                  type="button"
                  onClick={() => {
                    setSelectedTeamId(team.id);
                    setActionAlert(null);
                    setSaveSuccessId(null);
                  }}
                  aria-pressed={active}
                  className={`flex items-center gap-2.5 rounded-2xl border p-2.5 text-left transition-all cursor-pointer ${
                    active
                      ? 'bg-[#EEF5FF] border-[#007AFF] ring-1 ring-[#007AFF]/30 shadow-xs'
                      : 'bg-[#FAFAFC] border-black/[0.06] hover:bg-white hover:border-black/15'
                  }`}
                >
                  {logoUrl ? (
                    <img
                      src={logoUrl}
                      alt={team.name}
                      referrerPolicy="no-referrer"
                      className="w-8 h-8 rounded-xl object-cover border border-black/[0.08] bg-white shrink-0"
                    />
                  ) : (
                    <span
                      className="w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-bold text-white shrink-0 shadow-xs"
                      style={{ backgroundColor: team.color_hex }}
                    >
                      {team.short_code}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="font-display text-xs font-bold text-[#1D1D1F] leading-tight">
                      {team.short_code}
                    </div>
                    <div className="text-[11px] text-[#6E6E73] truncate leading-tight mt-0.5">
                      {team.name}
                    </div>
                  </div>
                  {active && <Check className="w-3.5 h-3.5 text-[#007AFF] shrink-0" />}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Main 2-column Builder */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Player Pool */}
        <section className="lg:col-span-7 space-y-4">
          {/* Search & Filters */}
          <div className="apple-card bg-white p-3 sm:p-4 space-y-2.5 sm:space-y-3.5">
            <div className="grid grid-cols-12 gap-1.5 sm:gap-3">
              <div className="col-span-5 sm:col-span-6 relative">
                <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 absolute left-2.5 sm:left-3.5 top-1/2 -translate-y-1/2 text-[#86868B]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search player, club, country..."
                  aria-label="Search players"
                  className="apple-input w-full pl-8 sm:pl-10 pr-2 sm:pr-3.5 py-2 text-xs sm:text-sm"
                />
              </div>

              <div className="col-span-3">
                <select
                  value={teamFilter}
                  onChange={(e) => setTeamFilter(e.target.value)}
                  aria-label="Filter by team"
                  className="apple-input w-full px-1.5 sm:px-3 py-2 text-[11px] sm:text-xs font-semibold"
                >
                  <option value="ALL">All Teams</option>
                  <option value="UNASSIGNED">No Club / Free Agent</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.short_code} — {t.name}
                      {t.league?.code ? ` (${t.league.code})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-4 sm:col-span-3">
                <div className="relative">
                  <ArrowDownUp className="w-3 h-3 sm:w-3.5 sm:h-3.5 absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 text-[#86868B] pointer-events-none" />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    aria-label="Sort players"
                    className="apple-input w-full pl-6 sm:pl-9 pr-1.5 sm:pr-2.5 py-2 text-[11px] sm:text-xs font-semibold"
                  >
                    <option value="NAME_ASC">Name: A–Z</option>
                    <option value="OVR_DESC">Overall Rating</option>
                    <option value="RUNS_DESC">T20 Runs</option>
                    <option value="WICKETS_DESC">T20 Wickets</option>
                    <option value="MATCHES_DESC">T20 Matches</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-1.5 sm:gap-2.5 overflow-x-auto">
              {/* Role Filter Tabs */}
              <div className="apple-segmented inline-flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => setRoleFilter('ALL')}
                  className={`px-2 sm:px-3 py-1 sm:py-1.5 text-[10px] sm:text-xs font-semibold transition-all tabular-nums whitespace-nowrap ${
                    roleFilter === 'ALL'
                      ? 'apple-segment-active'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  All ({players.length})
                </button>
                {ROLES_ORDER.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRoleFilter(r)}
                    className={`px-1.5 sm:px-3 py-1 sm:py-1.5 text-[10px] sm:text-xs font-semibold transition-all whitespace-nowrap ${
                      roleFilter === r
                        ? 'apple-segment-active'
                        : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>

              {/* Overseas Filter */}
              <div className="apple-segmented inline-flex shrink-0 items-center gap-0.5">
                {([
                  { id: 'ALL', label: 'All' },
                  { id: 'DOMESTIC', label: 'Domestic' },
                  { id: 'OVERSEAS', label: 'Overseas' },
                ] as Array<{ id: OverseasFilter; label: string }>).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setOverseasFilter(opt.id)}
                    className={`px-1.5 sm:px-2.5 py-1 sm:py-1.5 text-[10px] sm:text-[11px] font-semibold transition-all whitespace-nowrap ${
                      overseasFilter === opt.id
                        ? 'apple-segment-active'
                        : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Pool Grid */}
          {playersLoading ? (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-3.5">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="apple-card-sm bg-white h-48 animate-pulse" />
              ))}
            </div>
          ) : playersError ? (
            <div className="apple-card bg-[#FEECEE] border-[#FF3B30]/20 p-6 text-sm font-medium text-[#B42318]">
              Failed to load players for {league.code}.
            </div>
          ) : filteredPlayers.length === 0 ? (
            <div className="apple-card bg-white p-8 text-center space-y-2">
              <p className="font-display text-lg text-[#1D1D1F]">No Matching Players</p>
              <p className="text-xs text-[#6E6E73]">
                Try clearing your search or role filters.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-3.5">
              {filteredPlayers.map((player) => {
                const isSelected = selectedSet.has(player.id);
                const isC = captainId === player.id;
                const isVC = viceCaptainId === player.id;
                return (
                  <PlayerCard
                    key={player.id}
                    player={player}
                    isSelected={isSelected}
                    isCaptain={isC}
                    isViceCaptain={isVC}
                    footer={
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setStatsPlayer(player)}
                          aria-label={`View T20 stats for ${player.name}`}
                          className="apple-btn-white px-2 sm:px-2.5 py-1.5 text-[10px] sm:text-xs inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <BarChart3 className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#6E6E73]" />
                          <span>Stats</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => togglePlayer(player)}
                          className={`flex-1 px-2 sm:px-2.5 py-1.5 text-[10px] sm:text-xs text-center whitespace-nowrap rounded-lg font-semibold transition-all ${
                            isSelected ? 'apple-btn-dark' : 'apple-btn-primary'
                          }`}
                        >
                          <span className="xl:hidden">{isSelected ? 'Remove' : '+ Add'}</span>
                          <span className="hidden xl:inline">
                            {isSelected ? 'Remove' : '+ Add to Squad'}
                          </span>
                        </button>
                      </div>
                    }
                  />
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Desktop Sticky Live Squad Panel */}
        <aside className="hidden lg:block lg:col-span-5 sticky top-20">
          <div className="apple-card rounded-3xl bg-white p-5">
            <div className="flex items-center justify-between border-b border-black/[0.06] pb-3.5 mb-4">
              <h2 className="font-display text-lg text-[#1D1D1F] flex items-center gap-2">
                <Crown className="w-4 h-4 text-[#FF9500]" />
                <span>Live Squad Sheet</span>
              </h2>
              <span
                className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                  validation.isValid
                    ? 'bg-[#E8F8EE] text-[#136B36]'
                    : 'bg-[#F5F5F7] text-[#6E6E73]'
                }`}
              >
                {validation.isValid ? 'Ready' : 'Drafting'}
              </span>
            </div>
            {LivePanelContent}
          </div>
        </aside>
      </div>

      {/* Mobile Bottom Summary Bar (compact frosted bar) */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-black/[0.08] bg-white/90 backdrop-blur-xl px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="text-xs font-semibold text-[#1D1D1F] tabular-nums">
          <span>
            {validation.totalPlayers}/{MAX_SQUAD_PLAYERS} Players
          </span>
          <span className="mx-1.5 text-[#86868B]">·</span>
          <span className="text-[#6E6E73]">
            {validation.overseasCount}/{MAX_OVERSEAS} OS
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobilePanelOpen(true)}
          className="apple-btn-primary rounded-full px-4 py-2 text-xs whitespace-nowrap tabular-nums"
        >
          Squad Sheet ({passedRulesCount}/{validation.rules.length})
        </button>
      </div>

      {/* Mobile Bottom Sheet Drawer for Live Squad Panel */}
      {mobilePanelOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/40 dark:bg-black/75 backdrop-blur-xs flex flex-col justify-end">
          <div className="bg-white dark:bg-[#111114] rounded-t-3xl border-t border-black/[0.08] dark:border-white/10 max-h-[88vh] overflow-y-auto px-5 pb-6 pt-3 shadow-2xl">
            <div className="w-10 h-1 rounded-full bg-black/15 mx-auto mb-3" />
            <div className="flex items-center justify-between border-b border-black/[0.06] pb-3 mb-4">
              <h2 className="font-display text-lg text-[#1D1D1F] flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#007AFF]" />
                <span>Live Squad Sheet</span>
              </h2>
              <button
                type="button"
                onClick={() => setMobilePanelOpen(false)}
                className="w-8 h-8 rounded-full bg-[#F5F5F7] text-[#6E6E73] flex items-center justify-center"
                aria-label="Close squad sheet"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {LivePanelContent}
          </div>
        </div>
      )}

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        subtitle="Sign in to save your validated squad to Supabase."
      />

      <PlayerStatsModal
        player={statsPlayer}
        onClose={() => setStatsPlayer(null)}
      />
    </main>
  );
}
