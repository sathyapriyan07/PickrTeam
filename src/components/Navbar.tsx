import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { ChevronDown, Menu, Moon, Sun, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

export function Navbar() {
  const { user, signOut } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `whitespace-nowrap shrink-0 px-2 py-1.5 rounded-sm text-[11px] font-semibold transition-colors ${
      isActive
        ? 'bg-[#EAF2FF] dark:bg-[#142A48] text-[#005DBA] dark:text-[#B9D7FF]'
        : 'text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white hover:bg-[#F6F7F6] dark:hover:bg-[#222523]'
    }`;
  const mobileNavLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center min-h-9 px-3 rounded-sm text-xs font-semibold transition-colors ${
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
    <header
      className="sticky top-0 z-40 border-b border-border backdrop-blur-md"
      style={{ backgroundColor: 'var(--portal-nav)' }}
    >
      <div className="mx-auto flex h-12 max-w-7xl items-center justify-between gap-2 px-3 sm:px-5 md:gap-4">
        {/* Zone 1: Brand wordmark */}
        <Link
          to="/"
          className="font-display shrink-0 whitespace-nowrap text-sm font-semibold tracking-tight text-foreground sm:text-base"
        >
          the20twenty
        </Link>

        <nav className="hidden items-center gap-0.5 md:flex" aria-label="Main navigation">
          <NavLink to="/" end className={navLinkClass}>
            Home
          </NavLink>
          <NavLink to="/leagues" className={navLinkClass}>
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
          <details className="group relative">
            <summary className="flex cursor-pointer list-none items-center gap-1 whitespace-nowrap rounded-sm px-2 py-1.5 text-[11px] font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
              Tools
              <ChevronDown className="h-3 w-3 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="absolute right-0 top-full z-50 mt-1 min-w-36 border border-border bg-card p-1 shadow-md">
              <NavLink to="/downloader" className={({ isActive }) => `block rounded-sm px-2.5 py-2 text-xs font-medium ${isActive ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}>
                Scorecard downloader
              </NavLink>
              <NavLink to="/admin" className={({ isActive }) => `block rounded-sm px-2.5 py-2 text-xs font-medium ${isActive ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}>
                Admin
              </NavLink>
            </div>
          </details>
        </nav>

        {/* Zone 3: Theme Toggle + Primary Action */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-sm border border-border bg-surface-raised text-foreground transition-colors hover:bg-muted"
          >
            {isDark ? <Sun className="w-3.5 h-3.5 text-[#1D1D1F]" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          {user ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="hidden md:inline-flex apple-btn-secondary px-2.5 py-1 text-[10px] whitespace-nowrap shrink-0"
            >
              Sign Out
            </button>
          ) : (
            <Link
              to="/auth"
              className="hidden md:inline-flex apple-btn-primary px-2.5 py-1 text-[10px] whitespace-nowrap shrink-0"
            >
              Sign In
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-sm text-foreground transition-colors hover:bg-muted md:hidden"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="space-y-1 border-t border-border bg-card px-3 py-2 md:hidden">
          <NavLink
            to="/"
            end
            onClick={() => setMobileOpen(false)}
            className={mobileNavLinkClass}
          >
            Home
          </NavLink>
          <NavLink
            to="/leagues"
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
          <div className="pt-1.5 border-t border-black/[0.08] dark:border-white/10">
            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full apple-btn-secondary min-h-9 px-3 py-2 text-[10px]"
              >
                Sign Out ({user.email})
              </button>
            ) : (
              <Link
                to="/auth"
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-center w-full apple-btn-primary min-h-9 px-3 py-2 text-[10px]"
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
