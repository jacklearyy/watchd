# Changelog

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
