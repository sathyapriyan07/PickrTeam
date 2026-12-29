import { lazy, Suspense } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MobileActionNavbar } from './components/MobileActionNavbar';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';

const AdminPage = lazy(() => import('./pages/AdminPage').then((module) => ({ default: module.AdminPage })));
const AuthPage = lazy(() => import('./pages/AuthPage').then((module) => ({ default: module.AuthPage })));
const HomePage = lazy(() => import('./pages/HomePage').then((module) => ({ default: module.HomePage })));
const LeagueDetailPage = lazy(() => import('./pages/LeagueDetailPage').then((module) => ({ default: module.LeagueDetailPage })));
const LeaguesPage = lazy(() => import('./pages/LeaguesPage').then((module) => ({ default: module.LeaguesPage })));
const PlayerDetailPage = lazy(() => import('./pages/PlayerDetailPage').then((module) => ({ default: module.PlayerDetailPage })));
const PlayersPage = lazy(() => import('./pages/PlayersPage').then((module) => ({ default: module.PlayersPage })));
const PublicMatchScorecardPage = lazy(() => import('./pages/PublicMatchScorecardPage').then((module) => ({ default: module.PublicMatchScorecardPage })));
const ResultsPage = lazy(() => import('./pages/ResultsPage').then((module) => ({ default: module.ResultsPage })));
const ScorecardDownloaderPage = lazy(() => import('./pages/ScorecardDownloaderPage').then((module) => ({ default: module.ScorecardDownloaderPage })));
const TeamDetailPage = lazy(() => import('./pages/TeamDetailPage').then((module) => ({ default: module.TeamDetailPage })));
const TeamsPage = lazy(() => import('./pages/TeamsPage').then((module) => ({ default: module.TeamsPage })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export default function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <BrowserRouter>
            <div className="app-shell min-h-screen flex flex-col bg-background text-foreground transition-colors duration-200">
              <div className="flex-1">
                <Suspense fallback={<div className="mx-auto flex min-h-48 max-w-7xl items-center justify-center text-sm text-muted-foreground">Loading page…</div>}>
                  <Routes>
                    <Route path="/" element={<HomePage />} />
                    <Route path="/leagues" element={<LeaguesPage />} />
                    <Route path="/leagues/:code" element={<LeagueDetailPage />} />
                    <Route path="/teams" element={<TeamsPage />} />
                    <Route path="/teams/:id" element={<TeamDetailPage />} />
                    <Route path="/players" element={<PlayersPage />} />
                    <Route path="/players/:id" element={<PlayerDetailPage />} />
                    <Route path="/results" element={<ResultsPage />} />
                    <Route path="/results/:year" element={<ResultsPage />} />
                    <Route path="/matches/:id" element={<PublicMatchScorecardPage />} />
                    <Route path="/downloader" element={<ScorecardDownloaderPage />} />
                    <Route path="/auth" element={<AuthPage />} />
                    <Route path="/admin" element={<AdminPage />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Suspense>
              </div>
              <footer className="border-t border-border bg-card mt-12">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-medium text-muted-foreground">
                  <span>the20twenty</span>
                  <span>IPL · BBL · SA20 · MLC</span>
                </div>
              </footer>
              <MobileActionNavbar />
            </div>
          </BrowserRouter>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
