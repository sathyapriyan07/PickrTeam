import { useEffect, useMemo, useState } from 'react';
import { Check, Link2, Search } from 'lucide-react';
import {
  useMatches,
  useUpdateMatchTeamLinksMutation,
} from '../../hooks/useMatchQueries';
import { useTeams } from '../../hooks/useQueries';
import type { CricketMatch, Team } from '../../types/database';
import { TeamEmblem } from '../TeamEmblem';

interface TeamLinkDraft {
  homeTeamId: string;
  awayTeamId: string;
}

function TeamLinkSelector({
  label,
  teamId,
  teams,
  onChange,
}: {
  label: string;
  teamId: string;
  teams: Team[];
  onChange: (teamId: string) => void;
}) {
  const linkedTeam = teams.find((team) => team.id === teamId);

  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[10px] font-semibold text-[#6E6E73] dark:text-[#A1A1AA]">
        {label}
      </span>
      <select
        value={teamId}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-lg border border-black/10 bg-white px-2.5 py-2 text-[11px] text-[#1D1D1F] dark:border-white/10 dark:bg-[#1C1C21] dark:text-[#F5F5F7]"
      >
        <option value="">No club linked</option>
        {teams.map((team) => (
          <option key={team.id} value={team.id}>
            {team.short_code} · {team.name}
          </option>
        ))}
      </select>
      {linkedTeam ? (
        <span className="mt-1.5 flex min-h-8 items-center gap-2">
          <TeamEmblem team={linkedTeam} size="sm" />
          <span className="text-[10px] leading-4 text-[#6E6E73] dark:text-[#A1A1AA]">
            {linkedTeam.logo_url
              ? `Scorecard logo: ${linkedTeam.name}`
              : `No logo configured for ${linkedTeam.name}.`}
          </span>
        </span>
      ) : (
        <span className="mt-1.5 block min-h-8 text-[10px] leading-4 text-[#6E6E73] dark:text-[#A1A1AA]">
          Select the club whose crest should appear on the scorecard.
        </span>
      )}
    </label>
  );
}

function getMatchLabel(match: CricketMatch): string {
  return match.title || `${match.home_team_name} vs ${match.away_team_name}`;
}

export function TeamLinksManager() {
  const { data: matches = [], isLoading, isError, error } = useMatches();
  const { data: teams = [], isLoading: teamsLoading } = useTeams(undefined, false);
  const updateLinks = useUpdateMatchTeamLinksMutation();
  const [search, setSearch] = useState('');
  const [drafts, setDrafts] = useState<Record<string, TeamLinkDraft>>({});
  const [visibleLimit, setVisibleLimit] = useState(50);
  const [savedMatchId, setSavedMatchId] = useState<string | null>(null);

  useEffect(() => {
    setDrafts(
      matches.reduce<Record<string, TeamLinkDraft>>((next, match) => {
        next[match.id] = {
          homeTeamId: match.home_team_id ?? '',
          awayTeamId: match.away_team_id ?? '',
        };
        return next;
      }, {})
    );
  }, [matches]);

  const filteredMatches = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return matches;
    return matches.filter((match) =>
      [
        getMatchLabel(match),
        match.home_team_name,
        match.away_team_name,
        match.series_name,
        match.tournament?.name,
        match.match_date,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(query)
    );
  }, [matches, search]);
  const visibleMatches = filteredMatches.slice(0, visibleLimit);

  const updateDraft = (
    matchId: string,
    field: keyof TeamLinkDraft,
    teamId: string
  ) => {
    setSavedMatchId(null);
    setDrafts((current) => ({
      ...current,
      [matchId]: {
        ...current[matchId],
        [field]: teamId,
      },
    }));
  };

  const hasChanges = (match: CricketMatch, draft: TeamLinkDraft) =>
    draft.homeTeamId !== (match.home_team_id ?? '') ||
    draft.awayTeamId !== (match.away_team_id ?? '');

  const saveLinks = (match: CricketMatch, draft: TeamLinkDraft) => {
    setSavedMatchId(null);
    updateLinks.mutate(
      {
        matchId: match.id,
        homeTeamId: draft.homeTeamId || null,
        awayTeamId: draft.awayTeamId || null,
      },
      { onSuccess: () => setSavedMatchId(match.id) }
    );
  };

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            Team Links
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-[#6E6E73] dark:text-[#A1A1AA]">
            Link each match side to a club so its saved logo appears in the match header and scorecard.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF5FF] px-2.5 py-1 text-[10px] font-medium text-[#2454A6] dark:bg-[#142A48] dark:text-[#B9D7FF]">
          <Link2 className="h-3.5 w-3.5" />
          {matches.filter((match) => match.home_team_id && match.away_team_id).length} fully linked
        </div>
      </header>

      <label className="relative block">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A929E]" />
        <input
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setVisibleLimit(50);
          }}
          placeholder="Search matches or teams"
          className="w-full rounded-xl border border-black/10 bg-white py-2.5 pl-9 pr-3 text-xs text-[#1D1D1F] dark:border-white/10 dark:bg-[#1C1C21] dark:text-[#F5F5F7]"
        />
      </label>

      {isError ? (
        <div className="rounded-xl border border-red-500/20 bg-red-50 p-3 text-xs text-red-700 dark:bg-red-950/20 dark:text-red-300">
          Unable to load matches for team linking: {error instanceof Error ? error.message : 'Unknown error'}
        </div>
      ) : updateLinks.error ? (
        <div className="rounded-xl border border-red-500/20 bg-red-50 p-3 text-xs text-red-700 dark:bg-red-950/20 dark:text-red-300">
          Unable to save team links: {updateLinks.error.message}
        </div>
      ) : null}

      {isLoading || teamsLoading ? (
        <div className="apple-card bg-white p-6 text-center text-xs text-[#6E6E73] dark:bg-[#1C1C21] dark:text-[#A1A1AA]">
          Loading matches and clubs…
        </div>
      ) : filteredMatches.length === 0 ? (
        <div className="apple-card bg-white p-6 text-center text-xs text-[#6E6E73] dark:bg-[#1C1C21] dark:text-[#A1A1AA]">
          No matches found.
        </div>
      ) : (
        <div className="space-y-3">
          {visibleMatches.map((match) => {
            const draft = drafts[match.id] ?? {
              homeTeamId: match.home_team_id ?? '',
              awayTeamId: match.away_team_id ?? '',
            };
            const changed = hasChanges(match, draft);

            return (
              <article
                key={match.id}
                className="apple-card space-y-3 bg-white p-3 dark:bg-[#1C1C21] sm:p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {getMatchLabel(match)}
                    </h3>
                    <p className="mt-0.5 truncate text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">
                      {match.match_date}
                      {match.tournament?.name ? ` · ${match.tournament.name}` : ''}
                    </p>
                  </div>
                  {match.home_team_id && match.away_team_id && (
                    <span className="rounded-full bg-[#F0F7F1] px-2 py-1 text-[9px] font-medium text-[#26733A] dark:bg-[#16291C] dark:text-[#9AD5A5]">
                      Both linked
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <TeamLinkSelector
                    label={`Home · ${match.home_team_name}`}
                    teamId={draft.homeTeamId}
                    teams={teams}
                    onChange={(teamId) =>
                      updateDraft(match.id, 'homeTeamId', teamId)
                    }
                  />
                  <TeamLinkSelector
                    label={`Away · ${match.away_team_name}`}
                    teamId={draft.awayTeamId}
                    teams={teams}
                    onChange={(teamId) =>
                      updateDraft(match.id, 'awayTeamId', teamId)
                    }
                  />
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-black/[0.06] pt-2 dark:border-white/[0.08]">
                  {savedMatchId === match.id && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-green-700 dark:text-green-400">
                      <Check className="h-3.5 w-3.5" />
                      Saved
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={!changed || updateLinks.isPending}
                    onClick={() => saveLinks(match, draft)}
                    className="rounded-lg bg-[#203F91] px-3 py-1.5 text-[10px] font-semibold text-white transition-colors hover:bg-[#183374] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {updateLinks.isPending ? 'Saving…' : 'Save team links'}
                  </button>
                </div>
              </article>
            );
          })}
          {filteredMatches.length > visibleMatches.length && (
            <button
              type="button"
              onClick={() => setVisibleLimit((limit) => limit + 50)}
              className="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-xs font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] dark:border-white/10 dark:bg-[#1C1C21] dark:text-[#F5F5F7] dark:hover:bg-white/[0.06]"
            >
              Show more matches ({filteredMatches.length - visibleMatches.length} remaining)
            </button>
          )}
        </div>
      )}
    </div>
  );
}
