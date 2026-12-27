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
    `whitespace-nowrap shrink-0 px-3 py-1.5 rounded-sm text-xs font-medium transition-colors ${
      isActive
        ? 'bg-white/15 text-white'
        : 'text-white/85 hover:text-white hover:bg-white/10'
    }`;
  const mobileNavLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center min-h-9 px-3.5 rounded-sm text-sm font-medium transition-colors ${
      isActive
        ? 'bg-white/15 text-white'
        : 'text-white/85 hover:bg-white/10 hover:text-white'
    }`;

  const handleSignOut = async () => {
    await signOut();
    setMobileOpen(false);
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-black/[0.08] bg-[#009270] text-white dark:border-white/[0.08] dark:bg-[#007A5E]">
      <div className="mx-auto flex h-[52px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 md:gap-8">
        {/* Zone 1: Brand wordmark */}
        <Link
          to="/"
          className="shrink-0 whitespace-nowrap font-display text-base font-semibold text-white sm:text-lg"
        >
          the20twenty
        </Link>

        {/* Zone 2: Concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-1.5" aria-label="Main navigation">
          <NavLink to="/" end className={navLinkClass}>
            Leagues
          </NavLink>
          <NavLink to="/teams" className={navLinkClass}>
            Teams
          </NavLink>
          <NavLink to="/players" className={navLinkClass}>
            Players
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
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-sm border border-white/25 bg-white/10 text-white transition-colors hover:bg-white/20"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {user ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="hidden shrink-0 whitespace-nowrap rounded-sm border border-white/30 bg-transparent px-3 py-1 text-xs text-white transition-colors hover:bg-white/10 md:inline-flex"
            >
              Sign Out
            </button>
          ) : (
            <Link
              to="/auth"
              className="hidden shrink-0 whitespace-nowrap rounded-sm bg-white px-3 py-1 text-xs font-medium text-[#006B52] transition-colors hover:bg-white/90 md:inline-flex"
            >
              Sign In
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-sm text-white transition-colors hover:bg-white/10 md:hidden"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="space-y-1.5 border-t border-white/20 bg-[#009270] px-4 py-3 dark:bg-[#007A5E] md:hidden">
          <NavLink
            to="/"
            end
            onClick={() => setMobileOpen(false)}
            className={mobileNavLinkClass}
          >
            Leagues
          </NavLink>
          <NavLink
            to="/teams"
            onClick={() => setMobileOpen(false)}
            className={mobileNavLinkClass}
          >
            Teams
          </NavLink>
          <NavLink
            to="/players"
            onClick={() => setMobileOpen(false)}
            className={mobileNavLinkClass}
          >
            Players
          </NavLink>
          <NavLink
            to="/results"
            onClick={() => setMobileOpen(false)}
            className={mobileNavLinkClass}
          >
            Results
          </NavLink>
          <NavLink
            to="/downloader"
            onClick={() => setMobileOpen(false)}
            className={mobileNavLinkClass}
          >
            Downloader
          </NavLink>
          <NavLink
            to="/admin"
            onClick={() => setMobileOpen(false)}
            className={mobileNavLinkClass}
          >
            Admin Console
          </NavLink>
          <div className="pt-2 border-t border-black/[0.08] dark:border-white/10">
            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="min-h-10 w-full rounded-sm border border-white/30 bg-transparent px-4 py-2 text-xs text-white hover:bg-white/10"
              >
                Sign Out ({user.email})
              </button>
            ) : (
              <Link
                to="/auth"
                onClick={() => setMobileOpen(false)}
                className="flex min-h-10 w-full items-center justify-center rounded-sm bg-white px-4 py-2 text-xs font-medium text-[#006B52] hover:bg-white/90"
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
