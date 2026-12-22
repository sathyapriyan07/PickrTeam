import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { MatchScorecardView } from '../components/match/MatchScorecardView';
import { useMatchScorecard } from '../hooks/useMatchQueries';
import { buildResultsUrl, getMatchLeagueInfo } from '../lib/resultsLeague';

export function PublicMatchScorecardPage() {
  const { id } = useParams<{ id: string }>();
  const { data: scorecard, isLoading, error } = useMatchScorecard(id);
  const matchYear =
    (scorecard?.match.match_date ?? '').match(/^(\d{4})/)?.[1] ??
    (scorecard?.match.season ?? '').match(/(\d{4})/)?.[1] ??
    null;
  const leagueInfo = scorecard ? getMatchLeagueInfo(scorecard.match) : null;

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-5">
      <div className="flex items-center justify-between">
        <Link
          to={buildResultsUrl(matchYear, leagueInfo?.key)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>
            {matchYear && leagueInfo
              ? `Back to ${leagueInfo.shortCode} ${matchYear} Results`
              : matchYear
              ? `Back to ${matchYear} Results`
              : 'Back to Results'}
          </span>
        </Link>
      </div>

      {isLoading ? (
        <div className="apple-card rounded-3xl bg-white h-64" />
      ) : error ? (
        <div className="apple-card rounded-3xl bg-white p-8 text-sm text-[#B42318]">
          Unable to load match scorecard: {error instanceof Error ? error.message : 'Unknown error'}
        </div>
      ) : !scorecard ? (
        <div className="apple-card rounded-3xl bg-white p-8 text-center space-y-2">
          <h1 className="font-display text-2xl font-semibold text-[#1D1D1F]">
            Match Scorecard Not Found
          </h1>
          <p className="text-xs text-[#6E6E73]">
            This match record does not exist or is no longer published.
          </p>
        </div>
      ) : (
        <MatchScorecardView scorecard={scorecard} showSourceMetadata={false} />
      )}
    </main>
  );
}
