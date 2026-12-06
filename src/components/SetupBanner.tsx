import { Database } from 'lucide-react';

export function SetupBanner() {
  return (
    <div className="apple-card p-6 sm:p-8 bg-white">
      <div className="flex flex-col sm:flex-row sm:items-start gap-4">
        <div className="w-11 h-11 rounded-2xl bg-[#EEF5FF] text-[#007AFF] flex items-center justify-center shrink-0">
          <Database className="w-5 h-5" />
        </div>
        <div className="space-y-3">
          <h2 className="font-display text-xl sm:text-2xl tracking-tight text-[#1D1D1F]">
            Connect Your Supabase Project
          </h2>
          <p className="text-sm text-[#6E6E73] leading-relaxed max-w-2xl">
            All leagues, teams, players, and squads load directly from Supabase Postgres.
            Set <code className="bg-[#F5F5F7] text-[#1D1D1F] px-1.5 py-0.5 rounded-md border border-black/[0.08] text-xs font-semibold">VITE_SUPABASE_URL</code>{' '}
            and{' '}
            <code className="bg-[#F5F5F7] text-[#1D1D1F] px-1.5 py-0.5 rounded-md border border-black/[0.08] text-xs font-semibold">VITE_SUPABASE_ANON_KEY</code>{' '}
            in your environment, then run the SQL migration and seed files.
          </p>
          <div className="apple-surface p-4 text-xs text-[#6E6E73] space-y-1.5">
            <div className="font-semibold text-[#1D1D1F]">Setup Checklist</div>
            <div>1. Run supabase/migrations/001_initial_schema.sql in Supabase SQL Editor</div>
            <div>2. Run supabase/seed.sql to seed IPL, BBL, SA20, MLC, 18 teams &amp; 84 players</div>
            <div>3. Add VITE_SUPABASE_URL &amp; VITE_SUPABASE_ANON_KEY to .env and restart</div>
          </div>
        </div>
      </div>
    </div>
  );
}
