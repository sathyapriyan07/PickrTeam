import type { MatchProviderData } from '../../types/database';

function recordOf(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function firstText(record: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number') return String(value);
  }
  return '';
}

function findFeedRecords(value: unknown, depth = 0): Array<Record<string, unknown>> {
  if (depth > 5 || value === null || value === undefined) return [];
  if (Array.isArray(value)) return value.flatMap((item) => findFeedRecords(item, depth + 1));
  if (typeof value !== 'object') return [];
  const record = recordOf(value);
  const text = firstText(record, ['commentary', 'commentText', 'comment_text', 'text', 'description', 'comment', 'event', 'message']);
  if (text) return [record];
  return Object.values(record).flatMap((item) => findFeedRecords(item, depth + 1));
}

function stringifyData(value: unknown) {
  try { return JSON.stringify(value, null, 2); }
  catch { return String(value); }
}

function DataPanel({ title, value, feed = false }: { title: string; value: unknown; feed?: boolean }) {
  const hasData = value !== null && value !== undefined;
  const records = feed && hasData ? findFeedRecords(value) : [];
  return (
    <section className="rounded-xl border border-black/10 bg-white p-3 dark:border-white/10 dark:bg-[#111312]">
      <h3 className="text-sm font-semibold text-[#1D1D1F] dark:text-[#f0f2ef]">{title}</h3>
      {!hasData ? (
        <p className="mt-2 text-xs text-[#68766d] dark:text-[#a1aaa3]">No data saved for this match.</p>
      ) : feed && records.length > 0 ? (
        <ol className="mt-2 max-h-[28rem] space-y-2 overflow-y-auto">
          {records.slice(0, 250).map((row, index) => {
            const body = firstText(row, ['commentary', 'commentText', 'comment_text', 'text', 'description', 'comment', 'event', 'message']);
            const over = firstText(row, ['over', 'over_number', 'overNumber', 'ball', 'ball_number']);
            const titleText = firstText(row, ['title', 'type', 'event_type', 'tag']);
            return (
              <li key={`${title}-${index}`} className="rounded-lg bg-[#f5f7f5] p-2.5 dark:bg-white/[0.04]">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  {over && <span className="text-[11px] font-semibold text-[#315b45] dark:text-[#a8d5b5]">{over}</span>}
                  {titleText && <span className="text-[10px] font-medium uppercase tracking-wide text-[#68766d] dark:text-[#a1aaa3]">{titleText}</span>}
                </div>
                <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-[#1D1D1F] dark:text-[#e3e8e4]">{body}</p>
              </li>
            );
          })}
          {records.length > 250 && <li className="text-xs text-[#68766d]">Showing 250 of {records.length} saved entries.</li>}
        </ol>
      ) : (
        <details className="mt-2">
          <summary className="cursor-pointer text-xs font-medium text-[#315b45] dark:text-[#a8d5b5]">View saved data</summary>
          <pre className="mt-2 max-h-[28rem] overflow-auto rounded-lg bg-[#f5f7f5] p-2.5 text-[11px] leading-4 text-[#1D1D1F] dark:bg-white/[0.04] dark:text-[#e3e8e4]">{stringifyData(value).slice(0, 100000)}</pre>
        </details>
      )}
    </section>
  );
}

export function MatchProviderDataTab({ data }: { data?: MatchProviderData | null }) {
  return (
    <div className="mx-auto mt-3 grid max-w-6xl gap-3 px-3 sm:grid-cols-2 sm:px-6">
      <DataPanel title="Commentary" value={data?.commentary} feed />
      <DataPanel title="Full commentary" value={data?.full_commentary} feed />
      <DataPanel title="Over summaries" value={data?.overs} feed />
      <DataPanel title="Graphs and win probability" value={data?.graphs} />
      <DataPanel title="Player performance" value={data?.player_performance} />
      <DataPanel title="Partnerships" value={data?.partnerships} feed />
      <div className="sm:col-span-2"><DataPanel title="Ball by ball" value={data?.ball_by_ball} feed /></div>
      {data?.updated_at && <p className="text-[11px] text-[#68766d] dark:text-[#a1aaa3] sm:col-span-2">Cricbuzz data synced {new Date(data.updated_at).toLocaleString()}.</p>}
    </div>
  );
}
