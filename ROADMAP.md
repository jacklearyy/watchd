# Roadmap

## Phase 1 — Foundation ✅

- [x] Monorepo, TypeScript, ESLint, Vitest, CI
- [x] Design system: dark-first theme, light mode, accent colours, tokens, skeletons, empty states
- [x] App shell: collapsible sidebar, mobile bottom bar with a More menu, global search
- [x] Database schema, row-level security, storage buckets (DATABASE.md)
- [x] Authentication: email and password, Google OAuth, sign-out
- [x] Profiles: username, display name, bio, avatar, banner, genres, privacy settings
- [x] Metadata: TMDB (movies, TV), AniList (anime, manga), Open Library with Google Books fallback (books), MusicBrainz (music favourites)
- [x] Media pages with backdrop, poster, synopsis, credits, related titles, community rating, trailer
- [x] Library: filters, sorts, poster/list/table views, bulk edit, pagination
- [x] Manual media entry
- [x] Expo mobile app: sign-in, search, media page, library, profile
- [ ] Browser end-to-end tests in CI (Playwright scripts are used locally; not yet wired into CI)

## Phase 2 — Core tracking ✅

- [x] Per-type statuses and terminology, start/completion dates, rewatches and rereads as separate events
- [x] Episode checklists per season, mark season, quick "+1", progress for chapters, volumes and pages
- [x] Runtime calculation per episode, confirmed vs estimated vs manual, optional reading time
- [x] Watchlist priorities, drag-and-drop queue, planned dates, notes, random pick, start now
- [x] Ratings 1–10 in half points with descriptions; reviews with spoilers, drafts, visibility, per-rewatch reviews

## Phase 3 — Dashboard and organisation ✅

- [x] Home dashboard: totals, watch time, current progress, priority queue, upcoming releases, activity, goals, charts, quick add
- [x] Personalised home: featured banner, rails, recommendations with reasons, trending by category, customisable layout
- [ ] Release reminders (needs notification delivery)
- [ ] Upcoming book releases (needs a data source)
- [x] Diary: day/week/month/year, calendar, timeline, heatmap, streaks, backdated and manual entries
- [x] Statistics with periods (week, month, year, previous years, all time, custom) and annual recap
- [x] Favourites (top five per category, reorderable, including songs, albums and artists)
- [x] Custom lists: mixed types, ranked or unranked, drag-and-drop, notes, cover image, visibility
- [x] Goals with progress

## Phase 4 — Advanced (mostly done)

- [x] Import: Letterboxd, MyAnimeList, AniList, Goodreads, generic CSV with field mapping, preview, validation and duplicate detection
- [x] Export CSV/JSON, full backup and merge-only restore, account deletion
- [x] Discover: trending, popular per type, upcoming, recently released, highest rated, "because you liked", genre recommendations
- [x] Upcoming releases from TMDB/AniList next-episode data
- [x] Social schema: follows, review likes and comments (tables and RLS)
- [ ] Social UI: follow buttons, activity feed, likes and comments on reviews
- [ ] Email notifications (preferences are stored; only in-app reminders exist today)
- [ ] Games, podcasts and audiobooks (schema is ready: add an enum value and an adapter)

## Phase 5 — Quality assurance

- [ ] Playwright suite in CI against a Supabase service container
- [ ] Accessibility audit (axe) and keyboard pass on every page
- [ ] Performance: move statistics aggregation into SQL views once libraries exceed ~20k events
- [ ] Deployment hardening: rate limits on the public API routes, error monitoring
