import { useState, type FormEvent } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { ChevronDown, Menu, Moon, Search, Sun, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

function PlayerSearch({ id, onSearch }: { id: string; onSearch: (query: string) => void }) {
  const [query, setQuery] = useState('');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanQuery = query.trim();
    if (cleanQuery) onSearch(cleanQuery);
  }

  return (
    <form onSubmit={submit} role="search" className="relative w-full min-w-0 md:max-w-56 xl:max-w-64">
      <label htmlFor={id} className="visually-hidden">Find a player by name or code</label>
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <input
        id={id}
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Player or team"
        className="h-10 w-full rounded-[var(--radius-card)] border border-border bg-card pl-9 pr-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
      />
    </form>
  );
}

export function Navbar() {
  const { user, signOut } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex min-h-10 items-center whitespace-nowrap border-b-2 px-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${
      isActive
        ? 'border-primary bg-primary text-primary-foreground'
        : 'border-transparent text-foreground hover:border-rule-2 hover:bg-paper-2'
    }`;
  const mobileNavLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-11 items-center border-l-2 px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${
      isActive
        ? 'border-primary bg-primary text-primary-foreground'
        : 'border-transparent text-foreground hover:border-rule-2 hover:bg-paper-2'
    }`;

  const handleSignOut = async () => {
    await signOut();
    setMobileOpen(false);
    navigate('/');
  };
  const handleSearch = (query: string) => {
    setMobileOpen(false);
    navigate(`/players?q=${encodeURIComponent(query)}`);
  };

  return (
    <header className="sticky top-0 z-40 border-b-2 border-rule-2 bg-background">
      <div className="mx-auto flex min-h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:gap-5">
        <Link to="/" className="shrink-0 font-display text-xl font-extrabold uppercase leading-none tracking-tight text-foreground sm:text-2xl">
          the20twenty
        </Link>

        <PlayerSearch id="desktop-player-search" onSearch={handleSearch} />

        <nav className="hidden items-stretch gap-1 lg:flex" aria-label="Main navigation">
          <NavLink to="/" end className={navLinkClass}>Home</NavLink>
          <NavLink to="/leagues" className={navLinkClass}>Leagues</NavLink>
          <NavLink to="/teams" className={navLinkClass}>Teams</NavLink>
          <NavLink to="/players" className={navLinkClass}>Players</NavLink>
          <NavLink to="/results" className={navLinkClass}>Results</NavLink>
          <details className="group relative flex items-center">
            <summary className="flex min-h-10 cursor-pointer list-none items-center gap-1 border-b-2 border-transparent px-2 text-sm text-foreground transition-colors hover:border-rule-2 hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-offset-2">
              Tools <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="absolute right-0 top-full z-50 mt-1 min-w-44 border border-rule-2 border-t-2 bg-paper-2 p-1 shadow-none">
              <NavLink to="/downloader" className={({ isActive }) => `block px-3 py-2 text-sm ${isActive ? 'bg-primary text-primary-foreground' : 'hover:bg-paper-3'}`}>Scorecard downloader</NavLink>
              <NavLink to="/admin" className={({ isActive }) => `block px-3 py-2 text-sm ${isActive ? 'bg-primary text-primary-foreground' : 'hover:bg-paper-3'}`}>Admin</NavLink>
            </div>
          </details>
        </nav>

        <div className="flex shrink-0 items-center gap-1">
          <button type="button" onClick={toggleTheme} aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'} title={isDark ? 'Switch to light theme' : 'Switch to dark theme'} className="inline-flex h-10 w-10 items-center justify-center border border-rule-2 bg-paper-2 text-foreground transition-colors hover:bg-paper-3 focus-visible:outline-2 focus-visible:outline-offset-2">
            {isDark ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
          </button>
          {user ? (
            <button type="button" onClick={handleSignOut} className="hidden min-h-10 border-2 border-ink px-3 font-display text-sm font-extrabold uppercase md:inline-flex md:items-center">Sign out</button>
          ) : (
            <Link to="/auth" className="hidden min-h-10 items-center border-2 border-ink px-3 font-display text-sm font-extrabold uppercase md:inline-flex">Sign in</Link>
          )}
          <button type="button" onClick={() => setMobileOpen((prev) => !prev)} className="inline-flex h-10 w-10 items-center justify-center border border-rule-2 text-foreground transition-colors hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-offset-2 lg:hidden" aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={mobileOpen}>
            {mobileOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="space-y-2 border-t border-rule bg-paper px-4 py-3 lg:hidden">
          <PlayerSearch id="mobile-player-search" onSearch={handleSearch} />
          <nav className="grid grid-cols-2 gap-x-3" aria-label="Mobile navigation">
            <NavLink to="/" end onClick={() => setMobileOpen(false)} className={mobileNavLinkClass}>Home</NavLink>
            <NavLink to="/leagues" onClick={() => setMobileOpen(false)} className={mobileNavLinkClass}>Leagues</NavLink>
            <NavLink to="/teams" onClick={() => setMobileOpen(false)} className={mobileNavLinkClass}>Teams</NavLink>
            <NavLink to="/players" onClick={() => setMobileOpen(false)} className={mobileNavLinkClass}>Players</NavLink>
            <NavLink to="/results" onClick={() => setMobileOpen(false)} className={mobileNavLinkClass}>Results</NavLink>
            <NavLink to="/downloader" onClick={() => setMobileOpen(false)} className={mobileNavLinkClass}>Downloader</NavLink>
            <NavLink to="/admin" onClick={() => setMobileOpen(false)} className={mobileNavLinkClass}>Admin</NavLink>
            {user ? (
              <button type="button" onClick={handleSignOut} className="min-h-11 border-l-2 border-transparent px-3 text-left text-sm text-foreground hover:bg-paper-2">Sign out ({user.email})</button>
            ) : (
              <Link to="/auth" onClick={() => setMobileOpen(false)} className="flex min-h-11 items-center border-l-2 border-transparent px-3 text-sm text-foreground hover:bg-paper-2">Sign in / Sign up</Link>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
