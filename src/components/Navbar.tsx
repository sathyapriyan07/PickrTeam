import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Menu, Moon, Sun, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

export function Navbar() {
  const { user, signOut } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `whitespace-nowrap shrink-0 px-3 py-1.5 rounded-lg text-xs font-normal transition-colors ${
      isActive
        ? 'bg-black/[0.06] dark:bg-white/[0.12] text-[#1D1D1F] dark:text-white font-medium'
        : 'text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white hover:bg-black/[0.03] dark:hover:bg-white/[0.06]'
    }`;

  const handleSignOut = async () => {
    await signOut();
    setMobileOpen(false);
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 bg-white/80 dark:bg-black/85 backdrop-blur-xl border-b border-black/[0.08] dark:border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 md:gap-8">
        {/* Zone 1: Brand wordmark */}
        <Link
          to="/"
          className="font-display text-base sm:text-lg font-semibold tracking-tight text-[#1D1D1F] dark:text-white whitespace-nowrap shrink-0"
        >
          Team11Squad
        </Link>

        {/* Zone 2: Concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-1.5" aria-label="Main navigation">
          <NavLink to="/" end className={navLinkClass}>
            Leagues
          </NavLink>
          <NavLink to="/players" className={navLinkClass}>
            Players
          </NavLink>
          <NavLink to="/build/IPL" className={navLinkClass}>
            Builder
          </NavLink>
          <NavLink to="/my-squads" className={navLinkClass}>
            My Squads
          </NavLink>
          <NavLink to="/results" className={navLinkClass}>
            Results
          </NavLink>
          <NavLink to="/downloader" className={navLinkClass}>
            Downloader
          </NavLink>
          <NavLink to="/admin" className={navLinkClass}>
            Admin
          </NavLink>
        </nav>

        {/* Zone 3: Theme Toggle + Primary Action */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="inline-flex items-center justify-center w-9 h-9 rounded-full border border-black/[0.08] dark:border-white/[0.12] bg-[#F5F5F7] dark:bg-[#18181D] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#E8E8ED] dark:hover:bg-[#24242C] transition-colors cursor-pointer"
          >
            {isDark ? <Sun className="w-4 h-4 text-[#FF9F0A]" /> : <Moon className="w-4 h-4" />}
          </button>

          {user ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="hidden md:inline-flex apple-btn-secondary px-4 py-1.5 text-xs whitespace-nowrap shrink-0"
            >
              Sign Out
            </button>
          ) : (
            <Link
              to="/auth"
              className="hidden md:inline-flex apple-btn-primary px-4 py-1.5 text-xs whitespace-nowrap shrink-0"
            >
              Sign In
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-black/[0.08] dark:border-white/10 bg-white/95 dark:bg-[#0B0B0E]/95 backdrop-blur-xl px-4 py-3 space-y-1.5">
          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            className="flex items-center min-h-11 px-3.5 rounded-xl text-sm font-medium text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#F5F5F7] dark:hover:bg-white/[0.07]"
          >
            Leagues
          </Link>
          <Link
            to="/players"
            onClick={() => setMobileOpen(false)}
            className="flex items-center min-h-11 px-3.5 rounded-xl text-sm font-medium text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#F5F5F7] dark:hover:bg-white/[0.07]"
          >
            Players
          </Link>
          <Link
            to="/build/IPL"
            onClick={() => setMobileOpen(false)}
            className="flex items-center min-h-11 px-3.5 rounded-xl text-sm font-medium text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#F5F5F7] dark:hover:bg-white/[0.07]"
          >
            Squad Builder
          </Link>
          <Link
            to="/my-squads"
            onClick={() => setMobileOpen(false)}
            className="flex items-center min-h-11 px-3.5 rounded-xl text-sm font-medium text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#F5F5F7] dark:hover:bg-white/[0.07]"
          >
            My Squads
          </Link>
          <Link
            to="/results"
            onClick={() => setMobileOpen(false)}
            className="flex items-center min-h-11 px-3.5 rounded-xl text-sm font-medium text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#F5F5F7] dark:hover:bg-white/[0.07]"
          >
            Results
          </Link>
          <Link
            to="/downloader"
            onClick={() => setMobileOpen(false)}
            className="flex items-center min-h-11 px-3.5 rounded-xl text-sm font-medium text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#F5F5F7] dark:hover:bg-white/[0.07]"
          >
            Downloader
          </Link>
          <Link
            to="/admin"
            onClick={() => setMobileOpen(false)}
            className="flex items-center min-h-11 px-3.5 rounded-xl text-sm font-medium text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#F5F5F7] dark:hover:bg-white/[0.07]"
          >
            Admin Console
          </Link>
          <div className="pt-2 border-t border-black/[0.08] dark:border-white/10">
            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full apple-btn-secondary min-h-11 px-4 py-2.5 text-xs"
              >
                Sign Out ({user.email})
              </button>
            ) : (
              <Link
                to="/auth"
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-center w-full apple-btn-primary min-h-11 px-4 py-2.5 text-xs"
              >
                Sign In / Sign Up
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
