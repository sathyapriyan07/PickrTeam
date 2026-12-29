import { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion, type Transition } from 'motion/react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import type { CSSProperties } from 'react';
import { PillNavTabs } from '../ui/PillNavTabs';
import { formatPlayerTeamSeasons } from '../../lib/playerTeamSeasons';
import { sanitizeUrl } from '../../lib/constants';
import type { PlayerTeamSummary } from '../../types/database';
import './PlayerTeamPerformanceStack.css';

export interface PlayerTeamPerformance {
  label: string;
  shortCode: string;
  logoUrl: string | null;
  matches: number;
  innings: number;
  ballsBowled: number;
  bowlingStrikeRate: number;
  bestBowling: { wickets: number; runsConceded: number } | null;
  threeWicketHauls: number;
  fourWicketHauls: number;
  fiveWicketHauls: number;
  ballsFaced: number;
  notOuts: number;
  ducks: number;
  highestScore: number;
  playerOfTheMatch: number;
  fastestFiftyBalls: number | null;
  fastestHundredBalls: number | null;
  runs: number;
  fours: number;
  sixes: number;
  fifties: number;
  hundreds: number;
  battingAverage: number;
  strikeRate: number;
  wickets: number;
  bowlingAverage: number;
  economy: number;
}

interface PlayerTeamPerformanceStackProps {
  teams: PlayerTeamPerformance[];
  contextLabel?: 'team' | 'league';
}

