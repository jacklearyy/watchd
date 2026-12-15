# Watchd

Track, rate and review movies, TV shows, anime, books and manga in one place. Inspired by Letterboxd, MyAnimeList, Goodreads, AniList and TV Time.

Watchd is a TypeScript monorepo with a Next.js web app and (from the end of Phase 1) an Expo mobile app, both backed by Supabase.

## Status

Phases 1 to 3 are complete and Phase 4 is mostly done: tracking, watchlist, reviews, diary, statistics, goals, favourites, lists, import/export and discover all work against real data. Social UI and email notifications are still to come. See [ROADMAP.md](ROADMAP.md) and [CHANGELOG.md](CHANGELOG.md).

Every number is calculated from your stored history. Sample data is available from *Settings → Sample data*, is marked "Sample" everywhere, and can be removed in one step.

## Repository layout

```
apps/web            Next.js app (App Router), also hosts the search API for mobile
apps/mobile         Expo (React Native) app for iOS and Android
packages/core       Media types, statuses, ratings, progress and runtime maths (tested)
packages/core       Also: statistics, goals, date maths and import parsers (tested)
packages/metadata   TMDB, AniList, Open Library, Google Books and MusicBrainz adapters (server-side only, tested)
supabase/migrations SQL schema, row-level security, storage buckets
supabase/tests      SQL checks, e.g. RLS isolation
apps/web/tests      Integration tests against a local Supabase stack
```

## Setup

Requirements: Node 22+, pnpm 10+.

```bash
pnpm install
cp .env.example apps/web/.env.local   # then fill in the values below
pnpm --filter @watchd/web dev         # http://localhost:3000
```

The app runs without any keys, but sign-in, the library and movie/TV search stay off until you add them.

1. **Supabase.** Create a free project at supabase.com. In *Project Settings → API*, copy the project URL, the publishable key and the secret key into `apps/web/.env.local`.
2. **Database.** Apply every migration in `supabase/migrations/`, in order, either with the Supabase CLI (`supabase link` then `supabase db push`) or by pasting the SQL into the Supabase SQL editor.
3. **Auth.** In *Authentication → URL Configuration*, add `http://localhost:3000/auth/callback` (and your production URL) as redirect URLs. For Google sign-in, enable the Google provider and add your OAuth client ID and secret.
4. **TMDB.** Create a free account at themoviedb.org, then *Settings → API* and copy the **API Read Access Token** into `TMDB_READ_TOKEN`. Without it, movie and TV search and those Discover rows show a setup note; everything else works.
5. **Optional.** `GOOGLE_BOOKS_API_KEY` raises the Google Books quota for the book-search fallback.

### Local Supabase (for development and integration tests)

With Docker running: `npx supabase start` from the repo root starts Postgres, Auth, Storage and the API and applies the migrations. It prints a local URL and keys; put them in `apps/web/.env.local` (as the `NEXT_PUBLIC_…` and `SUPABASE_SECRET_KEY` values) and in `apps/web/.env.test.local` (as `SUPABASE_TEST_URL`, `SUPABASE_TEST_PUBLISHABLE_KEY`, `SUPABASE_TEST_SECRET_KEY`). Then:

```bash
cd apps/web && set -a && . ./.env.test.local && set +a && npx vitest run   # integration tests
psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -f supabase/tests/rls_isolation.sql
```

Integration tests skip themselves when those variables are not set (as in CI).

## Importing your history

*Settings → Import* (or `/import`) accepts Letterboxd (`diary.csv` keeps rewatches), MyAnimeList XML (`.xml` or `.xml.gz`), AniList JSON, Goodreads CSV, and any CSV with a header row (you match its columns). You see a preview with problems and duplicates before anything is saved. Titles already in your library are never overwritten. "Match titles online" links rows to TMDB/AniList/book sources for posters and runtimes; unmatched rows become manual entries you can edit.

## Mobile app (Expo)

The phone app talks to the same Supabase project and uses the deployed web app for search, so deploy the web app first.

1. Install **Expo Go** from the App Store or Google Play.
2. `cp apps/mobile/.env.example apps/mobile/.env` and fill in the Supabase URL, publishable key and your web app's URL.
3. `pnpm --filter @watchd/mobile start`, then scan the QR code with your phone's camera (iOS) or Expo Go (Android).

Store builds use EAS (`npx eas-cli@latest build`) and need Apple and Google developer accounts.

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Run every app in development |
| `pnpm build` | Production build |
| `pnpm lint` | ESLint |
| `pnpm typecheck` | TypeScript across the monorepo |
| `pnpm test` | Unit tests (Vitest); integration tests run when the test Supabase variables are set |

To run the RLS isolation check against a local Postgres with the migration applied: `psql -f supabase/tests/rls_isolation.sql`.

## Deployment

The web app deploys to Vercel: import the repo, set the root directory to `apps/web`, and add the same environment variables (`SUPABASE_SECRET_KEY` and `TMDB_READ_TOKEN` as server-only variables; never prefix them with `NEXT_PUBLIC_`). Apply the migrations to your hosted Supabase project with `supabase link` and `supabase db push`, and add the production `/auth/callback` URL in Supabase.

## Known limitations

- Statistics are aggregated on the server from your rows on each request. This is fast for typical libraries (tens of thousands of events) but would need SQL views for very large ones.
- Online matching during import calls external APIs row by row, so large imports with matching on take a few minutes; keep the tab open.
- Social features (follows, likes, comments) have tables and security rules but no screens yet. Public profiles at `/u/username` work.
- Notification preferences are saved, but there is no email delivery yet.

## Attribution

Movie and TV data comes from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB. Anime and manga data comes from AniList; book data from Open Library and Google Books; music data from MusicBrainz.
