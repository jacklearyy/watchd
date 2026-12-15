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
