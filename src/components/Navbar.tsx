import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function Navbar() {
  const { user, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `whitespace-nowrap shrink-0 px-3 py-1.5 rounded-lg text-[13px] font-medium transition-colors ${
      isActive
        ? 'bg-black/[0.06] text-[#1D1D1F] font-semibold'
        : 'text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-black/[0.03]'
    }`;

  const handleSignOut = async () => {
    await signOut();
    setMobileOpen(false);
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-xl border-b border-black/[0.08]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 md:gap-8">
        {/* Zone 1: Brand wordmark */}
        <Link
          to="/"
          className="font-display text-base sm:text-lg tracking-tight text-[#1D1D1F] whitespace-nowrap shrink-0"
        >
          T20 Squad XI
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
          <NavLink to="/admin" className={navLinkClass}>
            Admin
          </NavLink>
        </nav>

        {/* Zone 3: 1 Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="hidden md:inline-flex apple-btn-secondary rounded-full px-4 py-1.5 text-xs whitespace-nowrap shrink-0"
            >
              Sign Out
            </button>
          ) : (
            <Link
              to="/auth"
              className="hidden md:inline-flex apple-btn-primary rounded-full px-4 py-1.5 text-xs whitespace-nowrap shrink-0"
            >
              Sign In
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl text-[#1D1D1F] hover:bg-black/[0.05] transition-colors"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-black/[0.08] bg-white/95 backdrop-blur-xl px-4 py-3 space-y-1.5">
          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            className="flex items-center min-h-[44px] px-3.5 rounded-xl text-sm font-medium text-[#1D1D1F] hover:bg-[#F5F5F7]"
          >
            Leagues
          </Link>
          <Link
            to="/players"
            onClick={() => setMobileOpen(false)}
            className="flex items-center min-h-[44px] px-3.5 rounded-xl text-sm font-medium text-[#1D1D1F] hover:bg-[#F5F5F7]"
          >
            Players
          </Link>
          <Link
            to="/build/IPL"
            onClick={() => setMobileOpen(false)}
            className="flex items-center min-h-[44px] px-3.5 rounded-xl text-sm font-medium text-[#1D1D1F] hover:bg-[#F5F5F7]"
          >
            Squad Builder
          </Link>
          <Link
            to="/my-squads"
            onClick={() => setMobileOpen(false)}
            className="flex items-center min-h-[44px] px-3.5 rounded-xl text-sm font-medium text-[#1D1D1F] hover:bg-[#F5F5F7]"
          >
            My Squads
          </Link>
          <Link
            to="/admin"
            onClick={() => setMobileOpen(false)}
            className="flex items-center min-h-[44px] px-3.5 rounded-xl text-sm font-medium text-[#1D1D1F] hover:bg-[#F5F5F7]"
          >
            Admin Console
          </Link>
          <div className="pt-2 border-t border-black/[0.08]">
            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full apple-btn-secondary min-h-[44px] px-4 py-2.5 text-xs"
              >
                Sign Out ({user.email})
              </button>
            ) : (
              <Link
                to="/auth"
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-center w-full apple-btn-primary min-h-[44px] px-4 py-2.5 text-xs"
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
