import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  BarChart3,
  ClipboardList,
  CloudDownload,
  Download,
  Flag,
  Link2,
  Lock,
  RefreshCw,
  Shield,
  Trophy,
  Upload,
  Users,
} from 'lucide-react';
import { AdminDashboard } from '../components/admin/AdminDashboard';
import { DataExporter } from '../components/admin/DataExporter';
import { LeaguesManager } from '../components/admin/LeaguesManager';
import { MatchManager } from '../components/admin/MatchManager';
import { NationalitiesManager } from '../components/admin/NationalitiesManager';
import { PlayersManager } from '../components/admin/PlayersManager';
import { ScorecardImporter } from '../components/admin/ScorecardImporter';
import { CricbuzzScraperImporter } from '../components/admin/CricbuzzScraperImporter';
import { TeamsManager } from '../components/admin/TeamsManager';
import { TeamLinksManager } from '../components/admin/TeamLinksManager';
import { TournamentsManager } from '../components/admin/TournamentsManager';
import { SetupBanner } from '../components/SetupBanner';
import { useAuth } from '../context/AuthContext';
import { isSupabaseConfigured } from '../lib/supabase';

type AdminTab =
  | 'dashboard'
  | 'leagues'
  | 'teams'
  | 'team-links'
  | 'tournaments'
  | 'matches'
  | 'importer'
  | 'cricbuzz-importer'
  | 'exporter'
  | 'players'
  | 'flags';

