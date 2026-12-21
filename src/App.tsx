import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { AdminPage } from './pages/AdminPage';
import { AuthPage } from './pages/AuthPage';
import { HomePage } from './pages/HomePage';
import { MySquadsPage } from './pages/MySquadsPage';
import { PlayerDetailPage } from './pages/PlayerDetailPage';
import { PlayersPage } from './pages/PlayersPage';
import { PublicMatchScorecardPage } from './pages/PublicMatchScorecardPage';
import { ResultsPage } from './pages/ResultsPage';
import { ScorecardDownloaderPage } from './pages/ScorecardDownloaderPage';
import { SharedSquadPage } from './pages/SharedSquadPage';
import { SquadBuilderPage } from './pages/SquadBuilderPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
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
            <div className="min-h-screen flex flex-col bg-[#F5F5F7] dark:bg-black text-[#1D1D1F] dark:text-[#F5F5F7] transition-colors duration-200">
              <Navbar />
              <div className="flex-1">
                <Routes>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/players" element={<PlayersPage />} />
                  <Route path="/players/:id" element={<PlayerDetailPage />} />
                  <Route path="/results" element={<ResultsPage />} />
                  <Route path="/results/:year" element={<ResultsPage />} />
                  <Route path="/matches/:id" element={<PublicMatchScorecardPage />} />
                  <Route path="/downloader" element={<ScorecardDownloaderPage />} />
                  <Route path="/build/:leagueCode" element={<SquadBuilderPage />} />
                  <Route
                    path="/build/:leagueCode/edit/:squadId"
                    element={<SquadBuilderPage />}
                  />
                  <Route path="/my-squads" element={<MySquadsPage />} />
                  <Route path="/squad/:id" element={<SharedSquadPage />} />
                  <Route path="/auth" element={<AuthPage />} />
                  <Route path="/admin" element={<AdminPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </div>
              <footer className="border-t border-black/[0.06] dark:border-white/10 bg-white/60 dark:bg-[#09090B]/80 backdrop-blur-sm mt-12">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
                  <span>Team11Squad</span>
                  <span>IPL · BBL · SA20 · MLC</span>
                </div>
              </footer>
            </div>
          </BrowserRouter>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
