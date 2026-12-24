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
    `whitespace-nowrap shrink-0 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
      isActive
        ? 'bg-[#EAF2FF] dark:bg-[#142A48] text-[#005DBA] dark:text-[#B9D7FF]'
        : 'text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white hover:bg-[#F6F7F6] dark:hover:bg-[#222523]'
    }`;
  const mobileNavLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center min-h-10 px-3.5 rounded-lg text-sm font-medium transition-colors ${
      isActive
        ? 'bg-[#EAF2FF] dark:bg-[#142A48] text-[#005DBA] dark:text-[#B9D7FF]'
        : 'text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#EFEFEE] dark:hover:bg-[#222523]'
    }`;

  const handleSignOut = async () => {
    await signOut();
    setMobileOpen(false);
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 bg-white/88 dark:bg-[#000033]/88 backdrop-blur-md border-b border-black/[0.08] dark:border-white/[0.08]">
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
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-black/[0.08] dark:border-white/[0.08] bg-[#F6F7F6] dark:bg-[#1A1C1B] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#EFEFEE] dark:hover:bg-[#222523] transition-colors cursor-pointer"
          >
            {isDark ? <Sun className="w-4 h-4 text-[#1D1D1F]" /> : <Moon className="w-4 h-4" />}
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
        <div className="md:hidden border-t border-black/[0.08] dark:border-white/[0.08] bg-white/95 dark:bg-[#000033]/95 backdrop-blur-md px-4 py-3 space-y-1.5">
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
