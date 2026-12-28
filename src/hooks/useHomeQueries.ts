import { useQuery } from '@tanstack/react-query';
import { getSupabase, isSupabaseConfigured } from '../lib/supabase';

interface MatchArchiveRow {
  match_date: string | null;
  season: string | null;
}

export function useMatchArchiveSummary() {
  return useQuery({
    queryKey: ['match-archive-summary'],
    enabled: isSupabaseConfigured,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const supabase = getSupabase();
      const years = new Set<string>();
      let matchCount = 0;
      const pageSize = 1000;

      for (let from = 0; ; from += pageSize) {
        const { data, error } = await supabase
          .from('matches')
          .select('match_date, season')
          .order('id', { ascending: true })
          .range(from, from + pageSize - 1);

        if (error) throw new Error(error.message);
        const rows = (data ?? []) as MatchArchiveRow[];
        matchCount += rows.length;
        for (const row of rows) {
          const year = row.match_date?.match(/^(\d{4})/)?.[1] ?? row.season?.match(/(\d{4})/)?.[1];
          if (year) years.add(year);
        }
        if (rows.length < pageSize) break;
      }

      return { matchCount, seasonCount: years.size };
    },
  });
}