export function PlayerTeamPerformanceStack({
  teams,
  contextLabel = 'team',
}: PlayerTeamPerformanceStackProps) {
  const [expanded, setExpanded] = useState(false);
  const [active, setActive] = useState(0);
  const [direction, setDirection] = useState(1);
  const [activeMetric, setActiveMetric] = useState<'batting' | 'bowling'>('batting');
  const [failedLogoUrls, setFailedLogoUrls] = useState<Set<string>>(() => new Set());
  const ref = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const count = teams.length;
  const index = Math.max(0, Math.min(active, count - 1));
  const selected = teams[index];
  const open = expanded && count > 0;
  const countLabel = `${count} ${count === 1 ? contextLabel : `${contextLabel}s`}`;
  const limit = Math.min(3, count);
  const first = Math.max(0, Math.min(index - 1, count - limit));
  const size = 30;
  const overlap = 9;
  const step = size - Math.min(size * 0.6, overlap);
  const reduce = useReducedMotion();
  const time = reduce ? 0 : 0.34;
  const spring: Transition = time
    ? { type: 'spring', duration: time, bounce: 0 }
    : { duration: 0 };
  const fade: Transition = { duration: time * 0.55 };

  const toggle = (next: boolean) => setExpanded(next);
  const select = (next: number, dir: number, focus = false) => {
    const target = (count + next) % count;
    if (target === index) return;
    setDirection(dir);
    setActive(target);
    if (focus) {
      requestAnimationFrame(() =>
        ref.current
          ?.querySelector<HTMLButtonElement>(`[data-source="${target}"]`)
          ?.focus({ preventScroll: true })
      );
    }

  };

  useEffect(() => {
    if (!open) return;
    const node = ref.current;
    if (!node) return;
    const outside = (event: PointerEvent) => {
      if (!node.contains(event.target as Node)) setExpanded(false);
    };
    const doc = node.ownerDocument;
    doc.addEventListener('pointerdown', outside);
    return () => doc.removeEventListener('pointerdown', outside);
  }, [open]);

  if (!selected) return null;

  const closedWidth = size + step * (limit - 1);
  const hasBattingStats = selected.innings > 0;
  const hasBowlingStats =
    selected.ballsBowled > 0 || selected.wickets > 0 || selected.bowlingAverage > 0;
  const bowlingStats = [
    {
      label: 'Best bowling',
      value: selected.bestBowling
        ? `${selected.bestBowling.wickets}/${selected.bestBowling.runsConceded}`
        : '—',
    },
    { label: 'Wkts', value: hasBowlingStats ? String(selected.wickets) : '—' },
    {
      label: 'Avg',
      value: selected.wickets > 0 ? selected.bowlingAverage.toFixed(2) : '—',
    },
    { label: 'Econ', value: hasBowlingStats ? selected.economy.toFixed(2) : '—' },
    {
      label: 'SR',
      value: selected.wickets > 0 ? selected.bowlingStrikeRate.toFixed(2) : '—',
    },
    { label: '3W', value: String(selected.threeWicketHauls) },
    { label: '4W', value: String(selected.fourWicketHauls) },
    { label: '5W', value: String(selected.fiveWicketHauls) },
  ];
  const battingStats = [
    { label: 'Runs', value: hasBattingStats ? String(selected.runs) : '—' },
    { label: 'HS', value: hasBattingStats ? String(selected.highestScore) : '—' },
    { label: 'Inns', value: hasBattingStats ? String(selected.innings) : '—' },
    { label: 'Not outs', value: hasBattingStats ? String(selected.notOuts) : '—' },
    { label: 'Avg', value: hasBattingStats ? selected.battingAverage.toFixed(2) : '—' },
    { label: 'SR', value: hasBattingStats ? selected.strikeRate.toFixed(2) : '—' },
    { label: 'Balls faced', value: hasBattingStats ? String(selected.ballsFaced) : '—' },
    { label: 'Ducks', value: hasBattingStats ? String(selected.ducks) : '—' },
    { label: 'Player of match', value: String(selected.playerOfTheMatch) },
    {
      label: 'Fastest 50',
      value: selected.fastestFiftyBalls === null ? '—' : `${selected.fastestFiftyBalls} balls`,
    },
    {
      label: 'Fastest 100',
      value: selected.fastestHundredBalls === null ? '—' : `${selected.fastestHundredBalls} balls`,
    },
    { label: '4s', value: String(selected.fours) },
    { label: '6s', value: String(selected.sixes) },
    { label: '50s', value: String(selected.fifties) },
    { label: '100s', value: String(selected.hundreds) },
  ];
  const visibleStats = activeMetric === 'batting' ? battingStats : bowlingStats;

  return (
    <div
      ref={ref}
      className="player-team-stack"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.preventDefault();
          toggle(false);
          trigger.current?.focus();
          return;
        }
        if (!open || !['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const dir = event.key === 'ArrowRight' || event.key === 'End' ? 1 : -1;
        select(
          event.key === 'Home' ? 0 : event.key === 'End' ? count - 1 : index + dir,
          dir,
          (event.target as HTMLElement).hasAttribute('data-source')
        );
      }}
      style={{ '--pt-closed-width-px': `${closedWidth + 138}px` } as CSSProperties}
    >
      <motion.div
        className="player-team-stack__panel"
        initial={false}
        animate={{
          width: open ? '100%' : 'var(--pt-compact-width)',
          borderRadius: open ? 22 : Math.min(22, (size + 20) / 2),
        }}
        transition={spring}
      >
        <div className="player-team-stack__bar">
          <button
            type="button"
            ref={trigger}
            className="player-team-stack__tap player-team-stack__toggle"
            aria-expanded={open}
            aria-controls={id}
            aria-label={open ? `Collapse ${contextLabel} performance` : countLabel}
            onClick={() => toggle(!open)}
          >
            <motion.span
              className="player-team-stack__label"
              aria-hidden="true"
              style={{ paddingLeft: closedWidth + 12 }}
              initial={false}
              animate={{ opacity: open ? 0 : 1, x: open ? 10 : 0 }}
              transition={{ duration: time * 0.28, delay: open ? 0 : time * 0.32 }}
            >
              {countLabel}
            </motion.span>
            <motion.span
              className="player-team-stack__collapse"
              initial={false}
              animate={{ rotate: open ? 180 : 0 }}
              transition={spring}
            >
              <ChevronDown size={17} strokeWidth={1.9} aria-hidden="true" />
            </motion.span>
          </button>
          {teams.slice(first, first + limit).map((team, offset) => {
            const teamIndex = first + offset;
            const chosen = teamIndex === index;
            const logoUrl =
              team.logoUrl && !failedLogoUrls.has(team.logoUrl) ? team.logoUrl : null;
            return (
              <motion.button
                type="button"
                key={`${team.label}-${teamIndex}`}
                className="player-team-stack__tap player-team-stack__mark"
                data-source={teamIndex}
                aria-label={team.label}
                aria-hidden={!open}
                disabled={!open}
                tabIndex={chosen && open ? 0 : -1}
                aria-pressed={chosen}
                style={{ zIndex: limit - offset, pointerEvents: open ? 'auto' : 'none' }}
                initial={false}
                animate={{
                  x: offset * (open ? size + 8 : step),
                  scale: open && !chosen ? 0.9 : 1,
                  opacity: open && !chosen ? 0.65 : 1,
                }}
                whileHover={!reduce && open ? { scale: 1.04, opacity: 1 } : undefined}
                whileTap={reduce ? undefined : { scale: 0.92 }}
                transition={spring}
                onClick={() => select(teamIndex, Math.sign(teamIndex - index))}
              >
                <span
                  className={`player-team-stack__icon${logoUrl ? ' player-team-stack__icon--logo' : ''}`}
                  aria-hidden="true"
                >
                  {logoUrl ? (
                    <img
                      src={logoUrl}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedLogoUrls((previous) => new Set(previous).add(logoUrl))
                      }
                    />
                  ) : (
                    team.shortCode
                  )}
                </span>
                <motion.span
                  className="player-team-stack__active"
                  aria-hidden="true"
                  initial={false}
                  animate={{ scaleX: open && chosen ? 1 : 0 }}
                  transition={spring}
                />
              </motion.button>
            );
          })}
          <motion.div
            className="player-team-stack__navigation"
            aria-hidden={!open || count === 1}
            initial={false}
            inert={!open || count === 1}
            animate={{ opacity: open && count > 1 ? 1 : 0, x: open ? 0 : 10 }}
            transition={{ duration: time * 0.32, delay: open ? time * 0.26 : 0 }}
          >
            <button
              type="button"
              className="player-team-stack__tap player-team-stack__arrow"
              aria-label="Previous team"
              onClick={() => select(index - 1, -1)}
            >
              <ChevronLeft size={17} strokeWidth={1.9} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="player-team-stack__tap player-team-stack__arrow"
              aria-label="Next team"
              onClick={() => select(index + 1, 1)}
            >
              <ChevronRight size={17} strokeWidth={1.9} aria-hidden="true" />
            </button>
          </motion.div>
        </div>
        <motion.div
          id={id}
          className="player-team-stack__clip"
          aria-hidden={!open}
          initial={false}
          animate={{ gridTemplateRows: open ? '1fr' : '0fr', opacity: open ? 1 : 0 }}
          transition={{ ...spring, opacity: fade }}
          inert={!open}
        >
          <div className="player-team-stack__body">
            <div className="player-team-stack__page">
              <div className="player-team-stack__card" aria-live="polite">
                <AnimatePresence mode="popLayout" initial={false} custom={direction}>
                  <motion.span
                    key={index}
                    className="player-team-stack__slide"
                    custom={direction}
                    initial={{ opacity: 0, x: reduce ? 0 : direction * 26 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit="leave"
                    variants={{
                      leave: (dir: number) => ({
                        opacity: 0,
                        x: reduce ? 0 : -dir * 22,
                        pointerEvents: 'none',
                        transition: { duration: time * 0.36 },
                      }),
                    }}
                    transition={{ ...spring, opacity: fade }}
                  >
                    <span className="player-team-stack__meta">
                      <span>{selected.matches} {selected.matches === 1 ? 'match' : 'matches'}</span>
                      <span>
                        {index + 1} / {count}
                      </span>
                    </span>
                    <span className="player-team-stack__headline">{selected.label}</span>
                    <PillNavTabs
                      ariaLabel="Team performance statistic"
                      items={[
                        { key: 'batting', label: 'Batting' },
                        { key: 'bowling', label: 'Bowling' },
                      ]}
                      selectedKey={activeMetric}
                      onSelectionChange={(key) =>
                        setActiveMetric(key === 'bowling' ? 'bowling' : 'batting')
                      }
                      collapse="never"
                      size="sm"
                      className="player-team-stack__metric-tabs"
                    />
                    <div className="player-team-stack__stats">
                      <section
                        aria-label={
                          activeMetric === 'batting' ? 'Batting performance' : 'Bowling performance'
                        }
                      >
                        <dl>
                          {visibleStats.map((stat) => (
                            <div key={stat.label}>
                              <dt>{stat.label}</dt>
                              <dd>{stat.value}</dd>
                            </div>
                          ))}
                        </dl>
                      </section>
                    </div>
                  </motion.span>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}

export function PlayerTeamSeasonStack({ teams }: { teams: PlayerTeamSummary[] }) {
  const [expanded, setExpanded] = useState(false);
  const [failedLogoUrls, setFailedLogoUrls] = useState<Set<string>>(() => new Set());
  const ref = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const count = teams.length;
  const countLabel = `${count} ${count === 1 ? 'team' : 'teams'}`;
  const limit = Math.min(3, count);
  const size = 30;
  const step = size - 9;
  const closedWidth = size + step * (limit - 1);
  const reduce = useReducedMotion();
  const time = reduce ? 0 : 0.34;
  const spring: Transition = time
    ? { type: 'spring', duration: time, bounce: 0 }
    : { duration: 0 };
  const open = expanded && count > 0;

  useEffect(() => {
    if (!open) return;
    const node = ref.current;
    if (!node) return;
    const outside = (event: PointerEvent) => {
      if (!node.contains(event.target as Node)) setExpanded(false);
    };
    const doc = node.ownerDocument;
    doc.addEventListener('pointerdown', outside);
    return () => doc.removeEventListener('pointerdown', outside);
  }, [open]);

  if (!count) return null;

  return (
    <div
      ref={ref}
      className="player-team-stack"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.preventDefault();
          setExpanded(false);
          trigger.current?.focus();
        }
      }}
      style={{ '--pt-closed-width-px': `${closedWidth + 138}px` } as CSSProperties}
    >
      <motion.div
        className="player-team-stack__panel"
        initial={false}
        animate={{
          width: open ? '100%' : 'var(--pt-compact-width)',
          borderRadius: open ? 22 : Math.min(22, (size + 20) / 2),
        }}
        transition={spring}
      >
        <div className="player-team-stack__bar">
          <button
            type="button"
            ref={trigger}
            className="player-team-stack__tap player-team-stack__toggle"
            aria-expanded={open}
            aria-controls={id}
            aria-label={open ? 'Collapse teams' : countLabel}
            onClick={() => setExpanded((value) => !value)}
          >
            <span
              className="player-team-stack__label"
              aria-hidden="true"
              style={{ paddingLeft: closedWidth + 12 }}
            >
              {countLabel}
            </span>
            <span className="player-team-stack__collapse" aria-hidden="true">
              <ChevronDown size={17} strokeWidth={1.9} />
            </span>
          </button>
          {teams.slice(0, limit).map((team, index) => {
            const logoUrl = sanitizeUrl(team.logo_url);
            const visibleLogoUrl =
              logoUrl && !failedLogoUrls.has(logoUrl) ? logoUrl : null;
            return (
              <span
                key={team.id}
                className="player-team-stack__mark"
                aria-hidden="true"
                style={{
                  zIndex: limit - index,
                  transform: `translateX(${index * step}px)`,
                }}
              >
                <span
                  className={`player-team-stack__icon${visibleLogoUrl ? ' player-team-stack__icon--logo' : ''}`}
                >
                  {visibleLogoUrl ? (
                    <img
                      src={visibleLogoUrl}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedLogoUrls((previous) => new Set(previous).add(visibleLogoUrl))
                      }
                    />
                  ) : (
                    team.short_code
                  )}
                </span>
              </span>
            );
          })}
        </div>
        <motion.div
          id={id}
          className="player-team-stack__clip"
          aria-hidden={!open}
          initial={false}
          animate={{ gridTemplateRows: open ? '1fr' : '0fr', opacity: open ? 1 : 0 }}
          transition={{ ...spring, opacity: { duration: time * 0.55 } }}
          inert={!open}
        >
          <div className="player-team-stack__body">
            <div className="player-team-stack__page">
              <div className="player-team-stack__membership-list">
                {teams.map((team) => {
                  const logoUrl = sanitizeUrl(team.logo_url);
                  const visibleLogoUrl =
                    logoUrl && !failedLogoUrls.has(logoUrl) ? logoUrl : null;
                  const seasons = formatPlayerTeamSeasons(team.seasons);
                  return (
                    <div key={team.id} className="player-team-stack__membership-row">
                      <span
                        className={`player-team-stack__icon player-team-stack__membership-logo${visibleLogoUrl ? ' player-team-stack__icon--logo' : ''}`}
                        aria-hidden="true"
                      >
                        {visibleLogoUrl ? (
                          <img
                            src={visibleLogoUrl}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedLogoUrls((previous) =>
                                new Set(previous).add(visibleLogoUrl)
                              )
                            }
                          />
                        ) : (
                          team.short_code
                        )}
                      </span>
                      <span className="player-team-stack__membership-copy">
                        <span className="player-team-stack__membership-name">{team.name}</span>
                        {seasons && (
                          <span className="player-team-stack__membership-seasons">
                            {seasons}
                          </span>
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}
