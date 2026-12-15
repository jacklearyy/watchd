# Database

Postgres on Supabase. Schema lives in `supabase/migrations/`; every change is a new migration.

## Principles

- **Shared metadata is separate from personal data.** `media_items` holds one row per title for everyone. Personal tables point at it.
- **Every viewing is an event.** `consumption_events` records each watch or read (including rewatches), so watch time and statistics are always calculated from stored data and never double-counted.
- **Row-level security everywhere.** Users can read and write only their own rows. Other users see a row only when it is public and the owner's matching profile setting is public.
- **Extensible types.** Adding games, podcasts or audiobooks means adding a value to the `media_type` enum and an adapter; no table changes.

## Tables

| Table | Purpose | Access |
| --- | --- | --- |
| `profiles` | One per user: username, display name, bio, images, privacy, display preferences. Created automatically on sign-up. | Public profiles readable by all; owner updates |
| `media_items` | Shared metadata: titles, artwork, dates, genres, runtimes, counts, credits | Readable by all; written by the server, or by the creator for manual entries |
| `media_external_ids` | Maps a media item to TMDB, AniList, Open Library and other IDs | Readable by all |
| `media_episodes` | Per-episode numbers, air dates and runtimes for TV and anime | Readable by all |
| `api_cache` | Cached external API responses | Server only |
| `library_entries` | A user's relationship to a title: status, priority, rating, progress, dates, notes, tags | Owner; public rows if library is public |
| `consumption_events` | Each watch, episode, chapter or page session, with minutes and runtime source | Owner; readable if activity is public |
| `reviews` | Rating and/or text, spoiler flag, visibility, optional link to a specific rewatch | Owner; published public reviews if reviews are public |
| `lists`, `list_items` | Custom, ordered, mixed-type lists with per-item notes | Owner; public lists if library is public |
| `favourites` | Featured top five per category, including songs, albums and artists | Owner; readable if profile is public |

## Conventions

- Ratings are stored as integers 2–20 (half points × 2) and shown as 1–10.
- Runtimes carry a `runtime_source` of `confirmed`, `estimated` or `manual` so estimates are always labelled.
- Images live in the `avatars`, `banners` and `list-covers` storage buckets under a folder named after the user's ID.

## Added in Phases 2–4

Migrations `20261215100000_tracking_and_organisation.sql` and `20261215110000_private_entry_history.sql`.

| Change | Purpose |
| --- | --- |
| `consumption_events.run` | Which viewing of a title an event belongs to (1 = first watch, 2 = first rewatch…). Series progress counts distinct episodes in the current run. |
| `consumption_events.origin` | `app`, `manual` (backdated diary entry), `import` or `demo` |
| `consumption_events.progress_after` | Chapter/page position after a reading session, so the diary can show "p. 120 → 180" |
| `library_entries.reading_minutes_override` | Optional reading time per book |
| `is_demo` on library entries, reviews, lists, media and goals | Marks sample data so it is labelled and removable |
| `list_items.added_at` | When an item joined a list |
| `media_items.next_release_on`, `next_release_label`, `country` | Upcoming releases on the dashboard; country statistics |
| `profiles.date_format`, `time_format`, `week_starts_on`, `notification_prefs`, `accent_colour` | Display and notification settings |
| `profiles.dashboard_prefs` | Home page layout: section order, hidden sections, density, banner rotation and featured media types (JSON, read through `normaliseDashboardPrefs`) |
| `goals` | Yearly or custom-period targets: completed titles, episodes, chapters, pages, hours, reviews or backlog reduction |
| `follows`, `review_likes`, `review_comments` | Social features (schema and RLS ready; UI is on the roadmap) |
| `ensure_episodes(media, upto)` | Security-definer function that creates placeholder episode rows when a source has no episode list. Requires the caller to have the title in their library; capped at 5,000 rows. |

### Privacy rules

- History (`consumption_events`) is readable by others only when the owner's activity is public **and** the library entry it belongs to is public. A private library therefore also hides that history.
- Manual titles can be deleted only by the person who created them; shared metadata cannot be deleted by users.

### Backups

`/api/export?scope=all&format=json` produces a `watchd-backup` version 1 file containing media (with external IDs), library entries, events (with season/episode numbers), reviews, lists, list items, favourites and goals. Restoring links titles by external ID, recreates manual titles, and never overwrites a title already in the library.
