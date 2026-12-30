# the20twenty

A full-stack Neo-Brutalist T20 cricket fantasy squad builder for **IPL**, **BBL**, **SA20**, and **MLC**, built with React, Vite, TypeScript, Tailwind CSS, React Query, Zod, and Supabase (Postgres + Auth + RLS + Storage).

## Features

- **4 Seeded Leagues**: IPL, BBL, SA20, and MLC with live team & player counts from Supabase.
- **Interactive Squad Builder**: Search, filter by team/role/overseas, and sort players by credits.
- **Live Rules Validation**:
  - Exactly 11 players
  - 100.0 credit budget
  - Role constraints: Min 1 WK, 3–6 BAT, 1–4 AR, 3–5 BOWL
  - Max 4 overseas players
  - Max 7 players from any single team
  - Captain (2x) and Vice-Captain (1.5x) selection
- **User Squads & Sharing**:
  - Save, view, edit, duplicate, and delete squads under **My Squads**
  - Shareable read-only squad link (`/squad/:id`) powered by a safe `get_shared_squad` RPC
  - Supabase Email + Password and Google OAuth sign-in
- **Admin Panel (`/admin`)**:
  - Protected by `profiles.role === 'admin'` route guard and Postgres RLS
  - Dashboard with counts per league and players per role
  - Leagues, Teams, and Players tables with search, filter, sort, pagination, active toggles, modal create/edit (Zod), and delete confirmation
  - Bulk CSV player import and direct player image upload to Supabase Storage (`player-images` bucket)

## Project Structure

```text
├── supabase/
│   ├── migrations/
│   │   └── 001_initial_schema.sql   # Tables, indexes, triggers, RLS, RPCs, Storage bucket
│   └── seed.sql                     # IPL, BBL, SA20, MLC + teams + players
├── src/
│   ├── components/
│   │   ├── admin/                   # Dashboard, Leagues, Teams, Players CRUD & CSV import
│   │   ├── AuthModal.tsx            # Inline sign-in/sign-up modal
│   │   ├── ConfirmDialog.tsx        # Neo-Brutalist confirmation dialog
│   │   ├── Navbar.tsx               # 3-zone top bar & mobile menu
│   │   ├── PlayerAvatar.tsx         # Image + fallback initials block
│   │   ├── RoleBadge.tsx            # Chunky colored role badges (WK/BAT/AR/BOWL)
│   │   └── SetupBanner.tsx          # Shown if Supabase env vars are missing
│   ├── context/
│   │   └── AuthContext.tsx          # Supabase Auth session & profile role state
│   ├── hooks/
│   │   └── useQueries.ts            # React Query hooks & mutations
│   ├── lib/
│   │   ├── constants.ts             # League accents, role styles, URL sanitizer
│   │   ├── supabase.ts              # Supabase client initialization
│   │   └── validation.ts            # Zod schemas & live squad validation engine
│   ├── pages/
│   │   ├── AdminPage.tsx
│   │   ├── AuthPage.tsx
│   │   ├── HomePage.tsx
│   │   ├── MySquadsPage.tsx
│   │   ├── SharedSquadPage.tsx
│   │   └── SquadBuilderPage.tsx
│   ├── types/
│   │   └── database.ts              # TypeScript interfaces for Supabase schema
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── .env.example
└── package.json
```

## Setup Steps

### 1. Create a Supabase Project

1. Go to [supabase.com](https://supabase.com) and create a new project.
2. In **Project Settings -> API**, copy:
   - **Project URL** -> `VITE_SUPABASE_URL`
   - **anon public key** -> `VITE_SUPABASE_ANON_KEY`

### 2. Configure Environment Variables

Copy `.env.example` to `.env` (or add these variables in your deployment/Secrets panel):

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
```

For **Admin → Cricbuzz API**, add `CRICBUZZ_SCRAPER_API_KEY` to the server environment when using Omkar Cloud, or set `CRICBUZZ_SCRAPER_BASE_URL` to a scraper URL such as `https://cricbuzz-scraper-3nwo.onrender.com` (without brackets). On Vercel, `/api/providers/status` and `/api/providers/fetch` are serverless functions that read these values; redeploy after adding or changing environment variables. The API key is read only by the server and is not sent to the browser. The importer requests `/matches/scorecard?match=<match-id>` and saves the returned match through the standard match import job.

### 3. Run Database Migration & Seed

Open the **SQL Editor** in your Supabase dashboard and run the scripts in order:

1. Run `supabase/migrations/001_initial_schema.sql`
   - Creates `leagues`, `teams`, `players`, `profiles`, `squads`, `squad_players`
   - Adds indexes, `updated_at` triggers, and `handle_new_user()` profile trigger
   - Enables Row Level Security (RLS) on all tables
   - Creates `get_shared_squad(uuid)` and `get_admin_squad_count()` RPC functions
   - Creates the `player-images` storage bucket and RLS policies
2. Run `supabase/seed.sql`
   - Seeds IPL, BBL, SA20, MLC leagues, 18 teams, and 84 players

### 4. Configure Google OAuth (Optional, for Google Login)

1. In Supabase Dashboard -> **Authentication -> Providers -> Google**, enable Google provider and add your Google OAuth Client ID & Secret.
2. In **Authentication -> URL Configuration**, add your app URL (e.g., `http://localhost:3000` and your deployed URL) to **Redirect URLs**.

### 5. Promote a User to Admin via SQL

Sign up or sign in once with your account in the app so your user row exists in `auth.users` and `public.profiles`. Then run this SQL in the Supabase SQL Editor:

```sql
update public.profiles
set role = 'admin'
where email = 'your-email@example.com';
```

Or by user UUID:

```sql
update public.profiles
set role = 'admin'
where id = '00000000-0000-0000-0000-000000000000';
```

Refresh the app and the **Admin** link (`/admin`) will appear in the navigation bar.

### 6. Install & Run Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.
