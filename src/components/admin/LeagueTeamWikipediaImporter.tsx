import { useRef, useState } from 'react';
import { Download, Search, X } from 'lucide-react';
import { useUpsertTeamMutation } from '../../hooks/useQueries';
import { fetchWikipediaLeagueTeams } from '../../lib/wikipediaLeagueTeams';
import { searchWikipediaArticles, type WikipediaSearchResult } from '../../lib/wikipediaPlayerInfo';
import type { LeagueWithCounts, Team } from '../../types/database';

interface LeagueTeamWikipediaImporterProps {
  league: LeagueWithCounts;
  teams: Team[];
  onClose: () => void;
}

interface TeamCandidate {
  name: string;
  shortCode: string;
  exists: boolean;
  selected: boolean;
}

function normalizeTeamName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function createShortCode(name: string, usedCodes: Set<string>): string {
  const words = name.replace(/\([^)]*\)/g, '').match(/[a-z0-9]+/gi) ?? [];
  const meaningfulWords = words.filter((word) => !/^(the|of|and)$/i.test(word));
  const initials = meaningfulWords.map((word) => word[0]).join('');
  const base =
    (initials.length >= 2 ? initials : name.replace(/[^a-z0-9]/gi, '')).slice(0, 6).toUpperCase() ||
    'TM';

  let code = base;
  let suffix = 2;
  while (usedCodes.has(code)) {
    const suffixText = String(suffix);
    code = `${base.slice(0, 6 - suffixText.length)}${suffixText}`;
    suffix += 1;
  }
  usedCodes.add(code);
  return code;
}