export function AdminPage() {
  const { user, profile, profileError, isAdmin, loading, refreshProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [selectedTournamentIdForMatches, setSelectedTournamentIdForMatches] = useState<
    string | undefined
  >(undefined);
  const [checkingRole, setCheckingRole] = useState(false);

  // Re-fetch profile whenever an authenticated user opens /admin so role updates take effect immediately
  useEffect(() => {
    if (!user) return;
    let active = true;
    setCheckingRole(true);
    refreshProfile().finally(() => {
      if (active) setCheckingRole(false);
    });
    return () => {
      active = false;
    };
  }, [user?.id, refreshProfile]);

  if (!isSupabaseConfigured) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <SetupBanner />
      </main>
    );
  }

  if (loading || (user && checkingRole && !isAdmin)) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="apple-card bg-white h-56" />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="max-w-xl mx-auto px-4 sm:px-6 py-12">
        <div className="apple-card rounded-3xl bg-white p-8 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EEF5FF] text-[#1D1D1F] flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <h1 className="font-display text-2xl text-[#1D1D1F]">Admin Sign In Required</h1>
          </div>
          <p className="text-sm text-[#6E6E73]">
            Sign in with an account that has{' '}
            <code className="bg-[#F5F5F7] text-[#1D1D1F] px-1.5 py-0.5 rounded text-xs font-semibold">
              profiles.role = &apos;admin&apos;
            </code>
            .
          </p>
          <Link
            to="/auth?redirect=/admin"
            className="inline-block apple-btn-primary px-6 py-3 text-xs"
          >
            Go to Sign In
          </Link>
        </div>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="max-w-2xl mx-auto px-4 sm:px-6 py-12">
        <div className="apple-card rounded-3xl bg-white p-8 space-y-4">
          <h1 className="font-display text-2xl sm:text-3xl text-[#1D1D1F]">
            403 — Admin Access Required
          </h1>
          <p className="text-sm text-[#6E6E73]">
            Your account (<span className="font-semibold text-[#1D1D1F]">{user.email}</span>) currently returned role{' '}
            <code className="bg-[#F5F5F7] text-[#1D1D1F] px-1.5 py-0.5 rounded text-xs font-semibold">
              {profile?.role ?? 'none (profile row unreadable or missing)'}
            </code>
            .
          </p>
          {profileError && (
            <div className="rounded-xl bg-[#FEECEE] border border-[#FF3B30]/20 p-3 text-xs font-medium text-[#1D1D1F]">
              Supabase Error: {profileError}
            </div>
          )}
          <div className="apple-surface p-3.5 text-xs text-[#6E6E73] space-y-1">
            <div>Auth User ID: {user.id}</div>
            <div>Profile ID Matched: {profile?.id ?? 'null'}</div>
          </div>
          <p className="text-xs text-[#6E6E73]">
            Ensure your <code className="bg-[#F5F5F7] px-1 rounded">public.profiles</code> row has{' '}
            <code className="bg-[#F5F5F7] px-1 rounded">id = {user.id}</code> and{' '}
            <code className="bg-[#F5F5F7] px-1 rounded">role = &apos;admin&apos;</code>, and that RLS allows reading your own row:
          </p>
          <pre className="apple-surface p-4 text-xs overflow-x-auto text-[#1D1D1F]">
{`update public.profiles
set role = 'admin'
where id = '${user.id}';`}
          </pre>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={async () => {
                setCheckingRole(true);
                await refreshProfile();
                setCheckingRole(false);
              }}
              className="apple-btn-primary px-5 py-2.5 text-xs inline-flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Re-check Admin Status</span>
            </button>
            <Link
              to="/"
              className="inline-block apple-btn-secondary px-5 py-2.5 text-xs"
            >
              Back to Home
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof Trophy }> = [
    { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
    { id: 'leagues', label: 'Leagues', icon: Trophy },
    { id: 'teams', label: 'Teams', icon: Shield },
    { id: 'team-links', label: 'Team Links', icon: Link2 },
    { id: 'tournaments', label: 'Tournaments', icon: Award },
    { id: 'matches', label: 'Matches', icon: ClipboardList },
    { id: 'importer', label: 'Importer', icon: Upload },
    { id: 'exporter', label: 'Exporter', icon: Download },
    { id: 'players', label: 'Players', icon: Users },
    { id: 'flags', label: 'Flags', icon: Flag },
  ];

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sidebar */}
        <aside className="lg:col-span-3 apple-card bg-white p-3 space-y-1.5">
          <div className="border-b border-black/[0.06] pb-2 mb-1 px-1">
            <div className="text-[11px] font-semibold text-[#1D1D1F]">
              Admin Console
            </div>
            <h1 className="font-display text-xl text-[#1D1D1F] mt-0.5">League Control</h1>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('cricbuzz-importer')}
            aria-current={activeTab === 'cricbuzz-importer' ? 'page' : undefined}
            className={`w-full min-h-10 rounded-lg border px-3 py-2 text-xs font-semibold flex items-center gap-2 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315b45] ${
              activeTab === 'cricbuzz-importer'
                ? 'bg-[#EAF2FF] dark:bg-[#142A48] border-[#007AFF]/20 text-[#005DBA] dark:text-[#B9D7FF]'
                : 'border-[#cfd8d0] bg-[#f5f8f5] text-[#284c3b] hover:bg-[#edf3ee] dark:border-white/15 dark:bg-[#1a1c1b] dark:text-[#c5d8ca] dark:hover:bg-[#222523]'
            }`}
          >
            <CloudDownload className="w-4 h-4 shrink-0" />
            <span>Cricbuzz Import</span>
          </button>

          <nav className="grid grid-cols-2 min-[480px]:grid-cols-3 lg:grid-cols-1 gap-1" aria-label="Admin sections">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`min-h-8 px-2 py-1.5 rounded-lg border text-[11px] font-medium flex items-center gap-2 text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#EAF2FF] dark:bg-[#142A48] border-[#007AFF]/20 text-[#005DBA] dark:text-[#B9D7FF]'
                      : 'border-transparent text-[#6E6E73] hover:bg-[#EFEFEE] dark:hover:bg-[#222523] hover:text-[#1D1D1F] dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Content */}
        <section className="lg:col-span-9 min-w-0">
          {activeTab === 'dashboard' && <AdminDashboard />}
          {activeTab === 'leagues' && <LeaguesManager />}
          {activeTab === 'teams' && <TeamsManager />}
          {activeTab === 'team-links' && <TeamLinksManager />}
          {activeTab === 'tournaments' && (
            <TournamentsManager
              onOpenTournamentMatches={(tid) => {
                setSelectedTournamentIdForMatches(tid);
                setActiveTab('matches');
              }}
            />
          )}
          {activeTab === 'matches' && (
            <MatchManager initialTournamentId={selectedTournamentIdForMatches} />
          )}
          {activeTab === 'importer' && <ScorecardImporter />}
          {activeTab === 'cricbuzz-importer' && <CricbuzzScraperImporter />}
          {activeTab === 'exporter' && <DataExporter />}
          {activeTab === 'players' && <PlayersManager />}
          {activeTab === 'flags' && <NationalitiesManager />}
        </section>
      </div>
    </main>
  );
}
