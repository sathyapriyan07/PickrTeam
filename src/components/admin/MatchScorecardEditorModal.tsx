import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowLeftRight,
  Calculator,
  Check,
  Link2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  useMatchScorecard,
  useRecalculatePlayerStatsMutation,
  useSaveMatchScorecardMutation,
  type SaveScorecardInningsInput,
} from '../../hooks/useMatchQueries';
import { oversToBalls } from '../../lib/scorecardParsers';
import { getDisplayCompetitionName, getMatchDisplayFormat } from '../../lib/resultsLeague';
import { normalizePlayerName as normalizeMatchedPlayerName } from '../../lib/playerMatcher';
import type {
  CricketMatch,
  MatchStatus,
  Player,
} from '../../types/database';

interface MatchScorecardEditorModalProps {
  match: CricketMatch;
  players: Player[];
  onClose: () => void;
  onSaved?: (message: string) => void;
}

type EditorSubTab = 'batting' | 'bowling' | 'timeline';

interface PlayerSearchInputProps {
  players: Player[];
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className: string;
  disabled?: boolean;
}

interface InlineSearchDropdownProps {
  options: readonly string[];
  searchTextByOption?: ReadonlyMap<string, string>;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className: string;
  disabled?: boolean;
  allowCustom?: boolean;
  showAllOnFocus?: boolean;
}

interface PlayerSearchMenuPosition {
  left: number;
  top: number;
  width: number;
  maxHeight: number;
}

const DISMISSAL_KINDS = [
  'not out',
  'caught',
  'bowled',
  'lbw',
  'run out',
  'stumped',
  'caught and bowled',
  'hit wicket',
  'retired hurt',
  'retired out',
  'obstructing the field',
  'did not bat',
] as const;

const STATUS_OPTIONS: MatchStatus[] = ['Scheduled', 'Live', 'Completed', 'Abandoned'];

interface BattingRowDraft {
  localId: string;
  player_id: string | null;
  player_name: string;
  dismissal_kind: string;
  dismissal_text: string;
  bowler_player_id: string | null;
  bowler_name: string;
  fielder_player_id: string | null;
  fielder_name: string;
  runs: string;
  balls: string;
  fours: string;
  sixes: string;
  customDismissalText: boolean;
}

interface BowlingRowDraft {
  localId: string;
  player_id: string | null;
  player_name: string;
  overs: string;
  maidens: string;
  runs_conceded: string;
  wickets: string;
  wides: string;
  no_balls: string;
  dots: string;
}

interface FowRowDraft {
  localId: string;
  wicket_number: string;
  score: string;
  overs: string;
  out_player_id: string | null;
  out_player_name: string;
}

interface PartnershipRowDraft {
  localId: string;
  wicket_number: string;
  batter1_player_id: string | null;
  batter1_name: string;
  batter2_player_id: string | null;
  batter2_name: string;
  runs: string;
  balls: string;
  batter1_runs: string;
  batter2_runs: string;
}

