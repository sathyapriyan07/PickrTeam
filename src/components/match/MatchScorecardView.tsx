import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Calendar, ClipboardEdit, ExternalLink, MapPin } from 'lucide-react';
import { useMatchDeliveries } from '../../hooks/useMatchQueries';
import type { MatchFullScorecard } from '../../types/database';

interface MatchScorecardViewProps {
  scorecard: MatchFullScorecard;
  showSourceMetadata?: boolean;
  publicLinkTo?: string;
  onEditScorecard?: () => void;
}

export function MatchScorecardView({
  scorecard,
  showSourceMetadata = false,
  publicLinkTo,
  onEditScorecard,
}: MatchScorecardViewProps) {
  const { match, innings, deliveriesCount } = scorecard;
  const [activeInningsIdx, setActiveInningsIdx] = useState(0);
  const [showDeliveries, setShowDeliveries] = useState(false);

  const { data: deliveries = [], isLoading: delLoading } = useMatchDeliveries(
    match.id,
    showDeliveries && deliveriesCount > 0
  );

  const activeInnings = innings[activeInningsIdx] ?? innings[0] ?? null;

  const inningsDeliveries = activeInnings
    ? deliveries.filter((d) => d.innings_id === activeInnings.id)
    : [];

  return (
    <div className="space-y-5">
      {/* Match Summary Header */}
      <div className="apple-card rounded-2xl bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-black/[0.06] pb-3.5">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E6E73]">
              <span className="font-semibold text-[#007AFF]">{match.format}</span>
              {match.tournament?.name && (
                <>
                  <span>·</span>
                  <span>{match.tournament.name}</span>
                </>
              )}
              {match.series_name && !match.tournament?.name && (
                <>
                  <span>·</span>
                  <span>{match.series_name}</span>
                </>
              )}
              {match.season && (
                <>
                  <span>·</span>
                  <span className="tabular-nums">{match.season}</span>
                </>
              )}
              {match.match_number && (
                <>
                  <span>·</span>
                  <span>Match {match.match_number}</span>
                </>
              )}
            </div>
            <h2 className="font-display text-2xl font-semibold text-[#1D1D1F]">
              {match.title || `${match.home_team_name} vs ${match.away_team_name}`}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`px-2.5 py-1 rounded-md text-xs font-semibold border ${
                match.status === 'Completed'
                  ? 'bg-[#EAF8EE] text-[#157347] border-[#157347]/20'
                  : match.status === 'Live'
                  ? 'bg-[#FEECEE] text-[#B42318] border-[#B42318]/20'
                  : match.status === 'Abandoned'
                  ? 'bg-[#F5F5F7] text-[#6E6E73] border-black/10'
                  : 'bg-[#EEF5FF] text-[#007AFF] border-[#007AFF]/20'
              }`}
            >
              {match.status}
            </span>
            {onEditScorecard && (
              <button
                type="button"
                onClick={onEditScorecard}
                className="apple-btn-primary rounded-lg px-2.5 py-1 text-xs inline-flex items-center gap-1"
              >
                <ClipboardEdit className="w-3.5 h-3.5" />
                <span>{innings.length === 0 ? 'Add Scorecard' : 'Edit Scorecard'}</span>
              </button>
            )}
            {publicLinkTo && (
              <Link
                to={publicLinkTo}
                className="apple-btn-secondary rounded-lg px-2.5 py-1 text-xs inline-flex items-center gap-1"
              >
                <span>Open Page</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        </div>

        {/* Team Scores Strip */}
        {innings.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {innings.map((inn, idx) => (
              <button
                key={inn.id}
                type="button"
                onClick={() => setActiveInningsIdx(idx)}
                className={`text-left rounded-xl p-3 border transition-colors cursor-pointer ${
                  idx === activeInningsIdx
                    ? 'border-[#007AFF] bg-[#EEF5FF]/60'
                    : 'border-black/[0.06] bg-[#F5F5F7]/70 hover:bg-[#F5F5F7]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#6E6E73]">
                  <span className="truncate font-semibold">{inn.batting_team_name}</span>
                  <span>
                    {inn.super_over
                      ? 'Super Over'
                      : `Inn ${inn.innings_number}`}
                  </span>
                </div>
                <div className="text-xl font-semibold text-[#1D1D1F] tabular-nums mt-0.5">
                  {inn.total_runs}/{inn.total_wickets}
                  {inn.declared ? 'd' : ''}
                  <span className="text-xs font-normal text-[#6E6E73] ml-1.5">
                    ({inn.overs} ov)
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Result, Toss, Venue & POTM */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="space-y-1.5">
            {match.match_result && (
              <div className="font-semibold text-sm text-[#1D1D1F]">
                {match.match_result}
              </div>
            )}
            {match.toss_winner && (
              <div className="text-[#6E6E73]">
                Toss: <span className="text-[#1D1D1F] font-medium">{match.toss_winner}</span>
                {match.toss_decision ? ` elected to ${match.toss_decision}` : ''}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3 text-[#6E6E73]">
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Calendar className="w-3.5 h-3.5" />
                {match.match_date}
              </span>
              {match.venue && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {match.venue}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:items-end justify-between gap-2">
            {match.player_of_match_name && (
              <div className="inline-flex items-center gap-2 rounded-xl border border-black/[0.06] bg-[#F5F5F7] px-3 py-2">
                <Award className="w-4 h-4 text-[#B45309] shrink-0" />
                <div className="text-xs">
                  <span className="text-[#6E6E73] mr-1">Player of the Match:</span>
                  {match.player_of_match_player_id ? (
                    <Link
                      to={`/players/${match.player_of_match_player_id}`}
                      className="font-semibold text-[#007AFF] hover:underline"
                    >
                      {match.player_of_match_name}
                    </Link>
                  ) : (
                    <span className="font-semibold text-[#1D1D1F]">
                      {match.player_of_match_name}
                    </span>
                  )}
                </div>
              </div>
            )}

            {showSourceMetadata && (
              <div className="text-[11px] text-[#6E6E73] tabular-nums">
                Source: <span className="font-medium text-[#1D1D1F]">{match.data_source}</span>
                {match.external_match_id && (
                  <span> · Ext ID: {match.external_match_id}</span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Empty Scorecard State */}
      {!activeInnings ? (
        <div className="apple-card rounded-2xl bg-white p-8 text-center space-y-3">
          <div className="text-sm text-[#6E6E73]">
            No detailed innings records stored for this match yet.
          </div>
          {onEditScorecard && (
            <button
              type="button"
              onClick={onEditScorecard}
              className="apple-btn-primary rounded-xl px-4 py-2 text-xs inline-flex items-center gap-1.5"
            >
              <ClipboardEdit className="w-3.5 h-3.5" />
              <span>Add Scorecard</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Innings Sub-navigation */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {innings.map((inn, idx) => (
                <button
                  key={inn.id}
                  type="button"
                  onClick={() => setActiveInningsIdx(idx)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    idx === activeInningsIdx
                      ? 'bg-[#1D1D1F] text-white'
                      : 'bg-white border border-black/[0.08] text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  {inn.super_over
                    ? `Super Over — ${inn.batting_team_name}`
                    : `${inn.innings_number}. ${inn.batting_team_name}`}
                </button>
              ))}
            </div>

            {deliveriesCount > 0 && (
              <button
                type="button"
                onClick={() => setShowDeliveries((v) => !v)}
                className="apple-btn-secondary rounded-lg px-3 py-1.5 text-xs"
              >
                {showDeliveries
                  ? 'Hide Ball-by-Ball'
                  : `View Ball-by-Ball (${deliveriesCount} balls)`}
              </button>
            )}
          </div>

          {showDeliveries ? (
            <div className="apple-card rounded-2xl bg-white overflow-hidden">
              <div className="px-4 py-3 border-b border-black/[0.06] flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-[#1D1D1F]">
                  Ball-by-Ball Commentary — {activeInnings.batting_team_name}
                </h3>
                <span className="text-xs text-[#6E6E73] tabular-nums">
                  {inningsDeliveries.length} deliveries
                </span>
              </div>
              {delLoading ? (
                <div className="p-6 text-xs text-[#6E6E73]">Loading deliveries…</div>
              ) : (
                <div className="max-h-96 overflow-y-auto divide-y divide-black/[0.05]">
                  {inningsDeliveries.map((d) => (
                    <div
                      key={d.id}
                      className="px-4 py-2 text-xs flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-semibold text-[#1D1D1F] tabular-nums w-10 shrink-0">
                          {d.over_number}.{d.ball_number}
                        </span>
                        <span className="text-[#6E6E73] truncate">
                          <span className="text-[#1D1D1F] font-medium">{d.bowler_name}</span> to{' '}
                          <span className="text-[#1D1D1F] font-medium">{d.batter_name}</span>
                          {d.extras_type ? ` (${d.extras_type})` : ''}
                        </span>
                      </div>
                      <div className="shrink-0 flex items-center gap-2 tabular-nums">
                        {d.is_wicket ? (
                          <span className="px-2 py-0.5 rounded bg-[#FEECEE] text-[#B42318] font-semibold">
                            W ({d.wicket_kind})
                          </span>
                        ) : (
                          <span
                            className={`px-2 py-0.5 rounded font-semibold ${
                              d.runs_total >= 4
                                ? 'bg-[#EEF5FF] text-[#007AFF]'
                                : 'bg-[#F5F5F7] text-[#1D1D1F]'
                            }`}
                          >
                            {d.runs_total}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Batting Table */}
              <div className="apple-card rounded-2xl bg-white overflow-hidden">
                <div className="px-4 py-3 border-b border-black/[0.06] flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-base font-semibold text-[#1D1D1F]">
                    {activeInnings.batting_team_name} Batting
                  </h3>
                  <div className="text-xs font-semibold text-[#1D1D1F] tabular-nums">
                    {activeInnings.total_runs}/{activeInnings.total_wickets} ({activeInnings.overs} overs · RR {Number(activeInnings.run_rate).toFixed(2)})
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-black/[0.06] bg-[#F5F5F7]/70 text-[#6E6E73]">
                        <th className="py-2.5 px-4 font-semibold">Batter</th>
                        <th className="py-2.5 px-3 font-semibold">Dismissal</th>
                        <th className="py-2.5 px-3 font-semibold text-right">R</th>
                        <th className="py-2.5 px-3 font-semibold text-right">B</th>
                        <th className="py-2.5 px-3 font-semibold text-right">4s</th>
                        <th className="py-2.5 px-3 font-semibold text-right">6s</th>
                        <th className="py-2.5 px-4 font-semibold text-right">SR</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.05]">
                      {(activeInnings.batting ?? [])
                        .filter((b) => !b.did_not_bat)
                        .map((b) => (
                          <tr key={b.id} className="hover:bg-[#F5F5F7]/40">
                            <td className="py-2.5 px-4 font-medium text-[#1D1D1F] whitespace-nowrap">
                              {b.player_id ? (
                                <Link
                                  to={`/players/${b.player_id}`}
                                  className="text-[#007AFF] hover:underline font-semibold"
                                >
                                  {b.player_name}
                                </Link>
                              ) : (
                                <span>{b.player_name}</span>
                              )}
                              {b.is_not_out && (
                                <span className="ml-1 text-[#007AFF] font-semibold">*</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-[#6E6E73]">{b.dismissal_text}</td>
                            <td className="py-2.5 px-3 text-right font-semibold text-[#1D1D1F] tabular-nums">
                              {b.runs}
                            </td>
                            <td className="py-2.5 px-3 text-right text-[#6E6E73] tabular-nums">
                              {b.balls}
                            </td>
                            <td className="py-2.5 px-3 text-right text-[#6E6E73] tabular-nums">
                              {b.fours}
                            </td>
                            <td className="py-2.5 px-3 text-right text-[#6E6E73] tabular-nums">
                              {b.sixes}
                            </td>
                            <td className="py-2.5 px-4 text-right text-[#1D1D1F] tabular-nums">
                              {Number(b.strike_rate).toFixed(2)}
                            </td>
                          </tr>
                        ))}

                      {/* Extras Row */}
                      {activeInnings.extras && (
                        <tr className="bg-[#F5F5F7]/40 text-xs">
                          <td className="py-2 px-4 font-semibold text-[#1D1D1F]">Extras</td>
                          <td className="py-2 px-3 text-[#6E6E73] tabular-nums" colSpan={5}>
                            b {activeInnings.extras.byes}, lb {activeInnings.extras.leg_byes}, wd{' '}
                            {activeInnings.extras.wides}, nb {activeInnings.extras.no_balls}, pen{' '}
                            {activeInnings.extras.penalty}
                          </td>
                          <td className="py-2 px-4 text-right font-semibold text-[#1D1D1F] tabular-nums">
                            {activeInnings.extras.total_extras}
                          </td>
                        </tr>
                      )}

                      {/* Innings Total Row */}
                      <tr className="bg-[#F5F5F7] font-semibold text-xs text-[#1D1D1F]">
                        <td className="py-2.5 px-4">Total</td>
                        <td className="py-2.5 px-3 text-[#6E6E73] font-normal tabular-nums" colSpan={5}>
                          {activeInnings.overs} overs · Run Rate{' '}
                          {Number(activeInnings.run_rate).toFixed(2)}
                          {activeInnings.target_runs
                            ? ` · Target ${activeInnings.target_runs}`
                            : ''}
                        </td>
                        <td className="py-2.5 px-4 text-right text-sm tabular-nums">
                          {activeInnings.total_runs}/{activeInnings.total_wickets}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Did Not Bat */}
                {(activeInnings.batting ?? []).some((b) => b.did_not_bat) && (
                  <div className="px-4 py-2.5 border-t border-black/[0.06] text-xs text-[#6E6E73]">
                    <span className="font-semibold text-[#1D1D1F] mr-1.5">Did not bat:</span>
                    {(activeInnings.batting ?? [])
                      .filter((b) => b.did_not_bat)
                      .map((b) => b.player_name)
                      .join(', ')}
                  </div>
                )}
              </div>

              {/* Bowling Table */}
              <div className="apple-card rounded-2xl bg-white overflow-hidden">
                <div className="px-4 py-3 border-b border-black/[0.06]">
                  <h3 className="font-display text-base font-semibold text-[#1D1D1F]">
                    {activeInnings.bowling_team_name} Bowling
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-black/[0.06] bg-[#F5F5F7]/70 text-[#6E6E73]">
                        <th className="py-2.5 px-4 font-semibold">Bowler</th>
                        <th className="py-2.5 px-3 font-semibold text-right">O</th>
                        <th className="py-2.5 px-3 font-semibold text-right">M</th>
                        <th className="py-2.5 px-3 font-semibold text-right">R</th>
                        <th className="py-2.5 px-3 font-semibold text-right">W</th>
                        <th className="py-2.5 px-3 font-semibold text-right">ECON</th>
                        <th className="py-2.5 px-3 font-semibold text-right">WD</th>
                        <th className="py-2.5 px-4 font-semibold text-right">NB</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.05]">
                      {(activeInnings.bowling ?? []).map((bw) => (
                        <tr key={bw.id} className="hover:bg-[#F5F5F7]/40">
                          <td className="py-2.5 px-4 font-medium text-[#1D1D1F] whitespace-nowrap">
                            {bw.player_id ? (
                              <Link
                                to={`/players/${bw.player_id}`}
                                className="text-[#007AFF] hover:underline font-semibold"
                              >
                                {bw.player_name}
                              </Link>
                            ) : (
                              <span>{bw.player_name}</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right text-[#1D1D1F] tabular-nums">
                            {bw.overs}
                          </td>
                          <td className="py-2.5 px-3 text-right text-[#6E6E73] tabular-nums">
                            {bw.maidens}
                          </td>
                          <td className="py-2.5 px-3 text-right text-[#1D1D1F] tabular-nums">
                            {bw.runs_conceded}
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold text-[#1D1D1F] tabular-nums">
                            {bw.wickets}
                          </td>
                          <td className="py-2.5 px-3 text-right text-[#6E6E73] tabular-nums">
                            {Number(bw.economy).toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-[#6E6E73] tabular-nums">
                            {bw.wides}
                          </td>
                          <td className="py-2.5 px-4 text-right text-[#6E6E73] tabular-nums">
                            {bw.no_balls}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Fall of Wickets & Partnerships */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Fall of Wickets */}
                <div className="apple-card rounded-2xl bg-white p-4 space-y-2.5">
                  <h3 className="font-display text-sm font-semibold text-[#1D1D1F] border-b border-black/[0.06] pb-2">
                    Fall of Wickets
                  </h3>
                  {(activeInnings.fall_of_wickets ?? []).length === 0 ? (
                    <div className="text-xs text-[#6E6E73]">
                      No fall-of-wickets timeline recorded.
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2 text-xs">
                      {(activeInnings.fall_of_wickets ?? []).map((f) => (
                        <div
                          key={f.id}
                          className="rounded-lg border border-black/[0.06] bg-[#F5F5F7]/70 px-2.5 py-1.5 tabular-nums"
                        >
                          <span className="font-semibold text-[#1D1D1F]">
                            {f.score}-{f.wicket_number}
                          </span>{' '}
                          <span className="text-[#6E6E73]">
                            ({f.out_player_name}, {f.overs} ov)
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Partnerships */}
                <div className="apple-card rounded-2xl bg-white p-4 space-y-2.5">
                  <h3 className="font-display text-sm font-semibold text-[#1D1D1F] border-b border-black/[0.06] pb-2">
                    Partnerships
                  </h3>
                  {(activeInnings.partnerships ?? []).length === 0 ? (
                    <div className="text-xs text-[#6E6E73]">
                      No partnership data recorded.
                    </div>
                  ) : (
                    <div className="space-y-2 text-xs">
                      {(activeInnings.partnerships ?? []).map((p) => {
                        const total = Math.max(1, p.runs);
                        const leftPct = Math.min(100, Math.round((p.batter1_runs / total) * 100));
                        return (
                          <div
                            key={p.id}
                            className="rounded-lg border border-black/[0.05] p-2.5 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[#6E6E73]">
                                <span className="font-semibold text-[#1D1D1F]">
                                  Wkt {p.wicket_number}:
                                </span>{' '}
                                {p.batter1_name} ({p.batter1_runs}) &amp; {p.batter2_name} (
                                {p.batter2_runs})
                              </span>
                              <span className="font-semibold text-[#1D1D1F] tabular-nums shrink-0">
                                {p.runs} ({p.balls})
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-black/[0.08] overflow-hidden flex">
                              <div
                                className="h-full bg-[#007AFF]"
                                style={{ width: `${leftPct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
