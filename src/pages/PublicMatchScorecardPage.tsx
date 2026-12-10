import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { MatchScorecardView } from '../components/match/MatchScorecardView';
import { useMatchScorecard } from '../hooks/useMatchQueries';

export function PublicMatchScorecardPage() {
  const { id } = useParams<{ id: string }>();
  const { data: scorecard, isLoading, error } = useMatchScorecard(id);

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-5">
      <div className="flex items-center justify-between">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6E6E73] hover:text-[#1D1D1F]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </Link>
      </div>

      {isLoading ? (
        <div className="apple-card rounded-3xl bg-white h-64 animate-pulse" />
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
