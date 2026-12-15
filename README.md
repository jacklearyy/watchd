# Watchd

Track, rate and review movies, TV shows, anime, books and manga in one place. Inspired by Letterboxd, MyAnimeList, Goodreads, AniList and TV Time.

Watchd is a TypeScript monorepo with a Next.js web app and (from the end of Phase 1) an Expo mobile app, both backed by Supabase.

## Status

Phase 1 (Foundation) is in progress. See [ROADMAP.md](ROADMAP.md) for what works today and what is next, and [CHANGELOG.md](CHANGELOG.md) for changes.

Sections that belong to later phases show a clear "Coming in Phase N" notice. No statistics or demo data are faked.

## Repository layout

```
apps/web            Next.js app (App Router), also hosts the search API for mobile
apps/mobile         Expo (React Native) app for iOS and Android
packages/core       Media types, statuses, ratings, progress and runtime maths (tested)
packages/metadata   TMDB, AniList and Open Library adapters (server-side only, tested)
supabase/migrations SQL schema, row-level security, storage buckets
supabase/tests      SQL checks, e.g. RLS isolation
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
2. **Database.** Apply the migration in `supabase/migrations/` either with the Supabase CLI (`supabase link` then `supabase db push`) or by pasting the SQL into the Supabase SQL editor.
3. **Auth.** In *Authentication → URL Configuration*, add `http://localhost:3000/auth/callback` (and your production URL) as redirect URLs. For Google sign-in, enable the Google provider and add your OAuth client ID and secret.
4. **TMDB.** Create a free account at themoviedb.org, then *Settings → API* and copy the **API Read Access Token** into `TMDB_READ_TOKEN`.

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
| `pnpm test` | Unit tests (Vitest) |

To run the RLS isolation check against a local Postgres with the migration applied: `psql -f supabase/tests/rls_isolation.sql`.

## Deployment

The web app deploys to Vercel: import the repo, set the root directory to `apps/web`, and add the same environment variables. Add the production `/auth/callback` URL in Supabase.

## Attribution

Movie and TV data comes from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB. Anime and manga data comes from AniList; book data from Open Library.