export function LeagueTeamWikipediaImporter({
  league,
  teams,
  onClose,
}: LeagueTeamWikipediaImporterProps) {
  const upsertMutation = useUpsertTeamMutation();
  const [searchQuery, setSearchQuery] = useState(`${league.name} teams`);
  const [searchResults, setSearchResults] = useState<WikipediaSearchResult[]>([]);
  const [selectedTitle, setSelectedTitle] = useState('');
  const [candidates, setCandidates] = useState<TeamCandidate[]>([]);
  const [searching, setSearching] = useState(false);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const searchRequestId = useRef(0);
  const candidateRequestId = useRef(0);

  const leagueTeams = teams.filter((team) => team.league_id === league.id);

  const close = () => {
    searchRequestId.current += 1;
    candidateRequestId.current += 1;
    onClose();
  };

  const searchWikipedia = async () => {
    const query = searchQuery.trim();
    if (!query) {
      setNotice({ type: 'error', text: 'Enter a league or team-list name to search Wikipedia.' });
      return;
    }

    const requestId = ++searchRequestId.current;
    candidateRequestId.current += 1;
    setLoadingCandidates(false);
    setSearching(true);
    setSearchResults([]);
    setSelectedTitle('');
    setCandidates([]);
    setNotice(null);
    try {
      const results = await searchWikipediaArticles(query);
      if (requestId !== searchRequestId.current) return;
      setSearchResults(results);
      if (results.length === 0) {
        setNotice({ type: 'error', text: `No Wikipedia articles matched "${query}".` });
      }
    } catch (error) {
      if (requestId !== searchRequestId.current) return;
      setNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Could not search Wikipedia.',
      });
    } finally {
      if (requestId === searchRequestId.current) setSearching(false);
    }
  };

  const loadArticleTeams = async (title: string) => {
    const requestId = ++candidateRequestId.current;
    setSelectedTitle(title);
    setCandidates([]);
    setLoadingCandidates(true);
    setNotice(null);
    try {
      const names = await fetchWikipediaLeagueTeams(title);
      if (requestId !== candidateRequestId.current) return;

      const existingNames = new Set(leagueTeams.map((team) => normalizeTeamName(team.name)));
      const usedCodes = new Set(leagueTeams.map((team) => team.short_code.toUpperCase()));
      setCandidates(
        names.map((name) => {
          const exists = existingNames.has(normalizeTeamName(name));
          const existingTeam = exists
            ? leagueTeams.find((team) => normalizeTeamName(team.name) === normalizeTeamName(name))
            : null;
          return {
            name,
            shortCode: existingTeam?.short_code ?? createShortCode(name, usedCodes),
            exists,
            selected: !exists,
          };
        })
      );
    } catch (error) {
      if (requestId !== candidateRequestId.current) return;
      setNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Could not read teams from Wikipedia.',
      });
    } finally {
      if (requestId === candidateRequestId.current) setLoadingCandidates(false);
    }
  };

  const importTeams = async () => {
    const selected = candidates.filter((candidate) => candidate.selected && !candidate.exists);
    if (selected.length === 0) {
      setNotice({ type: 'error', text: 'Select at least one new team to import.' });
      return;
    }

    const existingCodes = new Set(leagueTeams.map((team) => team.short_code.toUpperCase()));
    const usedCodes = new Set(existingCodes);
    for (const candidate of selected) {
      const code = candidate.shortCode.trim().toUpperCase();
      if (code.length < 2 || code.length > 6) {
        setNotice({
          type: 'error',
          text: `Enter a short code between 2 and 6 characters for ${candidate.name}.`,
        });
        return;
      }
      if (usedCodes.has(code)) {
        setNotice({
          type: 'error',
          text: `The short code ${code} is already used in this league. Update the duplicate code before importing.`,
        });
        return;
      }
      usedCodes.add(code);
    }

    setSaving(true);
    setNotice(null);
    const importedNames = new Set<string>();
    try {
      for (const candidate of selected) {
        await upsertMutation.mutateAsync({
          league_id: league.id,
          name: candidate.name,
          short_code: candidate.shortCode,
          color_hex: '#007AFF',
          logo_url: null,
          jersey_image_url: null,
          is_active: true,
        });
        importedNames.add(candidate.name);
      }

      setCandidates((previous) =>
        previous.map((candidate) =>
          importedNames.has(candidate.name)
            ? { ...candidate, exists: true, selected: false }
            : candidate
        )
      );
      setNotice({
        type: 'success',
        text: `Imported ${importedNames.size} team(s) into ${league.code}.`,
      });
    } catch (error) {
      setCandidates((previous) =>
        previous.map((candidate) =>
          importedNames.has(candidate.name)
            ? { ...candidate, exists: true, selected: false }
            : candidate
        )
      );
      setNotice({
        type: 'error',
        text: `${importedNames.size ? `Imported ${importedNames.size} team(s). ` : ''}${
          error instanceof Error ? error.message : 'Could not import teams.'
        }`,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-black/40 p-3 sm:p-6">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="league-team-import-title"
        className="mx-auto mt-6 w-full max-w-2xl rounded-2xl bg-white p-4 shadow-xl sm:mt-12 sm:p-6"
      >
        <header className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id="league-team-import-title" className="text-base font-semibold text-[#1D1D1F]">
              Import teams for {league.code}
            </h2>
            <p className="mt-1 text-xs text-[#6E6E73]">
              Search for the league’s Wikipedia article or a dedicated team-list page. Review the
              teams and short codes before importing.
            </p>
          </div>
          <button
            type="button"
            onClick={close}
            disabled={saving}
            aria-label="Close team importer"
            className="rounded-lg p-2 text-[#6E6E73] hover:bg-[#F5F5F7] disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex gap-2">
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => {
              searchRequestId.current += 1;
              candidateRequestId.current += 1;
              setSearchQuery(event.target.value);
              setSearchResults([]);
              setSelectedTitle('');
              setCandidates([]);
              setLoadingCandidates(false);
              setNotice(null);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void searchWikipedia();
              }
            }}
            aria-label="Search Wikipedia for a league team list"
            placeholder="Search Wikipedia"
            className="apple-input min-w-0 flex-1 px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={() => void searchWikipedia()}
            disabled={searching || saving}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-black/10 px-3 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-black/[0.03] disabled:opacity-50"
          >
            <Search className="h-3.5 w-3.5" />
            {searching ? 'Searching…' : 'Search'}
          </button>
        </div>

        {searchResults.length > 0 && (
          <div
            role="listbox"
            aria-label="Wikipedia league articles"
            className="mt-2 max-h-40 overflow-y-auto rounded-lg border border-black/[0.08]"
          >
            {searchResults.map((result) => (
              <button
                key={result.title}
                type="button"
                role="option"
                aria-selected={selectedTitle === result.title}
                onClick={() => void loadArticleTeams(result.title)}
                disabled={loadingCandidates || saving}
                className={`block w-full border-b border-black/[0.05] px-3 py-2 text-left text-sm last:border-b-0 ${
                  selectedTitle === result.title
                    ? 'bg-black/[0.05] font-semibold text-[#1D1D1F]'
                    : 'text-[#3A3A3C] hover:bg-black/[0.03]'
                }`}
              >
                {result.title}
              </button>
            ))}
          </div>
        )}

        {loadingCandidates && (
          <p className="mt-3 text-xs text-[#6E6E73]">Reading team list from Wikipedia…</p>
        )}

        {selectedTitle && candidates.length > 0 && (
          <div className="mt-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#1D1D1F]">
                Teams found in {selectedTitle}
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setCandidates((previous) =>
                      previous.map((candidate) =>
                        candidate.exists ? candidate : { ...candidate, selected: true }
                      )
                    )
                  }
                  disabled={saving}
                  className="text-[11px] font-medium text-[#007AFF] disabled:opacity-50"
                >
                  Select all
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCandidates((previous) =>
                      previous.map((candidate) => ({ ...candidate, selected: false }))
                    )
                  }
                  disabled={saving}
                  className="text-[11px] font-medium text-[#007AFF] disabled:opacity-50"
                >
                  Clear
                </button>
              </div>
            </div>
            <div className="max-h-64 space-y-1 overflow-y-auto rounded-xl border border-black/[0.08] p-2">
              {candidates.map((candidate, index) => (
                <div
                  key={candidate.name}
                  className="grid grid-cols-[auto_minmax(0,1fr)_76px] items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[#F5F5F7]"
                >
                  <input
                    type="checkbox"
                    checked={candidate.selected}
                    disabled={candidate.exists || saving}
                    onChange={(event) =>
                      setCandidates((previous) =>
                        previous.map((item, itemIndex) =>
                          itemIndex === index ? { ...item, selected: event.target.checked } : item
                        )
                      )
                    }
                    aria-label={`Select ${candidate.name}`}
                    className="h-4 w-4 accent-[#007AFF]"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-[#1D1D1F]">{candidate.name}</p>
                    {candidate.exists && (
                      <p className="text-[10px] text-[#6E6E73]">Already in this league</p>
                    )}
                  </div>
                  <input
                    type="text"
                    value={candidate.shortCode}
                    maxLength={6}
                    disabled={candidate.exists || saving}
                    onChange={(event) =>
                      setCandidates((previous) =>
                        previous.map((item, itemIndex) =>
                          itemIndex === index
                            ? { ...item, shortCode: event.target.value.toUpperCase() }
                            : item
                        )
                      )
                    }
                    aria-label={`${candidate.name} short code`}
                    className="apple-input w-full px-2 py-1 text-center text-[11px] uppercase"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {notice && (
          <p
            role={notice.type === 'error' ? 'alert' : 'status'}
            className={`mt-3 text-xs ${
              notice.type === 'error' ? 'text-red-600' : 'text-[#238636]'
            }`}
          >
            {notice.text}
          </p>
        )}

        <footer className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={close}
            disabled={saving}
            className="apple-btn-secondary px-4 py-2 text-xs"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => void importTeams()}
            disabled={saving || candidates.every((candidate) => !candidate.selected || candidate.exists)}
            className="apple-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {saving ? 'Importing…' : 'Import selected teams'}
          </button>
        </footer>
      </section>
    </div>
  );
}