interface InningsDraft {
  localId: string;
  id?: string;
  innings_number: number;
  batting_team_name: string;
  bowling_team_name: string;
  total_runs: string;
  total_wickets: string;
  overs: string;
  target_runs: string;
  declared: boolean;
  super_over: boolean;
  extras: {
    byes: string;
    leg_byes: string;
    wides: string;
    no_balls: string;
    penalty: string;
  };
  batting: BattingRowDraft[];
  bowling: BowlingRowDraft[];
  fall_of_wickets: FowRowDraft[];
  partnerships: PartnershipRowDraft[];
}

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}-${Date.now().toString(36)}`;
}

function toInt(val: string): number {
  const n = Math.floor(Number(val));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function computeDismissalText(
  kind: string,
  bowler: string,
  fielder: string
): string {
  const k = kind.trim().toLowerCase();
  const b = bowler.trim();
  const f = fielder.trim();
  if (!k || k === 'not out') return 'not out';
  if (k === 'did not bat') return 'did not bat';
  if (k === 'bowled') return b ? `b ${b}` : 'bowled';
  if (k === 'lbw') return b ? `lbw b ${b}` : 'lbw';
  if (k === 'caught and bowled') return b ? `c & b ${b}` : 'c & b';
  if (k === 'caught') {
    if (f && b) return `c ${f} b ${b}`;
    if (b) return `c & b ${b}`;
    return f ? `c ${f}` : 'caught';
  }
  if (k === 'stumped') {
    if (f && b) return `st ${f} b ${b}`;
    return f ? `st ${f}` : 'stumped';
  }
  if (k === 'run out') return f ? `run out (${f})` : 'run out';
  if (k === 'hit wicket') return b ? `hit wicket b ${b}` : 'hit wicket';
  return k;
}

function computeStrikeRate(runs: number, balls: number): number {
  if (balls <= 0) return 0;
  return Number(((runs / balls) * 100).toFixed(2));
}

function computeEconomy(runs: number, overs: string): number {
  const balls = oversToBalls(overs);
  if (balls <= 0) return 0;
  return Number((runs / (balls / 6)).toFixed(2));
}

function computeRunRate(totalRuns: number, overs: string): number {
  const balls = oversToBalls(overs);
  if (balls <= 0) return 0;
  return Number((totalRuns / (balls / 6)).toFixed(2));
}

type PartnershipCalculationResult =
  | { ok: true; partnerships: PartnershipRowDraft[] }
  | { ok: false; error: string };

function normalizePlayerName(name: string): string {
  return name.trim().toLocaleLowerCase().replace(/\s+/g, ' ');
}

function parseScorecardOvers(overs: string): number | null {
  const normalized = overs.trim();
  if (!/^\d+(?:\.[0-5])?$/.test(normalized)) return null;
  return oversToBalls(normalized);
}

function parseFallOfWicketOvers(overs: string): number | null {
  const normalized = overs.trim();
  const match = normalized.match(/^(\d+)(?:\.([0-6]))?$/);
  if (!match) return null;
  return Number(match[1]) * 6 + Number(match[2] ?? 0);
}

function calculatePartnershipsFromFallOfWickets(
  innings: InningsDraft,
  resolvePlayerId: (name: string) => string | null
): PartnershipCalculationResult {
  const batters = innings.batting.filter(
    (batter) =>
      batter.player_name.trim() &&
      batter.dismissal_kind.toLowerCase() !== 'did not bat'
  );
  if (batters.length < 2) {
    return { ok: false, error: 'Add at least two batters before calculating partnerships.' };
  }

  const dismissedBatters = batters.filter((batter) => {
    const kind = batter.dismissal_kind.toLowerCase();
    return kind !== 'not out' && kind !== 'retired hurt';
  });
  const dismissedCount = dismissedBatters.length;
  if (batters.length < Math.min(dismissedCount + 2, 11)) {
    return {
      ok: false,
      error: 'Add a batting row for each batter who entered before calculating partnerships.',
    };
  }
  const wicketEntries = innings.fall_of_wickets
    .map((row, index) => ({ row, index }))
    .filter(
      ({ row }) =>
        row.out_player_name.trim() || row.score.trim() || row.overs.trim()
    )
    .map(({ row, index }) => ({
      row,
      wicketNumber: toInt(row.wicket_number) || index + 1,
    }))
    .sort((a, b) => a.wicketNumber - b.wicketNumber);

  if (wicketEntries.length !== dismissedCount) {
    return {
      ok: false,
      error: 'Add a complete fall-of-wicket entry for each dismissed batter first.',
    };
  }
  if (wicketEntries.some((entry, index) => entry.wicketNumber !== index + 1)) {
    return {
      ok: false,
      error: 'Fall-of-wicket numbers must be sequential before calculating partnerships.',
    };
  }

  const inningsRunsText = innings.total_runs.trim();
  const enteredRuns = Number(inningsRunsText);
  if (inningsRunsText && (!/^\d+$/.test(inningsRunsText) || !Number.isInteger(enteredRuns))) {
    return { ok: false, error: 'Enter a valid innings total before calculating partnerships.' };
  }
  const battingRuns =
    innings.batting
      .filter(
        (batter) =>
          batter.player_name.trim() &&
          batter.dismissal_kind.toLowerCase() !== 'did not bat'
      )
      .reduce((sum, batter) => sum + toInt(batter.runs), 0) +
    toInt(innings.extras.byes) +
    toInt(innings.extras.leg_byes) +
    toInt(innings.extras.wides) +
    toInt(innings.extras.no_balls) +
    toInt(innings.extras.penalty);
  const inningsRuns = enteredRuns > 0 ? enteredRuns : battingRuns;
  const enteredBalls = parseScorecardOvers(innings.overs);
  if (innings.overs.trim() && enteredBalls === null) {
    return { ok: false, error: 'Enter valid innings overs before calculating partnerships.' };
  }
  const bowlingBalls = innings.bowling.reduce(
    (sum, bowler) => sum + oversToBalls(bowler.overs),
    0
  );
  const inningsBalls =
    enteredBalls !== null && enteredBalls > 0
      ? enteredBalls
      : bowlingBalls > 0
      ? bowlingBalls
      : enteredBalls;
  if (inningsBalls === null) {
    return { ok: false, error: 'Enter innings or bowling overs before calculating partnerships.' };
  }

  const fowScoresAndBalls: Array<{
    score: number;
    balls: number;
    outName: string;
    outId: string | null;
  }> = [];
  for (const { row } of wicketEntries) {
    const scoreText = row.score.trim();
    const score = Number(scoreText);
    const balls = parseFallOfWicketOvers(row.overs);
    if (!/^\d+$/.test(scoreText) || !Number.isInteger(score)) {
      return { ok: false, error: 'Enter a valid score for every fall of wicket.' };
    }
    if (balls === null || !row.overs.trim()) {
      return { ok: false, error: 'Enter valid overs for every fall of wicket.' };
    }
    if (!row.out_player_name.trim()) {
      return { ok: false, error: 'Select the dismissed batter for every fall of wicket.' };
    }
    fowScoresAndBalls.push({
      score,
      balls,
      outName: row.out_player_name,
      outId: row.out_player_id ?? resolvePlayerId(row.out_player_name),
    });
  }

  const existingByKey = new Map(
    innings.partnerships.map((partnership, index) => [
      `${toInt(partnership.wicket_number) || index + 1}:${normalizePlayerName(
        partnership.batter1_name
      )}:${normalizePlayerName(partnership.batter2_name)}`,
      partnership,
    ])
  );
  const partnerships: PartnershipRowDraft[] = [];
  let batter1: BattingRowDraft | null = batters[0];
  let batter2: BattingRowDraft | null = batters[1];
  let nextBatterIndex = 2;
  let previousScore = 0;
  let previousBalls = 0;

  const addPartnership = (
    wicketNumber: number,
    firstBatter: BattingRowDraft,
    secondBatter: BattingRowDraft,
    runs: number,
    balls: number
  ) => {
    const key = `${wicketNumber}:${normalizePlayerName(
      firstBatter.player_name
    )}:${normalizePlayerName(secondBatter.player_name)}`;
    const existing = existingByKey.get(key);
    partnerships.push({
      localId: existing?.localId ?? uid('part'),
      wicket_number: String(wicketNumber),
      batter1_player_id:
        firstBatter.player_id ?? resolvePlayerId(firstBatter.player_name),
      batter1_name: firstBatter.player_name.trim(),
      batter2_player_id:
        secondBatter.player_id ?? resolvePlayerId(secondBatter.player_name),
      batter2_name: secondBatter.player_name.trim(),
      runs: String(runs),
      balls: String(balls),
      batter1_runs: existing?.batter1_runs ?? '',
      batter2_runs: existing?.batter2_runs ?? '',
    });
  };

  for (let index = 0; index < fowScoresAndBalls.length; index += 1) {
    const wicket = fowScoresAndBalls[index];
    if (!batter1 || !batter2) {
      return {
        ok: false,
        error: 'The batting order is missing a batter for one or more partnerships.',
      };
    }
    const currentBatter1 = batter1;
    const currentBatter2 = batter2;
    if (wicket.score < previousScore || wicket.score > inningsRuns) {
      return {
        ok: false,
        error: 'Fall-of-wicket scores must increase in order and not exceed the innings total.',
      };
    }
    if (wicket.balls < previousBalls || wicket.balls > inningsBalls) {
      return {
        ok: false,
        error: 'Fall-of-wicket overs must increase in order and not exceed innings overs.',
      };
    }

    let dismissedBatterIndex: number = [
      currentBatter1,
      currentBatter2,
    ].findIndex((batter) => {
      const batterId = batter.player_id ?? resolvePlayerId(batter.player_name);
      if (wicket.outId && batterId) return wicket.outId === batterId;
      return (
        normalizePlayerName(wicket.outName) === normalizePlayerName(batter.player_name)
      );
    });
    if (dismissedBatterIndex < 0 && !wicket.outId) {
      const expectedDismissedBatter = dismissedBatters[index];
      dismissedBatterIndex = [currentBatter1, currentBatter2].findIndex(
        (batter) => batter.localId === expectedDismissedBatter?.localId
      );
    }
    if (dismissedBatterIndex < 0) {
      return {
        ok: false,
        error: `${wicket.outName} must be one of the current partnership batters.`,
      };
    }

    addPartnership(
      index + 1,
      currentBatter1,
      currentBatter2,
      wicket.score - previousScore,
      wicket.balls - previousBalls
    );
    previousScore = wicket.score;
    previousBalls = wicket.balls;

    const survivingBatter: BattingRowDraft =
      dismissedBatterIndex === 0 ? currentBatter2 : currentBatter1;
    batter1 = survivingBatter;
    batter2 = batters[nextBatterIndex] ?? null;
    nextBatterIndex += 1;
  }

  if (batter1 && batter2) {
    if (inningsRuns < previousScore || inningsBalls < previousBalls) {
      return {
        ok: false,
        error: 'The innings total and overs must be at least the final fall-of-wicket values.',
      };
    }
    const finalRuns = inningsRuns - previousScore;
    const finalBalls = inningsBalls - previousBalls;
    if (finalRuns > 0 || finalBalls > 0) {
      addPartnership(
        fowScoresAndBalls.length + 1,
        batter1,
        batter2,
        finalRuns,
        finalBalls
      );
    }
  }

  return { ok: true, partnerships };
}

function InlineSearchDropdown({
  options,
  value,
  onChange,
  placeholder,
  className,
  disabled = false,
  allowCustom = true,
  showAllOnFocus = false,
  searchTextByOption,
}: InlineSearchDropdownProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [menuPosition, setMenuPosition] = useState<PlayerSearchMenuPosition | null>(null);
  const [query, setQuery] = useState<string | null>(null);
  const suggestions = useMemo(() => {
    const normalizedQuery = (query ?? value).trim().toLocaleLowerCase();
    return options
      .filter((option) => {
        const searchText = `${option} ${searchTextByOption?.get(option) ?? ''}`;
        return !normalizedQuery || searchText.toLocaleLowerCase().includes(normalizedQuery);
      })
      .slice(0, 8);
  }, [options, query, searchTextByOption, value]);

  useLayoutEffect(() => {
    if (!isOpen || !inputRef.current) return;

    const updateMenuPosition = () => {
      const bounds = inputRef.current?.getBoundingClientRect();
      if (!bounds) return;

      const viewportPadding = 8;
      const width = Math.min(bounds.width, window.innerWidth - viewportPadding * 2);
      const left = Math.min(
        Math.max(viewportPadding, bounds.left),
        window.innerWidth - width - viewportPadding
      );
      const spaceBelow = window.innerHeight - bounds.bottom - viewportPadding;
      const spaceAbove = bounds.top - viewportPadding;
      const opensAbove = spaceBelow < 180 && spaceAbove > spaceBelow;
      const maxHeight = Math.max(
        1,
        Math.min(224, opensAbove ? spaceAbove : spaceBelow)
      );

      setMenuPosition({
        left,
        top: opensAbove ? bounds.top - maxHeight - 4 : bounds.bottom + 4,
        width,
        maxHeight,
      });
    };

    updateMenuPosition();
    window.addEventListener('resize', updateMenuPosition);
    window.addEventListener('scroll', updateMenuPosition, true);
    return () => {
      window.removeEventListener('resize', updateMenuPosition);
      window.removeEventListener('scroll', updateMenuPosition, true);
    };
  }, [isOpen]);

  const selectOption = (option: string) => {
    onChange(option);
    setQuery(null);
    setIsOpen(false);
  };

  const menu =
    isOpen && menuPosition && suggestions.length > 0 && typeof document !== 'undefined'
      ? createPortal(
          <div
            id={listboxId}
            role="listbox"
            className="fixed z-[100] overflow-y-auto rounded-lg border border-[#D8DEE5] bg-white py-1 shadow-xl dark:border-[#343B49] dark:bg-[#181B22]"
            style={{
              left: menuPosition.left,
              top: menuPosition.top,
              width: menuPosition.width,
              maxHeight: menuPosition.maxHeight,
            }}
          >
            {suggestions.map((option, index) => (
              <button
                key={`${option}-${index}`}
                id={`${listboxId}-option-${index}`}
                type="button"
                role="option"
                aria-selected={index === activeIndex}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => selectOption(option)}
                className={`block w-full px-3 py-2 text-left text-xs text-[#1D1D1F] dark:text-[#E5E7EB] ${
                  index === activeIndex
                    ? 'bg-[#F0F3FA] dark:bg-[#252B33]'
                    : 'hover:bg-[#F5F5F7] dark:hover:bg-[#20242C]'
                }`}
              >
                {option}
              </button>
            ))}
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-label={placeholder}
        aria-autocomplete="list"
        aria-haspopup="listbox"
        aria-expanded={isOpen && suggestions.length > 0}
        aria-controls={listboxId}
        aria-activedescendant={
          isOpen && suggestions[activeIndex]
            ? `${listboxId}-option-${activeIndex}`
            : undefined
        }
        value={query ?? value}
        disabled={disabled}
        onFocus={() => {
          setActiveIndex(-1);
          if (showAllOnFocus) setQuery('');
          setIsOpen(true);
        }}
        onBlur={() => {
          setQuery(null);
          setIsOpen(false);
        }}
        onChange={(event) => {
          setActiveIndex(-1);
          setQuery(event.target.value);
          setIsOpen(true);
          if (allowCustom) onChange(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setQuery(null);
            setIsOpen(false);
          } else if (event.key === 'ArrowDown' && suggestions.length > 0) {
            event.preventDefault();
            setIsOpen(true);
            setActiveIndex((index) => (index < 0 ? 0 : (index + 1) % suggestions.length));
          } else if (event.key === 'ArrowUp' && suggestions.length > 0) {
            event.preventDefault();
            setIsOpen(true);
            setActiveIndex((index) =>
              index < 0 ? suggestions.length - 1 : (index - 1 + suggestions.length) % suggestions.length
            );
          } else if (
            event.key === 'Enter' &&
            isOpen &&
            suggestions[activeIndex]
          ) {
            event.preventDefault();
            selectOption(suggestions[activeIndex]);
          }
        }}
        placeholder={placeholder}
        className={className}
      />
      {menu}
    </>
  );
}

function PlayerSearchInput(props: PlayerSearchInputProps) {
  const { players, ...inputProps } = props;
  const { options, searchTextByOption } = useMemo(() => {
    const searchTextByOption = new Map<string, string>();
    const options = players.map((player) => {
      searchTextByOption.set(
        player.name,
        [player.name, player.full_name?.trim()].filter((name): name is string => Boolean(name)).join(' ')
      );
      return player.name;
    });
    return { options, searchTextByOption };
  }, [players]);

  return (
    <InlineSearchDropdown
      {...inputProps}
      options={options}
      searchTextByOption={searchTextByOption}
    />
  );
}

function emptyBattingRow(): BattingRowDraft {
  return {
    localId: uid('bat'),
    player_id: null,
    player_name: '',
    dismissal_kind: 'not out',
    dismissal_text: 'not out',
    bowler_player_id: null,
    bowler_name: '',
    fielder_player_id: null,
    fielder_name: '',
    runs: '0',
    balls: '0',
    fours: '0',
    sixes: '0',
    customDismissalText: false,
  };
}

function emptyBowlingRow(): BowlingRowDraft {
  return {
    localId: uid('bowl'),
    player_id: null,
    player_name: '',
    overs: '0.0',
    maidens: '0',
    runs_conceded: '0',
    wickets: '0',
    wides: '0',
    no_balls: '0',
    dots: '0',
  };
}

function emptyInningsDraft(
  inningsNumber: number,
  battingTeam: string,
  bowlingTeam: string
): InningsDraft {
  return {
    localId: uid('inn'),
    innings_number: inningsNumber,
    batting_team_name: battingTeam,
    bowling_team_name: bowlingTeam,
    total_runs: '0',
    total_wickets: '0',
    overs: '0.0',
    target_runs: '',
    declared: false,
    super_over: false,
    extras: { byes: '0', leg_byes: '0', wides: '0', no_balls: '0', penalty: '0' },
    batting: [emptyBattingRow(), emptyBattingRow()],
    bowling: [emptyBowlingRow()],
    fall_of_wickets: [],
    partnerships: [],
  };
}

export function MatchScorecardEditorModal({
  match,
  players,
  onClose,
  onSaved,
}: MatchScorecardEditorModalProps) {
  const { data: existingScorecard, isLoading } = useMatchScorecard(match.id);
  const saveScorecard = useSaveMatchScorecardMutation();
  const recalcStats = useRecalculatePlayerStatsMutation();

  const [initialized, setInitialized] = useState(false);
  const [inningsDrafts, setInningsDrafts] = useState<InningsDraft[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [subTab, setSubTab] = useState<EditorSubTab>('batting');
  const [syncStatsAfterSave, setSyncStatsAfterSave] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [partnershipCalculationError, setPartnershipCalculationError] = useState<string | null>(null);

  // Match summary fields edited alongside scorecard
  const [status, setStatus] = useState<MatchStatus>(match.status);
  const [tossWinner, setTossWinner] = useState(match.toss_winner ?? '');
  const [tossDecision, setTossDecision] = useState(match.toss_decision ?? '');
  const [winningTeam, setWinningTeam] = useState(match.winning_team ?? '');
  const [matchResult, setMatchResult] = useState(match.match_result ?? '');
  const [potmName, setPotmName] = useState(match.player_of_match_name ?? '');
  const [potmId, setPotmId] = useState<string | null>(
    match.player_of_match_player_id ?? null
  );

  const playerLookup = useMemo(() => {
    const map = new Map<string, Player>();
    for (const p of players) {
      map.set(p.name.trim().toLowerCase(), p);
    }
    return map;
  }, [players]);

  const matchPlayerByName = (name: string): Player | undefined =>
    playerLookup.get(name.trim().toLowerCase());
  const playerIdsByNormalizedName = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const player of players) {
      const normalizedName = normalizeMatchedPlayerName(player.name);
      if (!normalizedName) continue;
      map.set(
        normalizedName,
        map.has(normalizedName) ? null : player.id
      );
    }
    return map;
  }, [players]);

  useEffect(() => {
    if (isLoading || initialized) return;
    const loadedMatch = existingScorecard?.match ?? match;
    setStatus(loadedMatch.status);
    setTossWinner(loadedMatch.toss_winner ?? '');
    setTossDecision(loadedMatch.toss_decision ?? '');
    setWinningTeam(loadedMatch.winning_team ?? '');
    setMatchResult(loadedMatch.match_result ?? '');
    setPotmName(loadedMatch.player_of_match_name ?? '');
    setPotmId(loadedMatch.player_of_match_player_id ?? null);

    if (existingScorecard && existingScorecard.innings.length > 0) {
      const drafts: InningsDraft[] = existingScorecard.innings.map((inn) => ({
        localId: uid('inn'),
        id: inn.id,
        innings_number: inn.innings_number,
        batting_team_name: inn.batting_team_name,
        bowling_team_name: inn.bowling_team_name,
        total_runs: String(inn.total_runs ?? 0),
        total_wickets: String(inn.total_wickets ?? 0),
        overs: inn.overs || '0.0',
        target_runs:
          inn.target_runs !== null && inn.target_runs !== undefined
            ? String(inn.target_runs)
            : '',
        declared: Boolean(inn.declared),
        super_over: Boolean(inn.super_over),
        extras: {
          byes: String(inn.extras?.byes ?? 0),
          leg_byes: String(inn.extras?.leg_byes ?? 0),
          wides: String(inn.extras?.wides ?? 0),
          no_balls: String(inn.extras?.no_balls ?? 0),
          penalty: String(inn.extras?.penalty ?? 0),
        },
        batting:
          (inn.batting ?? []).length > 0
            ? (inn.batting ?? []).map((b) => {
                const autoText = computeDismissalText(
                  b.dismissal_kind,
                  b.bowler_name,
                  b.fielder_name
                );
                return {
                  localId: uid('bat'),
                  player_id: b.player_id,
                  player_name: b.player_name,
                  dismissal_kind: b.dismissal_kind || (b.did_not_bat ? 'did not bat' : b.is_not_out ? 'not out' : 'out'),
                  dismissal_text: b.dismissal_text || autoText,
                  bowler_player_id: b.bowler_player_id,
                  bowler_name: b.bowler_name ?? '',
                  fielder_player_id: b.fielder_player_id,
                  fielder_name: b.fielder_name ?? '',
                  runs: String(b.runs ?? 0),
                  balls: String(b.balls ?? 0),
                  fours: String(b.fours ?? 0),
                  sixes: String(b.sixes ?? 0),
                  customDismissalText: Boolean(
                    b.dismissal_text && b.dismissal_text !== autoText
                  ),
                };
              })
            : [emptyBattingRow()],
        bowling:
          (inn.bowling ?? []).length > 0
            ? (inn.bowling ?? []).map((bw) => ({
                localId: uid('bowl'),
                player_id: bw.player_id,
                player_name: bw.player_name,
                overs: bw.overs || '0.0',
                maidens: String(bw.maidens ?? 0),
                runs_conceded: String(bw.runs_conceded ?? 0),
                wickets: String(bw.wickets ?? 0),
                wides: String(bw.wides ?? 0),
                no_balls: String(bw.no_balls ?? 0),
                dots: String(bw.dots ?? 0),
              }))
            : [emptyBowlingRow()],
        fall_of_wickets: (inn.fall_of_wickets ?? []).map((f) => ({
          localId: uid('fow'),
          wicket_number: String(f.wicket_number),
          score: String(f.score),
          overs: f.overs || '0.0',
          out_player_id: f.out_player_id,
          out_player_name: f.out_player_name,
        })),
        partnerships: (inn.partnerships ?? []).map((p) => ({
          localId: uid('part'),
          wicket_number: String(p.wicket_number),
          batter1_player_id: p.batter1_player_id,
          batter1_name: p.batter1_name,
          batter2_player_id: p.batter2_player_id,
          batter2_name: p.batter2_name,
          runs: String(p.runs),
          balls: String(p.balls),
          batter1_runs: String(p.batter1_runs),
          batter2_runs: String(p.batter2_runs),
        })),
      }));
      setInningsDrafts(drafts);
    } else {
      // Pre-seed 2 innings using the match's home and away teams
      setInningsDrafts([
        emptyInningsDraft(1, match.home_team_name, match.away_team_name),
        emptyInningsDraft(2, match.away_team_name, match.home_team_name),
      ]);
    }
    setInitialized(true);
  }, [existingScorecard, initialized, isLoading, match]);

  const activeInn = inningsDrafts[activeIdx] ?? inningsDrafts[0] ?? null;

  const updateActiveInnings = (updater: (inn: InningsDraft) => InningsDraft) => {
    setInningsDrafts((prev) =>
      prev.map((inn, idx) => (idx === activeIdx ? updater(inn) : inn))
    );
  };

  const handleAddInnings = () => {
    const nextNum =
      inningsDrafts.length > 0
        ? Math.max(...inningsDrafts.map((i) => i.innings_number)) + 1
        : 1;
    const isOdd = nextNum % 2 === 1;
    const bat = isOdd ? match.home_team_name : match.away_team_name;
    const bowl = isOdd ? match.away_team_name : match.home_team_name;
    setInningsDrafts((prev) => [...prev, emptyInningsDraft(nextNum, bat, bowl)]);
    setActiveIdx(inningsDrafts.length);
  };

  const handleRemoveInnings = (idxToRemove: number) => {
    if (inningsDrafts.length <= 1) return;
    setInningsDrafts((prev) => {
      const next = prev
        .filter((_, idx) => idx !== idxToRemove)
        .map((inn, idx) => ({ ...inn, innings_number: idx + 1 }));
      return next;
    });
    setActiveIdx((prev) => Math.max(0, Math.min(prev, inningsDrafts.length - 2)));
  };

  const computeExtrasTotal = (ext: InningsDraft['extras']) =>
    toInt(ext.byes) +
    toInt(ext.leg_byes) +
    toInt(ext.wides) +
    toInt(ext.no_balls) +
    toInt(ext.penalty);

  const activeBattingRuns = activeInn
    ? activeInn.batting
        .filter((b) => b.dismissal_kind !== 'did not bat' && b.player_name.trim())
        .reduce((sum, b) => sum + toInt(b.runs), 0)
    : 0;
  const activeExtrasTotal = activeInn ? computeExtrasTotal(activeInn.extras) : 0;
  const activeComputedRuns = activeBattingRuns + activeExtrasTotal;
  const activeComputedWickets = activeInn
    ? activeInn.batting.filter((b) => {
        const k = b.dismissal_kind.toLowerCase();
        return (
          b.player_name.trim() &&
          k !== 'not out' &&
          k !== 'did not bat' &&
          k !== 'retired hurt'
        );
      }).length
    : 0;
  const activeBowlingBalls = activeInn
    ? activeInn.bowling.reduce((sum, bw) => sum + oversToBalls(bw.overs), 0)
    : 0;

  const handleAutoCalculateTotals = () => {
    if (!activeInn) return;
    updateActiveInnings((inn) => {
      const batRuns = inn.batting
        .filter((b) => b.dismissal_kind !== 'did not bat' && b.player_name.trim())
        .reduce((sum, b) => sum + toInt(b.runs), 0);
      const extSum = computeExtrasTotal(inn.extras);
      const wkts = inn.batting.filter((b) => {
        const k = b.dismissal_kind.toLowerCase();
        return (
          b.player_name.trim() &&
          k !== 'not out' &&
          k !== 'did not bat' &&
          k !== 'retired hurt'
        );
      }).length;
      const bowlBalls = inn.bowling.reduce(
        (sum, bw) => sum + oversToBalls(bw.overs),
        0
      );
      const nextOvers =
        oversToBalls(inn.overs) > 0 || bowlBalls === 0
          ? inn.overs
          : `${Math.floor(bowlBalls / 6)}.${bowlBalls % 6}`;
      return {
        ...inn,
        total_runs: String(batRuns + extSum),
        total_wickets: String(Math.min(10, wkts)),
        overs: nextOvers,
      };
    });
  };

  const handleAutoCalculatePartnerships = () => {
    if (!activeInn) return;
    setPartnershipCalculationError(null);
    const result = calculatePartnershipsFromFallOfWickets(
      activeInn,
      (name) => matchPlayerByName(name)?.id ?? null
    );
    if (!result.ok) {
      setPartnershipCalculationError(result.error);
      return;
    }
    updateActiveInnings((inn) => ({
      ...inn,
      partnerships: result.partnerships,
    }));
    setPartnershipCalculationError(null);
  };

  const handleSave = async () => {
    setErrorMsg(null);

    if (inningsDrafts.length === 0) {
      setErrorMsg('Add at least one innings before saving.');
      return;
    }

    for (const inn of inningsDrafts) {
      if (!inn.batting_team_name.trim() || !inn.bowling_team_name.trim()) {
        setErrorMsg(
          `Innings ${inn.innings_number} requires both batting and bowling team names.`
        );
        return;
      }
    }

    const payloadInnings: SaveScorecardInningsInput[] = inningsDrafts.map(
      (inn, idx) => {
        const extTotal = computeExtrasTotal(inn.extras);
        const totalRuns = toInt(inn.total_runs);
        const totalWickets = Math.min(10, toInt(inn.total_wickets));
        const oversStr = inn.overs.trim() || '0.0';
        const targetVal = inn.target_runs.trim();

        return {
          id: inn.id,
          innings_number: idx + 1,
          batting_team_name: inn.batting_team_name.trim(),
          bowling_team_name: inn.bowling_team_name.trim(),
          total_runs: totalRuns,
          total_wickets: totalWickets,
          overs: oversStr,
          run_rate: computeRunRate(totalRuns, oversStr),
          target_runs: targetVal ? toInt(targetVal) : null,
          declared: inn.declared,
          super_over: inn.super_over,
          extras: {
            byes: toInt(inn.extras.byes),
            leg_byes: toInt(inn.extras.leg_byes),
            wides: toInt(inn.extras.wides),
            no_balls: toInt(inn.extras.no_balls),
            penalty: toInt(inn.extras.penalty),
            total_extras: extTotal,
          },
          batting: inn.batting
            .filter((b) => b.player_name.trim().length > 0)
            .map((b, bIdx) => {
              const runs = toInt(b.runs);
              const balls = toInt(b.balls);
              const kind = b.dismissal_kind.toLowerCase();
              const isDnb = kind === 'did not bat';
              const isNotOut =
                kind === 'not out' || kind === 'retired hurt';
              const matchedPlayer =
                b.player_id ?? matchPlayerByName(b.player_name)?.id ?? null;
              const matchedBowler =
                b.bowler_player_id ??
                (b.bowler_name ? matchPlayerByName(b.bowler_name)?.id ?? null : null);
              const matchedFielder =
                b.fielder_player_id ??
                (b.fielder_name ? matchPlayerByName(b.fielder_name)?.id ?? null : null);

              return {
                player_id: matchedPlayer,
                player_name: b.player_name.trim(),
                batting_position: bIdx + 1,
                dismissal_kind: b.dismissal_kind,
                dismissal_text:
                  b.dismissal_text.trim() ||
                  computeDismissalText(
                    b.dismissal_kind,
                    b.bowler_name,
                    b.fielder_name
                  ),
                bowler_player_id: matchedBowler,
                bowler_name: b.bowler_name.trim(),
                fielder_player_id: matchedFielder,
                fielder_name: b.fielder_name.trim(),
                runs: isDnb ? 0 : runs,
                balls: isDnb ? 0 : balls,
                fours: isDnb ? 0 : toInt(b.fours),
                sixes: isDnb ? 0 : toInt(b.sixes),
                strike_rate: isDnb ? 0 : computeStrikeRate(runs, balls),
                is_not_out: isNotOut,
                did_not_bat: isDnb,
              };
            }),
          bowling: inn.bowling
            .filter((bw) => bw.player_name.trim().length > 0)
            .map((bw, bwIdx) => {
              const runsConceded = toInt(bw.runs_conceded);
              const oversVal = bw.overs.trim() || '0.0';
              const ballsBowled = oversToBalls(oversVal);
              const matchedBowler =
                bw.player_id ?? matchPlayerByName(bw.player_name)?.id ?? null;

              return {
                player_id: matchedBowler,
                player_name: bw.player_name.trim(),
                bowling_order: bwIdx + 1,
                overs: oversVal,
                balls_bowled: ballsBowled,
                maidens: toInt(bw.maidens),
                runs_conceded: runsConceded,
                wickets: toInt(bw.wickets),
                economy: computeEconomy(runsConceded, oversVal),
                wides: toInt(bw.wides),
                no_balls: toInt(bw.no_balls),
                dots: toInt(bw.dots),
              };
            }),
          fall_of_wickets: inn.fall_of_wickets
            .filter((f) => f.out_player_name.trim().length > 0)
            .map((f, fIdx) => ({
              wicket_number: toInt(f.wicket_number) || fIdx + 1,
              score: toInt(f.score),
              overs: f.overs.trim() || '0.0',
              out_player_id:
                f.out_player_id ?? matchPlayerByName(f.out_player_name)?.id ?? null,
              out_player_name: f.out_player_name.trim(),
            })),
          partnerships: inn.partnerships
            .filter(
              (p) =>
                p.batter1_name.trim().length > 0 || p.batter2_name.trim().length > 0
            )
            .map((p, pIdx) => ({
              wicket_number: toInt(p.wicket_number) || pIdx + 1,
              batter1_player_id:
                p.batter1_player_id ?? matchPlayerByName(p.batter1_name)?.id ?? null,
              batter1_name: p.batter1_name.trim(),
              batter2_player_id:
                p.batter2_player_id ?? matchPlayerByName(p.batter2_name)?.id ?? null,
              batter2_name: p.batter2_name.trim(),
              runs: toInt(p.runs),
              balls: toInt(p.balls),
              batter1_runs: toInt(p.batter1_runs),
              batter2_runs: toInt(p.batter2_runs),
            })),
        };
      }
    );

    try {
      await saveScorecard.mutateAsync({
        matchId: match.id,
        innings: payloadInnings,
        matchSummaryPatch: {
          status,
          toss_winner: tossWinner.trim(),
          toss_decision: tossDecision.trim(),
          winning_team: winningTeam.trim(),
          match_result: matchResult.trim(),
          player_of_match_player_id:
            potmId ?? (potmName ? matchPlayerByName(potmName)?.id ?? null : null),
          player_of_match_name: potmName.trim(),
        },
      });

      if (syncStatsAfterSave) {
        const affectedPlayerIds = new Set<string>();
        const addAffectedPlayer = (id?: string | null, name?: string | null) => {
          const normalizedName = name ? normalizeMatchedPlayerName(name) : '';
          const playerId =
            id ??
            (normalizedName
              ? playerIdsByNormalizedName.get(normalizedName) ?? null
              : null);
          if (playerId) affectedPlayerIds.add(playerId);
        };

        addAffectedPlayer(
          existingScorecard?.match.player_of_match_player_id,
          existingScorecard?.match.player_of_match_name
        );
        addAffectedPlayer(
          potmId ?? (potmName ? matchPlayerByName(potmName)?.id : null),
          potmName
        );
        for (const innings of existingScorecard?.innings ?? []) {
          for (const batter of innings.batting ?? []) {
            addAffectedPlayer(batter.player_id, batter.player_name);
            addAffectedPlayer(batter.bowler_player_id, batter.bowler_name);
            addAffectedPlayer(batter.fielder_player_id, batter.fielder_name);
          }
          for (const bowler of innings.bowling ?? []) {
            addAffectedPlayer(bowler.player_id, bowler.player_name);
          }
        }
        for (const innings of payloadInnings) {
          for (const batter of innings.batting) {
            addAffectedPlayer(batter.player_id, batter.player_name);
            addAffectedPlayer(batter.bowler_player_id, batter.bowler_name);
            addAffectedPlayer(batter.fielder_player_id, batter.fielder_name);
          }
          for (const bowler of innings.bowling) {
            addAffectedPlayer(bowler.player_id, bowler.player_name);
          }
        }

        await recalcStats.mutateAsync({
          mode: 'preserve_manual',
          onlyPlayerIds: [...affectedPlayerIds],
          onlyMatchIds: [match.id],
        });
        onSaved?.(`Scorecard saved for "${match.title}" and player stats updated`);
      } else {
        onSaved?.(`Scorecard saved for "${match.title}"`);
      }
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save scorecard');
    }
  };

  const saving = saveScorecard.isPending || recalcStats.isPending;

  const teamOptions = useMemo(() => {
    const set = new Set<string>();
    if (match.home_team_name) set.add(match.home_team_name);
    if (match.away_team_name) set.add(match.away_team_name);
    for (const inn of inningsDrafts) {
      if (inn.batting_team_name.trim()) set.add(inn.batting_team_name.trim());
      if (inn.bowling_team_name.trim()) set.add(inn.bowling_team_name.trim());
    }
    return [...set];
  }, [inningsDrafts, match.home_team_name, match.away_team_name]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[#F5F5F3] dark:bg-[#111312]">
      <div className="flex min-h-full w-full flex-col bg-[#F5F5F7] dark:bg-[#09090B]">
        <datalist id="scorecard-teams-datalist">
          {teamOptions.map((team) => (
            <option key={team} value={team} />
          ))}
        </datalist>

        {/* Modal Header */}
        <div className="px-4 sm:px-6 py-3.5 bg-white dark:bg-[#111114] border-b border-black/[0.06] dark:border-white/10 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-[#6E6E73]">
              <span className="text-[#1D1D1F] font-semibold">
                {getMatchDisplayFormat(match)}
              </span>
              {match.tournament?.name && (
                <>
                  <span>·</span>
                  <span>{getDisplayCompetitionName(match.tournament.name)}</span>
                </>
              )}
              <span>·</span>
              <span className="">{match.match_date}</span>
            </div>
            <h3 className="font-display text-lg font-semibold text-[#1D1D1F] truncate">
              Scorecard Editor — {match.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#1D1D1F] shrink-0 cursor-pointer"
            aria-label="Close scorecard editor"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Match
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {isLoading || !initialized ? (
            <div className="apple-card bg-white p-10 text-center text-xs text-[#6E6E73]">
              Loading match scorecard
            </div>
          ) : (
            <>
              {errorMsg && (
                <div className="rounded-xl bg-[#FEECEE] border border-[#FF3B30]/20 px-4 py-2.5 text-xs font-medium text-[#1D1D1F]">
                  {errorMsg}
                </div>
              )}

              {/* Compact Match Summary Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
                <div>
                  <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as MatchStatus)}
                    className="apple-input w-full px-2.5 py-1.5 text-xs font-medium"
                  >
                    {STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                    Toss Winner
                  </label>
                  <input
                    type="text"
                    list="scorecard-teams-datalist"
                    value={tossWinner}
                    onChange={(e) => setTossWinner(e.target.value)}
                    placeholder="Search or type team"
                    className="apple-input w-full px-2.5 py-1.5 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                    Toss Decision
                  </label>
                  <select
                    value={tossDecision}
                    onChange={(e) => setTossDecision(e.target.value)}
                    className="apple-input w-full px-2.5 py-1.5 text-xs"
                  >
                    <option value="">None</option>
                    <option value="bat">bat</option>
                    <option value="field">field</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                    Winner
                  </label>
                  <input
                    type="text"
                    list="scorecard-teams-datalist"
                    value={winningTeam}
                    onChange={(e) => setWinningTeam(e.target.value)}
                    placeholder="Search or type team"
                    className="apple-input w-full px-2.5 py-1.5 text-xs"
                  />
                </div>

                <div className="sm:col-span-2 lg:col-span-2">
                  <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                    Player of the Match
                  </label>
                  <PlayerSearchInput
                    players={players}
                    value={potmName}
                    onChange={(val) => {
                      setPotmName(val);
                      setPotmId(matchPlayerByName(val)?.id ?? null);
                    }}
                    placeholder="Search or type player"
                    className="apple-input w-full px-2.5 py-1.5 text-xs"
                  />
                </div>

                <div className="sm:col-span-2 lg:col-span-6">
                  <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                    Match Result Summary
                  </label>
                  <input
                    type="text"
                    value={matchResult}
                    onChange={(e) => setMatchResult(e.target.value)}
                    placeholder="e.g. Mumbai Indians won by 5 wickets (with 4 balls remaining)"
                    className="apple-input w-full px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>

              {/* Innings Selector Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {inningsDrafts.map((inn, idx) => (
                    <div key={inn.localId} className="inline-flex items-center">
                      <button
                        type="button"
                        onClick={() => setActiveIdx(idx)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          idx === activeIdx
                            ? 'bg-[#007AFF] text-white'
                            : 'bg-white border border-black/[0.08] text-[#6E6E73] hover:text-[#1D1D1F]'
                        }`}
                      >
                        {inn.super_over
                          ? `SO: ${inn.batting_team_name || 'Team'}`
                          : `${idx + 1}. ${inn.batting_team_name || 'Innings'}`}{' '}
                        <span className="opacity-85 ">
                          {inn.total_runs}/{inn.total_wickets}
                        </span>
                      </button>
                      {inningsDrafts.length > 1 && idx === activeIdx && (
                        <button
                          type="button"
                          onClick={() => handleRemoveInnings(idx)}
                          title="Remove this innings"
                          className="ml-1 p-1 rounded-md text-[#1D1D1F] hover:bg-[#FEECEE] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={handleAddInnings}
                    className="apple-btn-white px-2.5 py-1.5 text-xs inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#1D1D1F]" />
                    <span>Add Innings</span>
                  </button>
                </div>

                <div className="flex items-center gap-1 apple-segmented">
                  {(
                    [
                      { id: 'batting', label: 'Batting' },
                      { id: 'bowling', label: 'Extras & Bowling' },
                      { id: 'timeline', label: 'FOW & Partnerships' },
                    ] as Array<{ id: EditorSubTab; label: string }>
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSubTab(t.id)}
                      className={`px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                        subTab === t.id
                          ? 'apple-segment-active'
                          : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {activeInn && (
                <div className="space-y-4">
                  {/* Innings Header Meta */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-12 gap-2.5 items-end text-xs border-b border-black/[0.06] pb-3.5">
                    <div className="col-span-2 lg:col-span-3">
                      <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                        Batting Team
                      </label>
                      <input
                        type="text"
                        list="scorecard-teams-datalist"
                        value={activeInn.batting_team_name}
                        onChange={(e) =>
                          updateActiveInnings((inn) => ({
                            ...inn,
                            batting_team_name: e.target.value,
                          }))
                        }
                        className="apple-input w-full px-2.5 py-1.5 text-xs font-medium"
                      />
                    </div>

                    <div className="col-span-2 lg:col-span-3 flex items-end gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          updateActiveInnings((inn) => ({
                            ...inn,
                            batting_team_name: inn.bowling_team_name,
                            bowling_team_name: inn.batting_team_name,
                          }))
                        }
                        title="Swap batting and bowling teams"
                        className="apple-btn-secondary p-2 shrink-0"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5" />
                      </button>
                      <div className="flex-1 min-w-0">
                        <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                          Bowling Team
                        </label>
                        <input
                          type="text"
                          list="scorecard-teams-datalist"
                          value={activeInn.bowling_team_name}
                          onChange={(e) =>
                            updateActiveInnings((inn) => ({
                              ...inn,
                              bowling_team_name: e.target.value,
                            }))
                          }
                          className="apple-input w-full px-2.5 py-1.5 text-xs font-medium"
                        />
                      </div>
                    </div>

                    <div className="lg:col-span-1">
                      <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                        Runs
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={activeInn.total_runs}
                        onChange={(e) =>
                          updateActiveInnings((inn) => ({
                            ...inn,
                            total_runs: e.target.value,
                          }))
                        }
                        className="apple-input w-full px-2 py-1.5 text-xs font-semibold "
                      />
                    </div>

                    <div className="lg:col-span-1">
                      <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                        Wkts
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="10"
                        value={activeInn.total_wickets}
                        onChange={(e) =>
                          updateActiveInnings((inn) => ({
                            ...inn,
                            total_wickets: e.target.value,
                          }))
                        }
                        className="apple-input w-full px-2 py-1.5 text-xs font-semibold "
                      />
                    </div>

                    <div className="lg:col-span-1">
                      <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                        Overs
                      </label>
                      <input
                        type="text"
                        value={activeInn.overs}
                        onChange={(e) =>
                          updateActiveInnings((inn) => ({
                            ...inn,
                            overs: e.target.value,
                          }))
                        }
                        placeholder="20.0"
                        className="apple-input w-full px-2 py-1.5 text-xs "
                      />
                    </div>

                    <div className="lg:col-span-1">
                      <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                        Target
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={activeInn.target_runs}
                        onChange={(e) =>
                          updateActiveInnings((inn) => ({
                            ...inn,
                            target_runs: e.target.value,
                          }))
                        }
                        placeholder="—"
                        className="apple-input w-full px-2 py-1.5 text-xs "
                      />
                    </div>

                    <div className="col-span-2 lg:col-span-2 flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={handleAutoCalculateTotals}
                        className="apple-btn-secondary px-2.5 py-1.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                        title="Calculate total runs and wickets from batting rows and extras"
                      >
                        <Calculator className="w-3.5 h-3.5" />
                        <span>Auto-Sum</span>
                      </button>
                    </div>

                    <div className="col-span-2 sm:col-span-4 lg:col-span-12 flex flex-wrap items-center gap-4 pt-1 text-[11px] text-[#6E6E73]">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={activeInn.declared}
                          onChange={(e) =>
                            updateActiveInnings((inn) => ({
                              ...inn,
                              declared: e.target.checked,
                            }))
                          }
                          className="rounded accent-[#007AFF]"
                        />
                        <span>Declared</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={activeInn.super_over}
                          onChange={(e) =>
                            updateActiveInnings((inn) => ({
                              ...inn,
                              super_over: e.target.checked,
                            }))
                          }
                          className="rounded accent-[#007AFF]"
                        />
                        <span>Super Over</span>
                      </label>
                      <span className="">
                        RR:{' '}
                        <span className="font-semibold text-[#1D1D1F]">
                          {computeRunRate(
                            toInt(activeInn.total_runs),
                            activeInn.overs
                          ).toFixed(2)}
                        </span>
                      </span>
                      <span className="">
                        Bat + Extras:{' '}
                        <span
                          className={`font-semibold ${
                            activeComputedRuns === toInt(activeInn.total_runs)
                              ? 'text-[#1D1D1F]'
                              : 'text-[#1D1D1F]'
                          }`}
                        >
                          {activeComputedRuns}/{activeComputedWickets}
                        </span>
                      </span>
                      {activeBowlingBalls > 0 && (
                        <span className="">
                          Bowled:{' '}
                          <span className="font-semibold text-[#1D1D1F]">
                            {Math.floor(activeBowlingBalls / 6)}.
                            {activeBowlingBalls % 6} ov
                          </span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* SUB-TAB 1: BATTING */}
                  {subTab === 'batting' && (
                    <div className="space-y-2 sm:space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[11px] leading-4 text-[#6E6E73] sm:text-xs">
                          Type any player name or pick an existing the20twenty player to auto-link stats.
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveInnings((inn) => ({
                              ...inn,
                              batting: [...inn.batting, emptyBattingRow()],
                            }))
                          }
                          className="apple-btn-primary px-2.5 py-1 text-[11px] inline-flex items-center gap-1 shrink-0 sm:px-3 sm:py-1.5 sm:text-xs"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Batter</span>
                        </button>
                      </div>

                      <div className="space-y-2 sm:space-y-3">
                        {activeInn.batting.map((row, rIdx) => {
                          const linked = Boolean(
                            row.player_id || matchPlayerByName(row.player_name)
                          );
                          const isDnb = row.dismissal_kind === 'did not bat';
                          const sr = isDnb
                            ? 0
                            : computeStrikeRate(toInt(row.runs), toInt(row.balls));
                          const updateRow = (patch: Partial<BattingRowDraft>) => {
                            updateActiveInnings((inn) => ({
                              ...inn,
                              batting: inn.batting.map((b, i) => {
                                if (i !== rIdx) return b;
                                const next = { ...b, ...patch };
                                if (!next.customDismissalText) {
                                  next.dismissal_text = computeDismissalText(
                                    next.dismissal_kind,
                                    next.bowler_name,
                                    next.fielder_name
                                  );
                                }
                                return next;
                              }),
                            }));
                          };
                          const statFields = [
                            {
                              label: 'R',
                              value: row.runs,
                              update: (value: string) => updateRow({ runs: value }),
                            },
                            {
                              label: 'B',
                              value: row.balls,
                              update: (value: string) => updateRow({ balls: value }),
                            },
                            {
                              label: '4s',
                              value: row.fours,
                              update: (value: string) => updateRow({ fours: value }),
                            },
                            {
                              label: '6s',
                              value: row.sixes,
                              update: (value: string) => updateRow({ sixes: value }),
                            },
                          ];

                          return (
                            <article
                              key={row.localId}
                              className="space-y-2 rounded-xl border border-black/[0.08] p-2 dark:border-white/[0.12] sm:space-y-3 sm:p-3"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-semibold text-[#6E6E73]">
                                  Batter {rIdx + 1}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateActiveInnings((inn) => ({
                                      ...inn,
                                      batting: inn.batting.filter((_, i) => i !== rIdx),
                                    }))
                                  }
                                  className="p-1 rounded text-[#86868B] hover:text-[#1D1D1F] hover:bg-[#FEECEE] cursor-pointer"
                                  aria-label="Remove batter"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
                                <div>
                                  <label className="mb-0.5 block text-[10px] text-[#6E6E73] sm:mb-1 sm:text-[11px]">
                                    Batter
                                  </label>
                                  <div className="relative flex items-center">
                                    <PlayerSearchInput
                                      players={players}
                                      value={row.player_name}
                                      onChange={(val) =>
                                        updateRow({
                                          player_name: val,
                                          player_id: matchPlayerByName(val)?.id ?? null,
                                        })
                                      }
                                      placeholder="Search player"
                                      className="apple-input w-full px-2 py-1 text-[11px] pr-6 sm:py-1.5 sm:text-xs"
                                    />
                                    {linked && (
                                      <Link2
                                        className="w-3 h-3 text-[#1D1D1F] absolute right-2 pointer-events-none"
                                        aria-label="Linked to the20twenty player"
                                      />
                                    )}
                                  </div>
                                </div>
                                <div>
                                  <label className="mb-0.5 block text-[10px] text-[#6E6E73] sm:mb-1 sm:text-[11px]">
                                    Dismissal
                                  </label>
                                  <InlineSearchDropdown
                                    options={DISMISSAL_KINDS}
                                    value={row.dismissal_kind}
                                    onChange={(value) =>
                                      updateRow({
                                        dismissal_kind: value,
                                        customDismissalText: false,
                                      })
                                    }
                                    placeholder="Search dismissal"
                                    className="apple-input w-full px-2 py-1 text-[11px] sm:py-1.5 sm:text-xs"
                                    allowCustom={false}
                                    showAllOnFocus
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
                                <div>
                                  <label className="mb-0.5 block text-[10px] text-[#6E6E73] sm:mb-1 sm:text-[11px]">
                                    Bowler
                                  </label>
                                  <PlayerSearchInput
                                    players={players}
                                    value={row.bowler_name}
                                    disabled={
                                      isDnb ||
                                      row.dismissal_kind === 'not out' ||
                                      row.dismissal_kind === 'run out' ||
                                      row.dismissal_kind === 'retired hurt'
                                    }
                                    onChange={(val) =>
                                      updateRow({
                                        bowler_name: val,
                                        bowler_player_id:
                                          matchPlayerByName(val)?.id ?? null,
                                      })
                                    }
                                    placeholder="Search bowler"
                                    className="apple-input w-full px-2 py-1 text-[11px] disabled:opacity-40 sm:py-1.5 sm:text-xs"
                                  />
                                </div>
                                <div>
                                  <label className="mb-0.5 block text-[10px] text-[#6E6E73] sm:mb-1 sm:text-[11px]">
                                    Fielder
                                  </label>
                                  <PlayerSearchInput
                                    players={players}
                                    value={row.fielder_name}
                                    disabled={
                                      isDnb ||
                                      !['caught', 'stumped', 'run out'].includes(
                                        row.dismissal_kind
                                      )
                                    }
                                    onChange={(val) =>
                                      updateRow({
                                        fielder_name: val,
                                        fielder_player_id:
                                          matchPlayerByName(val)?.id ?? null,
                                      })
                                    }
                                    placeholder="Search fielder"
                                    className="apple-input w-full px-2 py-1 text-[11px] disabled:opacity-40 sm:py-1.5 sm:text-xs"
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5">
                                {statFields.map((field) => (
                                  <div key={field.label}>
                                    <label className="mb-0.5 block text-[10px] text-[#6E6E73] sm:mb-1 sm:text-[11px]">
                                      {field.label}
                                    </label>
                                    <input
                                      type="number"
                                      min="0"
                                      disabled={isDnb}
                                      value={field.value}
                                      onChange={(e) => field.update(e.target.value)}
                                      className="apple-input w-full px-1 py-1 text-center text-[11px] disabled:opacity-40 sm:px-2 sm:py-1.5 sm:text-xs"
                                    />
                                  </div>
                                ))}
                                <div>
                                  <label className="mb-0.5 block text-[10px] text-[#6E6E73] sm:mb-1 sm:text-[11px]">
                                    SR
                                  </label>
                                  <div className="flex min-h-[30px] items-center justify-center px-1 text-[11px] font-medium text-[#6E6E73] sm:min-h-[34px] sm:px-2 sm:text-xs">
                                    {isDnb ? '—' : sr.toFixed(1)}
                                  </div>
                                </div>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* SUB-TAB 2: EXTRAS & BOWLING */}
                  {subTab === 'bowling' && (
                    <div className="space-y-4">
                      {/* Extras Card */}
                      <div className="p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-[#1D1D1F]">
                            Extras Breakdown
                          </span>
                          <span className="text-xs font-semibold text-[#1D1D1F] ">
                            Total Extras: {activeExtrasTotal}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                          {(
                            [
                              ['byes', 'Byes'],
                              ['leg_byes', 'Leg Byes'],
                              ['wides', 'Wides'],
                              ['no_balls', 'No-Balls'],
                              ['penalty', 'Penalty'],
                            ] as const
                          ).map(([key, label]) => (
                            <div key={key}>
                              <label className="block text-[11px] text-[#6E6E73] mb-1">
                                {label}
                              </label>
                              <input
                                type="number"
                                min="0"
                                value={activeInn.extras[key]}
                                onChange={(e) =>
                                  updateActiveInnings((inn) => ({
                                    ...inn,
                                    extras: { ...inn.extras, [key]: e.target.value },
                                  }))
                                }
                                className="apple-input bg-white w-full px-2.5 py-1.5 text-xs "
                              />
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Bowling Table */}
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#1D1D1F]">
                            {activeInn.bowling_team_name || 'Bowling'} Figures
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateActiveInnings((inn) => ({
                                ...inn,
                                bowling: [...inn.bowling, emptyBowlingRow()],
                              }))
                            }
                            className="apple-btn-primary px-2.5 py-1 text-[11px] inline-flex items-center gap-1 sm:px-3 sm:py-1.5 sm:text-xs"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Bowler</span>
                          </button>
                        </div>

                        <div className="space-y-2 sm:space-y-3">
                          {activeInn.bowling.map((bw, bwIdx) => {
                            const linked = Boolean(
                              bw.player_id || matchPlayerByName(bw.player_name)
                            );
                            const econ = computeEconomy(
                              toInt(bw.runs_conceded),
                              bw.overs
                            );
                            const updateBw = (patch: Partial<BowlingRowDraft>) => {
                              updateActiveInnings((inn) => ({
                                ...inn,
                                bowling: inn.bowling.map((r, i) =>
                                  i === bwIdx ? { ...r, ...patch } : r
                                ),
                              }));
                            };
                            const statFields: Array<{
                              label: string;
                              value: string;
                              type?: 'number' | 'text';
                              placeholder?: string;
                              update?: (value: string) => void;
                            }> = [
                              {
                                label: 'O',
                                value: bw.overs,
                                type: 'text',
                                placeholder: '4.0',
                                update: (value: string) => updateBw({ overs: value }),
                              },
                              {
                                label: 'M',
                                value: bw.maidens,
                                update: (value: string) => updateBw({ maidens: value }),
                              },
                              {
                                label: 'R',
                                value: bw.runs_conceded,
                                update: (value: string) =>
                                  updateBw({ runs_conceded: value }),
                              },
                              {
                                label: 'W',
                                value: bw.wickets,
                                update: (value: string) => updateBw({ wickets: value }),
                              },
                              { label: 'Econ', value: econ.toFixed(2) },
                              {
                                label: 'WD',
                                value: bw.wides,
                                update: (value: string) => updateBw({ wides: value }),
                              },
                              {
                                label: 'NB',
                                value: bw.no_balls,
                                update: (value: string) =>
                                  updateBw({ no_balls: value }),
                              },
                              {
                                label: 'Dots',
                                value: bw.dots,
                                update: (value: string) => updateBw({ dots: value }),
                              },
                            ];

                            return (
                              <article
                                key={bw.localId}
                                className="space-y-2 rounded-xl border border-black/[0.08] p-2 dark:border-white/[0.12] sm:space-y-3 sm:p-3"
                              >
                                <div className="flex items-center gap-2">
                                  <div className="min-w-0 flex-1">
                                    <label className="mb-0.5 block text-[10px] text-[#6E6E73] sm:mb-1 sm:text-[11px]">
                                      Bowler {bwIdx + 1}
                                    </label>
                                    <div className="relative flex items-center">
                                      <PlayerSearchInput
                                        players={players}
                                        value={bw.player_name}
                                        onChange={(val) =>
                                          updateBw({
                                            player_name: val,
                                            player_id: matchPlayerByName(val)?.id ?? null,
                                          })
                                        }
                                        placeholder="Search bowler"
                                        className="apple-input w-full px-2 py-1 text-[11px] pr-6 sm:py-1.5 sm:text-xs"
                                      />
                                      {linked && (
                                        <Link2
                                          className="w-3 h-3 text-[#1D1D1F] absolute right-2 pointer-events-none"
                                          aria-label="Linked to the20twenty player"
                                        />
                                      )}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateActiveInnings((inn) => ({
                                        ...inn,
                                        bowling: inn.bowling.filter((_, i) => i !== bwIdx),
                                      }))
                                    }
                                    className="p-1 rounded text-[#86868B] hover:text-[#1D1D1F] hover:bg-[#FEECEE] cursor-pointer"
                                    aria-label="Remove bowler"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>

                                <div className="grid grid-cols-4 sm:grid-cols-4 xl:grid-cols-8 gap-1.5 sm:gap-2">
                                  {statFields.map((field) => (
                                    <div key={field.label} className="min-w-0">
                                      <label className="mb-0.5 block truncate text-[10px] text-[#6E6E73] sm:mb-1 sm:text-[11px]">
                                        {field.label}
                                      </label>
                                      {field.update ? (
                                        <input
                                          type={field.type ?? 'number'}
                                          min={field.type === 'text' ? undefined : '0'}
                                          value={field.value}
                                          onChange={(e) =>
                                            field.update?.(e.target.value)
                                          }
                                          placeholder={field.placeholder}
                                          className="apple-input w-full min-w-0 px-1 py-1 text-center text-[11px] sm:px-2 sm:py-1.5 sm:text-xs"
                                        />
                                      ) : (
                                        <div className="flex min-h-[30px] items-center justify-center px-1 text-[11px] font-medium text-[#6E6E73] sm:min-h-[34px] sm:px-2 sm:text-xs">
                                          {field.value}
                                        </div>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* SUB-TAB 3: FALL OF WICKETS & PARTNERSHIPS */}
                  {subTab === 'timeline' && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {/* Fall of Wickets */}
                      <div className="p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-[#1D1D1F]">
                            Fall of Wickets
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateActiveInnings((inn) => ({
                                ...inn,
                                fall_of_wickets: [
                                  ...inn.fall_of_wickets,
                                  {
                                    localId: uid('fow'),
                                    wicket_number: String(
                                      inn.fall_of_wickets.length + 1
                                    ),
                                    score: '',
                                    overs: '',
                                    out_player_id: null,
                                    out_player_name: '',
                                  },
                                ],
                              }))
                            }
                            className="apple-btn-white px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
                          >
                            <Plus className="w-3 h-3 text-[#1D1D1F]" />
                            <span>Add Wicket</span>
                          </button>
                        </div>

                        {activeInn.fall_of_wickets.length === 0 ? (
                          <p className="text-xs text-[#6E6E73]">
                            Optional. Record each wicket score, over, and dismissed batter.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {activeInn.fall_of_wickets.map((f, fIdx) => (
                              <div
                                key={f.localId}
                                className="grid grid-cols-12 gap-1.5 items-center"
                              >
                                <input
                                  type="number"
                                  min="1"
                                  value={f.wicket_number}
                                  onChange={(e) =>
                                    updateActiveInnings((inn) => ({
                                      ...inn,
                                      fall_of_wickets: inn.fall_of_wickets.map(
                                        (r, i) =>
                                          i === fIdx
                                            ? { ...r, wicket_number: e.target.value }
                                            : r
                                      ),
                                    }))
                                  }
                                  placeholder="#"
                                  aria-label="Wicket number"
                                  className="col-span-2 apple-input bg-white px-2 py-1 text-xs "
                                />
                                <input
                                  type="number"
                                  min="0"
                                  value={f.score}
                                  onChange={(e) =>
                                    updateActiveInnings((inn) => ({
                                      ...inn,
                                      fall_of_wickets: inn.fall_of_wickets.map(
                                        (r, i) =>
                                          i === fIdx
                                            ? { ...r, score: e.target.value }
                                            : r
                                      ),
                                    }))
                                  }
                                  placeholder="Score"
                                  className="col-span-2 apple-input bg-white px-2 py-1 text-xs "
                                />
                                <input
                                  type="text"
                                  value={f.overs}
                                  onChange={(e) =>
                                    updateActiveInnings((inn) => ({
                                      ...inn,
                                      fall_of_wickets: inn.fall_of_wickets.map(
                                        (r, i) =>
                                          i === fIdx
                                            ? { ...r, overs: e.target.value }
                                            : r
                                      ),
                                    }))
                                  }
                                  placeholder="Over (e.g. 4.6)"
                                  className="col-span-2 apple-input bg-white px-2 py-1 text-xs "
                                />
                                <PlayerSearchInput
                                  players={players}
                                  value={f.out_player_name}
                                  onChange={(val) => {
                                    updateActiveInnings((inn) => ({
                                      ...inn,
                                      fall_of_wickets: inn.fall_of_wickets.map(
                                        (r, i) =>
                                          i === fIdx
                                            ? {
                                                ...r,
                                                out_player_name: val,
                                                out_player_id:
                                                  matchPlayerByName(val)?.id ?? null,
                                              }
                                            : r
                                      ),
                                    }))
                                  }}
                                  placeholder="Search batter out"
                                  className="col-span-5 apple-input bg-white px-2 py-1 text-xs"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateActiveInnings((inn) => ({
                                      ...inn,
                                      fall_of_wickets: inn.fall_of_wickets.filter(
                                        (_, i) => i !== fIdx
                                      ),
                                    }))
                                  }
                                  className="col-span-1 flex justify-end p-1 text-[#86868B] hover:text-[#1D1D1F] cursor-pointer"
                                  aria-label="Remove fall of wicket"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Partnerships */}
                      <div className="p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-[#1D1D1F]">
                            Partnerships
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={handleAutoCalculatePartnerships}
                              title="Calculate partnership pairs, total runs, and balls from fall-of-wicket scores and overs. Batter run splits remain manual."
                              className="apple-btn-white px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
                            >
                              <Calculator className="w-3 h-3 text-[#1D1D1F]" />
                              <span>Auto-calc</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateActiveInnings((inn) => ({
                                  ...inn,
                                  partnerships: [
                                    ...inn.partnerships,
                                    {
                                      localId: uid('part'),
                                      wicket_number: String(
                                        inn.partnerships.length + 1
                                      ),
                                      batter1_player_id: null,
                                      batter1_name: '',
                                      batter2_player_id: null,
                                      batter2_name: '',
                                      runs: '0',
                                      balls: '0',
                                      batter1_runs: '0',
                                      batter2_runs: '0',
                                    },
                                  ],
                                }))
                              }
                              className="apple-btn-white px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
                            >
                              <Plus className="w-3 h-3 text-[#1D1D1F]" />
                              <span>Add Partnership</span>
                            </button>
                          </div>
                        </div>

                        {partnershipCalculationError && (
                          <p
                            role="alert"
                            className="text-[11px] leading-4 text-[#B42318]"
                          >
                            {partnershipCalculationError}
                          </p>
                        )}

                        {activeInn.partnerships.length === 0 ? (
                          <p className="text-xs text-[#6E6E73]">
                            Auto-calculate pairs, runs, and balls from fall-of-wicket data, or add partnerships manually. Batter run splits remain manual.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {activeInn.partnerships.map((p, pIdx) => (
                              <div
                                key={p.localId}
                                className="p-2.5 space-y-1.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-medium text-[#6E6E73]">
                                    Wicket #{p.wicket_number || pIdx + 1}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateActiveInnings((inn) => ({
                                        ...inn,
                                        partnerships: inn.partnerships.filter(
                                          (_, i) => i !== pIdx
                                        ),
                                      }))
                                    }
                                    className="text-[#86868B] hover:text-[#1D1D1F] cursor-pointer"
                                    aria-label="Remove partnership"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                                <div className="grid grid-cols-12 gap-1.5">
                                  <PlayerSearchInput
                                    players={players}
                                    value={p.batter1_name}
                                    onChange={(val) => {
                                      updateActiveInnings((inn) => ({
                                        ...inn,
                                        partnerships: inn.partnerships.map((r, i) =>
                                          i === pIdx
                                            ? {
                                                ...r,
                                                batter1_name: val,
                                                batter1_player_id:
                                                  matchPlayerByName(val)?.id ?? null,
                                              }
                                            : r
                                        ),
                                      }))
                                    }}
                                    placeholder="Search batter 1"
                                    className="col-span-4 apple-input px-2 py-1 text-xs"
                                  />
                                  <input
                                    type="number"
                                    min="0"
                                    value={p.batter1_runs}
                                    onChange={(e) =>
                                      updateActiveInnings((inn) => ({
                                        ...inn,
                                        partnerships: inn.partnerships.map((r, i) =>
                                          i === pIdx
                                            ? { ...r, batter1_runs: e.target.value }
                                            : r
                                        ),
                                      }))
                                    }
                                    placeholder="R"
                                    className="col-span-2 apple-input px-2 py-1 text-xs "
                                  />
                                  <PlayerSearchInput
                                    players={players}
                                    value={p.batter2_name}
                                    onChange={(val) => {
                                      updateActiveInnings((inn) => ({
                                        ...inn,
                                        partnerships: inn.partnerships.map((r, i) =>
                                          i === pIdx
                                            ? {
                                                ...r,
                                                batter2_name: val,
                                                batter2_player_id:
                                                  matchPlayerByName(val)?.id ?? null,
                                              }
                                            : r
                                        ),
                                      }))
                                    }}
                                    placeholder="Search batter 2"
                                    className="col-span-4 apple-input px-2 py-1 text-xs"
                                  />
                                  <input
                                    type="number"
                                    min="0"
                                    value={p.batter2_runs}
                                    onChange={(e) =>
                                      updateActiveInnings((inn) => ({
                                        ...inn,
                                        partnerships: inn.partnerships.map((r, i) =>
                                          i === pIdx
                                            ? { ...r, batter2_runs: e.target.value }
                                            : r
                                        ),
                                      }))
                                    }
                                    placeholder="R"
                                    className="col-span-2 apple-input px-2 py-1 text-xs "
                                  />
                                </div>
                                <div className="grid grid-cols-3 gap-1.5">
                                  <input
                                    type="number"
                                    min="1"
                                    value={p.wicket_number}
                                    onChange={(e) =>
                                      updateActiveInnings((inn) => ({
                                        ...inn,
                                        partnerships: inn.partnerships.map((r, i) =>
                                          i === pIdx
                                            ? { ...r, wicket_number: e.target.value }
                                            : r
                                        ),
                                      }))
                                    }
                                    placeholder="Wkt #"
                                    className="apple-input px-2 py-1 text-xs "
                                  />
                                  <input
                                    type="number"
                                    min="0"
                                    value={p.runs}
                                    onChange={(e) =>
                                      updateActiveInnings((inn) => ({
                                        ...inn,
                                        partnerships: inn.partnerships.map((r, i) =>
                                          i === pIdx
                                            ? { ...r, runs: e.target.value }
                                            : r
                                        ),
                                      }))
                                    }
                                    placeholder="Total Runs"
                                    className="apple-input px-2 py-1 text-xs "
                                  />
                                  <input
                                    type="number"
                                    min="0"
                                    value={p.balls}
                                    onChange={(e) =>
                                      updateActiveInnings((inn) => ({
                                        ...inn,
                                        partnerships: inn.partnerships.map((r, i) =>
                                          i === pIdx
                                            ? { ...r, balls: e.target.value }
                                            : r
                                        ),
                                      }))
                                    }
                                    placeholder="Balls"
                                    className="apple-input px-2 py-1 text-xs "
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="px-4 sm:px-6 py-3.5 bg-white dark:bg-[#111114] border-t border-black/[0.06] dark:border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <label className="inline-flex items-center gap-2 text-xs text-[#6E6E73] cursor-pointer">
            <input
              type="checkbox"
              checked={syncStatsAfterSave}
              onChange={(e) => setSyncStatsAfterSave(e.target.checked)}
              className="rounded accent-[#007AFF]"
            />
            <span>Sync player stats after saving (preserves manual baselines)</span>
          </label>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="apple-btn-secondary px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || isLoading || !initialized}
              className="apple-btn-primary px-5 py-2 text-xs inline-flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span>
                {saveScorecard.isPending
                  ? 'Saving Scorecard…'
                  : recalcStats.isPending
                  ? 'Syncing Player Stats…'
                  : 'Save Scorecard'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
