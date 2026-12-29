import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Moon, Settings, Sun } from 'lucide-react';
import type { ElementType, SVGProps } from 'react';
import { useTheme } from '../context/ThemeContext';
import './mobile-action-navbar.css';

function Receipt01(props: SVGProps<SVGSVGElement>) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" {...props}>
      <path
        d="M7 8h6m-6 4h6m-6 4h3m7-5v8a2 2 0 0 0 2 2m-2-10V4.971c0-.442 0-.663-.04-.821a1.3 1.3 0 0 0-1.46-.963c-.162.025-.365.112-.771.286a6 6 0 0 1-.491.199 3 3 0 0 1-1.511.095 6 6 0 0 1-.512-.134l-.896-.256c-.49-.14-.736-.21-.986-.238a3 3 0 0 0-.666 0c-.25.028-.495.098-.986.238l-.896.256c-.256.073-.384.11-.512.135a3 3 0 0 1-1.51-.096 6 6 0 0 1-.492-.199c-.406-.174-.61-.26-.77-.286a1.3 1.3 0 0 0-1.46.963C3 4.308 3 4.529 3 4.97V15.4c0 1.96 0 2.94.381 3.688a3.5 3.5 0 0 0 1.53 1.53C5.66 21 6.64 21 8.6 21H19m-2-10h2.4c.56 0 .84 0 1.054.11a1 1 0 0 1 .437.436C21 11.76 21 12.04 21 12.6V19a2 2 0 0 1-2 2"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
      />
    </svg>
  );
}

function HomeDefault(props: SVGProps<SVGSVGElement>) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" {...props}>
      <path
        d="M3 12.759c0-1.017 0-1.526.119-2.002a4 4 0 0 1 .513-1.19c.265-.414.634-.763 1.374-1.461l2.6-2.456c1.546-1.46 2.32-2.19 3.201-2.466a4 4 0 0 1 2.386 0c.882.275 1.655 1.006 3.201 2.466l2.6 2.456c.74.698 1.11 1.047 1.374 1.46a4 4 0 0 1 .513 1.191c.119.476.119.985.119 2.002v3.574c0 1.085 0 1.628-.12 2.073a3.5 3.5 0 0 1-2.474 2.475c-.445.119-.988.119-2.073.119-.31 0-.465 0-.592-.034a1 1 0 0 1-.707-.707C15 20.132 15 19.977 15 19.667V17c0-.465 0-.697-.03-.891a2.5 2.5 0 0 0-2.079-2.078C12.697 14 12.464 14 12 14s-.697 0-.891.03a2.5 2.5 0 0 0-2.079 2.08C9 16.303 9 16.535 9 17v2.667c0 .31 0 .465-.034.592a1 1 0 0 1-.707.707C8.132 21 7.977 21 7.667 21c-1.085 0-1.628 0-2.073-.12a3.5 3.5 0 0 1-2.475-2.474C3 17.96 3 17.418 3 16.333z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
      />
    </svg>
  );
}

function PlaylistDefault(props: SVGProps<SVGSVGElement>) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" {...props}>
      <path
        d="M5 6h14M7 2.001 17 2M7 22h10c1.4 0 2.1 0 2.635-.273a2.5 2.5 0 0 0 1.092-1.092C21 20.1 21 19.4 21 18v-4c0-1.4 0-2.1-.273-2.635a2.5 2.5 0 0 0-1.092-1.092C19.1 10 18.4 10 17 10H7c-1.4 0-2.1 0-2.635.273a2.5 2.5 0 0 0-1.093 1.092C3 11.9 3 12.6 3 14v4c0 1.4 0 2.1.272 2.635a2.5 2.5 0 0 0 1.093 1.092C4.9 22 5.6 22 7 22Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
      />
    </svg>
  );
}

