# Changelog

## Unreleased — Personalised home dashboard

### Added
- New home page: time-based greeting with a weekly summary, large search, quick add and a rotating featured banner (continue, top of watchlist, a recommendation, last finished, next release, trending). The banner pauses on hover or focus, can be paused, and does not rotate with reduced motion.
- Rails for continue watching and reading (with quick +1), recently watched and read (filter by type), up next (priority, start, remove, "pick something for me" by type, genre and time), recommendations with a reason on every row, upcoming releases with countdowns, trending by category, activity feed with insights and a weekly chart, goals, and recently added.
- Recommendation rows: because you watched, favourite genres, more from your favourite director (TMDB), hidden gems, highly rated titles you haven't seen, and something different. Titles already in your library are left out.
- Customise home: drag or move sections, hide them, comfortable or compact cards, auto-rotation and media types to feature, saved to your account.
- `GET /api/discover?section=` for switching trending categories in place.
- Migration `20261215120000_dashboard_prefs.sql` adds `profiles.dashboard_prefs`.

## Unreleased — Phases 2 to 4

### Added
- Tracking engine: every viewing, episode, chapter or reading session is an event with its run number, so rewatches never double-count and progress is derived from stored events.
- Episode checklists per season, mark season, quick +1, progress by chapters, volumes and pages, manual runtime overrides, estimated vs confirmed time.
- Watchlist with priorities, drag-and-drop queue, planned dates, notes, random pick and "start now".
- Reviews: half-point ratings with descriptions, spoilers, drafts, public/private, per-rewatch reviews, reviews page with filters.
- Diary with calendar, timeline, heatmap, streaks, backdated and manual entries.
- Home dashboard, statistics with period filters and charts (each with a data table), annual recap, goals.
- Favourites (including music via MusicBrainz), custom lists, profile tabs and public profiles at `/u/username`.
- Manual media entry; Google Books fallback for books.
- Import wizard (Letterboxd, MyAnimeList, AniList, Goodreads, generic CSV) with preview, validation and duplicate detection.
- Export (CSV/JSON), full backup and merge-only restore, account email/password change and account deletion.
- Discover sections and personalised recommendations; "All types" search that also searches your own library.
- Sample data, clearly marked "Sample" and removable in one step.
- Settings for date and time format, week start, accent colour and notification preferences.
- Mobile "More" menu so every section is reachable on phones.
- Integration tests against local Supabase (tracking, sample data, export) and extended RLS checks.

### Fixed
- History of a title marked private is no longer readable by others when the owner's activity is public.

## Unreleased — Phase 1

### Added
- Monorepo with Next.js 16 web app and shared `core` and `metadata` packages.
- Initial database schema with row-level security and an RLS isolation test.
- Email and Google sign-in through Supabase Auth.
- Collapsible sidebar, mobile bottom navigation, global search, dark and light themes.
- Debounced search across movies, TV shows, anime, books and manga.
- Media detail pages and a personal library with filters, sorting, three views and pagination.
- Expo mobile app with sign-in, search, media pages, library and profile, sharing `@watchd/core`.
- `/api/media` and `/api/library` endpoints so the mobile app never holds API keys.
- Profile page and settings for profile details, images, privacy and default library view.
