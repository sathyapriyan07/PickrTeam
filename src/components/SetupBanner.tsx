import { Database } from 'lucide-react';

export function SetupBanner() {
  return (
    <section aria-labelledby="setup-heading" className="border-y border-border py-6 sm:py-8">
      <div className="flex items-start gap-4">
        <Database aria-hidden="true" className="mt-1 h-5 w-5 shrink-0 text-muted-foreground" />
        <div className="min-w-0">
          <h2 id="setup-heading" className="font-display text-lg font-semibold text-foreground sm:text-xl">
            Connect the match archive
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
            Add your Supabase project URL and anon key to the environment, then run the SQL migration and seed files to load leagues, teams, players, and scorecards.
          </p>
          <div className="mt-4 grid gap-2 text-xs leading-5 text-secondary-foreground sm:grid-cols-3">
            <div><span className="mr-2 text-muted-foreground">01</span>Run the initial schema migration</div>
            <div><span className="mr-2 text-muted-foreground">02</span>Run the seed file</div>
            <div><span className="mr-2 text-muted-foreground">03</span>Add the Supabase values and restart</div>
          </div>
        </div>
      </div>
    </section>
  );
}