function UserRectangle(props: SVGProps<SVGSVGElement>) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" {...props}>
      <path
        d="M18.974 19.36v-.003A3.357 3.357 0 0 0 15.617 16H8.383a3.357 3.357 0 0 0-3.357 3.357v.003m13.948 0q.31-.376.535-.817C20 17.58 20 16.32 20 13.8v-3.6c0-2.52 0-3.78-.49-4.743a4.5 4.5 0 0 0-1.967-1.967C16.58 3 15.32 3 12.8 3h-1.6c-2.52 0-3.78 0-4.743.49A4.5 4.5 0 0 0 4.49 5.457C4 6.42 4 7.68 4 10.2v3.6c0 2.52 0 3.78.49 4.743q.226.44.536.817m13.948 0a4.5 4.5 0 0 1-1.431 1.15C16.58 21 15.32 21 12.8 21h-1.6c-2.52 0-3.78 0-4.743-.49a4.5 4.5 0 0 1-1.43-1.15M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
      />
    </svg>
  );
}

function DownloaderIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" {...props}>
      <path d="M12.5 2a7.5 7.5 0 0 1 6.627 3.986 44 44 0 0 0 .343.632l.002.003q0 .003 0 0l.006.01a.4.4 0 0 0 .067.068l.125.09c.116.082.278.193.506.35A6.5 6.5 0 0 1 23 12.5a6.47 6.47 0 0 1-1.42 4.055c-.312.391-.468.586-.701.685-.284.12-.35.125-.647.046-.245-.065-.887-.67-2.173-1.881a3 3 0 0 0-.853-.566c-1.18-.519-1.769-.778-1.896-.899-.093-.089-.134-.124-.162-.167-.029-.044-.045-.095-.088-.217-.06-.164-.06-.463-.06-1.059v-.28a3 3 0 0 0-6 0v.28c0 .596 0 .895-.06 1.06-.043.12-.06.172-.088.216-.028.043-.069.078-.162.167-.127.121-.717.38-1.896.899a3 3 0 0 0-1.178.926c-.988 1.29-1.482 1.936-1.728 2.039-.28.117-.39.123-.68.034-.255-.079-.411-.246-.724-.58A5.48 5.48 0 0 1 1 13.5a5.5 5.5 0 0 1 2.609-4.68c.475-.294.824-.51 1.068-.664a11 11 0 0 0 .325-.215.3.3 0 0 0 .046-.055l.004-.005.02-.041c.023-.051.055-.124.099-.228.082-.198.193-.473.344-.848A7.5 7.5 0 0 1 12.5 2Z" fill="currentColor" />
      <path d="M13.145 21.626a1.94 1.94 0 0 1-2.29 0 20 20 0 0 1-3.625-3.402 1 1 0 0 1 1.54-1.275c.669.807 1.415 1.56 2.23 2.249v-6.981a1 1 0 1 1 2 0v6.98a18 18 0 0 0 2.23-2.248 1 1 0 0 1 1.54 1.275 20 20 0 0 1-3.625 3.402Z" fill="currentColor" />
    </svg>
  );
}

function ResultsIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" {...props}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M8 1a1 1 0 0 1 1 1v1.04C9.805 3 10.759 3 11.916 3h.168c1.157 0 2.111 0 2.916.04V2a1 1 0 1 1 2 0v1.305q.35.092.679.228a7 7 0 0 1 3.788 3.788c.318.768.439 1.605.491 2.628.042.813.042 1.802.042 3.025v.063c0 1.366 0 2.443-.06 3.314-.06.888-.186 1.634-.473 2.328a7 7 0 0 1-3.788 3.788c-.694.287-1.44.413-2.328.474-.87.059-1.948.059-3.314.059h-.074c-1.366 0-2.443 0-3.314-.06-.888-.06-1.634-.186-2.328-.473a7 7 0 0 1-3.788-3.788c-.287-.694-.413-1.44-.474-2.328C2 15.481 2 14.404 2 13.037v-.063c0-1.223 0-2.212.042-3.025.052-1.023.173-1.86.49-2.628a7 7 0 0 1 3.79-3.788A5 5 0 0 1 7 3.305V2a1 1 0 0 1 1-1Zm7.814 11.272a1 1 0 1 0-1.128-1.652 15.3 15.3 0 0 0-3.939 3.884l-1.29-1.29a1 1 0 1 0-1.414 1.415l2.174 2.172a1 1 0 0 0 1.575-.21c.987-1.727 2.37-3.19 4.022-4.319Z"
        fill="currentColor"
      />
    </svg>
  );
}

export type QuickAction = {
  label: string;
  icon: ElementType;
  to?: string;
};

export type MobileActionNavbarProps = {
  onAction?: (action: QuickAction) => void;
  actions?: QuickAction[];
};

const tabs = [
  { label: 'Home', to: '/', icon: HomeDefault },
  { label: 'Leagues', to: '/leagues', icon: Receipt01 },
  { label: 'Teams', to: '/teams', icon: PlaylistDefault },
  { label: 'Players', to: '/players', icon: UserRectangle },
];

const defaultActions: QuickAction[] = [
  { label: 'Players', icon: UserRectangle, to: '/players' },
  { label: 'Downloader', icon: DownloaderIcon, to: '/downloader' },
  { label: 'Results', icon: ResultsIcon, to: '/results' },
  { label: 'Leagues', icon: Receipt01, to: '/leagues' },
  { label: 'Teams', icon: PlaylistDefault, to: '/teams' },
  { label: 'Settings', icon: Settings, to: '/admin' },
  { label: 'Theme', icon: Moon },
];

export function MobileActionNavbar({ onAction, actions = defaultActions }: MobileActionNavbarProps) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { isDark, toggleTheme } = useTheme();
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  useEffect(() => setOpen(false), [location.pathname]);

  const chooseAction = (action: QuickAction) => {
    setSelected(action.label);
    onAction?.(action);
    if (action.label === 'Theme') toggleTheme();
    window.setTimeout(() => {
      setOpen(false);
      if (action.to) navigate(action.to);
      window.setTimeout(() => setSelected(null), 320);
    }, 320);
  };

  return (
    <div className="mobile-action-root" ref={rootRef}>
      {open && <button className="mobile-action-scrim" aria-label="Close quick actions" onClick={() => setOpen(false)} />}
      <div className={`mobile-action-shell${open ? ' is-open' : ''}`}>
        <section id="mobile-quick-actions" className="mobile-action-panel" aria-label="Quick actions" aria-hidden={!open}>
          <div className={`mobile-action-grid${actions.length <= 8 ? ' is-compact' : ''}`}>
            {actions.slice(0, 12).map((action, index) => {
              const Icon = action.label === 'Theme' ? (isDark ? Sun : Moon) : action.icon;
              return (
                <button
                  key={`${action.label}-${index}`}
                  type="button"
                  className={`mobile-action-item${selected === action.label ? ' is-selected' : ''}`}
                  style={{ '--action-index': index } as React.CSSProperties}
                  aria-label={action.label === 'Theme' ? `Switch to ${isDark ? 'light' : 'dark'} theme` : action.label}
                  aria-pressed={action.label === 'Theme' ? isDark : undefined}
                  title={action.label === 'Theme' ? `Switch to ${isDark ? 'light' : 'dark'} theme` : action.label}
                  tabIndex={open ? 0 : -1}
                  onClick={() => chooseAction(action)}
                >
                  <Icon aria-hidden="true" />
                  {selected === action.label && <span className="mobile-action-dot" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </section>

        <nav className="mobile-action-dock" aria-label="Primary navigation">
          <span
            className="mobile-action-active"
            style={{ '--active-index': Math.max(0, tabs.findIndex((tab) => tab.to === location.pathname)) } as React.CSSProperties}
            aria-hidden="true"
          />
          {tabs.map(({ label, to, icon: Icon }) => (
            <button
              key={label}
              type="button"
              className={`mobile-action-tab${location.pathname === to ? ' is-current' : ''}`}
              aria-label={label}
              aria-current={location.pathname === to ? 'page' : undefined}
              onClick={() => { setOpen(false); navigate(to); }}
            >
              <Icon aria-hidden="true" />
            </button>
          ))}
        </nav>

        <button
          type="button"
          className="mobile-action-toggle"
          aria-label={open ? 'Close quick actions' : 'Open quick actions'}
          aria-expanded={open}
          aria-controls="mobile-quick-actions"
          onClick={() => setOpen((value) => !value)}
        >
          <svg className="mobile-action-plus-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M12 15v-3m0 0V9m0 3H9m3 0h3m6.15 0a9.15 9.15 0 1 1-18.3 0 9.15 9.15 0 0 1 18.3 0Z"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
            />
          </svg>
        </button>
      </div>
    </div>
  );
}
