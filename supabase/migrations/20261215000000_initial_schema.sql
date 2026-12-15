-- Watchd initial schema (Phase 1)
-- Shared media metadata is kept separate from personal data. Every personal
-- table carries user_id and is protected by row-level security.

create extension if not exists pg_trgm;

-- Enums ---------------------------------------------------------------------
create type media_type as enum ('movie', 'tv', 'anime', 'book', 'manga');
create type library_status as enum ('planned', 'in_progress', 'completed', 'on_hold', 'dropped', 'repeating');
create type priority_level as enum ('very_high', 'high', 'medium', 'low', 'very_low');
create type visibility as enum ('public', 'private');
create type runtime_source as enum ('confirmed', 'estimated', 'manual');
create type metadata_source as enum ('tmdb', 'anilist', 'openlibrary', 'googlebooks', 'musicbrainz', 'manual');
create type event_kind as enum ('movie_watch', 'episode_watch', 'chapter_read', 'pages_read', 'completion', 'manual');

-- Helpers -------------------------------------------------------------------
create or replace function set_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- Profiles ------------------------------------------------------------------
create table profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,30}$'),
  display_name text check (char_length(display_name) <= 60),
  bio text check (char_length(bio) <= 1000),
  avatar_path text,
  banner_path text,
  favourite_genres text[] not null default '{}',
  profile_visibility visibility not null default 'public',
  library_visibility visibility not null default 'public',
  reviews_visibility visibility not null default 'public',
  activity_visibility visibility not null default 'public',
  theme text not null default 'dark' check (theme in ('dark', 'light', 'system')),
  accent_colour text not null default 'amber',
  default_library_view text not null default 'grid' check (default_library_view in ('grid', 'list', 'table')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated_at before update on profiles for each row execute function set_updated_at();

-- Create a profile automatically when a user signs up.
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  base text := lower(regexp_replace(coalesce(new.raw_user_meta_data ->> 'username', split_part(new.email, '@', 1), 'user'), '[^a-z0-9_]', '', 'g'));
  candidate text;
begin
  if char_length(base) < 3 then base := base || 'user'; end if;
  base := left(base, 24);
  candidate := base;
  while exists (select 1 from profiles where username = candidate) loop
    candidate := base || floor(random() * 100000)::text;
  end loop;
  insert into profiles (id, username, display_name)
  values (new.id, candidate, coalesce(new.raw_user_meta_data ->> 'display_name', candidate));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- Shared media metadata -----------------------------------------------------
create table media_items (
  id uuid primary key default gen_random_uuid(),
  type media_type not null,
  title text not null,
  alt_titles text[] not null default '{}',
  synopsis text,
  poster_url text,
  backdrop_url text,
  release_date date,
  release_year int generated always as (extract(year from release_date)::int) stored,
  genres text[] not null default '{}',
  runtime_minutes int check (runtime_minutes > 0),          -- movies; per-episode average for series
  runtime_source runtime_source,
  episode_count int check (episode_count >= 0),
  season_count int check (season_count >= 0),
  chapter_count int check (chapter_count >= 0),
  volume_count int check (volume_count >= 0),
  page_count int check (page_count >= 0),
  status text,                                              -- publication / airing status
  community_rating numeric(4, 2),
  trailer_url text,
  credits jsonb not null default '{}',                      -- directors, cast, authors, studios
  extra jsonb not null default '{}',
  -- Manually entered items belong to their creator until verified.
  created_by uuid references auth.users (id) on delete set null,
  is_manual boolean not null default false,
  fetched_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index media_items_type_idx on media_items (type);
create index media_items_title_trgm on media_items using gin (title gin_trgm_ops);
create trigger media_items_updated_at before update on media_items for each row execute function set_updated_at();

create table media_external_ids (
  media_id uuid not null references media_items (id) on delete cascade,
  source metadata_source not null,
  external_id text not null,
  primary key (source, external_id)
);
create index media_external_ids_media_idx on media_external_ids (media_id);

create table media_episodes (
  id uuid primary key default gen_random_uuid(),
  media_id uuid not null references media_items (id) on delete cascade,
  season_number int not null default 1,
  episode_number int not null,
  title text,
  air_date date,
  runtime_minutes int check (runtime_minutes > 0),
  runtime_source runtime_source,
  unique (media_id, season_number, episode_number)
);

-- Server-side cache for external API responses (no client access).
create table api_cache (
  key text primary key,
  payload jsonb not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- Personal library ----------------------------------------------------------
create table library_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  media_id uuid not null references media_items (id) on delete cascade,
  status library_status not null default 'planned',
  priority priority_level,
  queue_position int,
  rating smallint check (rating between 2 and 20),          -- half points: stored x2
  progress int not null default 0 check (progress >= 0),   -- episodes, chapters or pages
  progress_volume int check (progress_volume >= 0),
  current_season int,
  repeat_count int not null default 0 check (repeat_count >= 0),
  runtime_override_minutes int check (runtime_override_minutes > 0),
  started_on date,
  completed_on date,
  planned_start_on date,
  is_favourite boolean not null default false,
  notes text,
  tags text[] not null default '{}',
  visibility visibility not null default 'public',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, media_id)
);
create index library_entries_user_status_idx on library_entries (user_id, status);
create trigger library_entries_updated_at before update on library_entries for each row execute function set_updated_at();

-- Each viewing/reading is its own event, so rewatches are never double-counted.
create table consumption_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  library_entry_id uuid not null references library_entries (id) on delete cascade,
  media_id uuid not null references media_items (id) on delete cascade,
  episode_id uuid references media_episodes (id) on delete set null,
  kind event_kind not null,
  occurred_on date not null default current_date,
  quantity int not null default 1 check (quantity > 0),     -- episodes, chapters or pages in this event
  minutes int check (minutes >= 0),
  runtime_source runtime_source,
  is_repeat boolean not null default false,
  note text,
  created_at timestamptz not null default now()
);
create index consumption_events_user_date_idx on consumption_events (user_id, occurred_on desc);

create table reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  media_id uuid not null references media_items (id) on delete cascade,
  library_entry_id uuid references library_entries (id) on delete set null,
  consumption_event_id uuid references consumption_events (id) on delete set null,
  rating smallint check (rating between 2 and 20),
  body text,
  contains_spoilers boolean not null default false,
  visibility visibility not null default 'public',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (rating is not null or coalesce(body, '') <> '')
);
create index reviews_user_idx on reviews (user_id, created_at desc);
create trigger reviews_updated_at before update on reviews for each row execute function set_updated_at();

create table lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  description text,
  cover_path text,
  is_ranked boolean not null default false,
  visibility visibility not null default 'public',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger lists_updated_at before update on lists for each row execute function set_updated_at();

create table list_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references lists (id) on delete cascade,
  media_id uuid not null references media_items (id) on delete cascade,
  position int not null,
  note text,
  unique (list_id, media_id)
);

-- Featured favourites (top 4/5 per category), including music.
create table favourites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  category text not null check (category in ('movie', 'tv', 'anime', 'book', 'manga', 'song', 'album', 'artist')),
  media_id uuid references media_items (id) on delete cascade,
  music jsonb,                                              -- MusicBrainz id, title, artist, cover
  position int not null check (position between 1 and 5),
  unique (user_id, category, position),
  check ((media_id is not null) <> (music is not null))
);

-- Row-level security --------------------------------------------------------
alter table profiles enable row level security;
alter table media_items enable row level security;
alter table media_external_ids enable row level security;
alter table media_episodes enable row level security;
alter table api_cache enable row level security;  -- no policies: service role only
alter table library_entries enable row level security;
alter table consumption_events enable row level security;
alter table reviews enable row level security;
alter table lists enable row level security;
alter table list_items enable row level security;
alter table favourites enable row level security;

-- Profiles: public ones readable by anyone; owners manage their own.
create policy "profiles readable when public or own" on profiles for select
  using (profile_visibility = 'public' or id = auth.uid());
create policy "profiles updatable by owner" on profiles for update
  using (id = auth.uid()) with check (id = auth.uid());

-- Media metadata: readable by everyone; written by the server (service role),
-- except manual entries which signed-in users create and edit themselves.
create policy "media readable" on media_items for select using (true);
create policy "manual media insert" on media_items for insert to authenticated
  with check (is_manual and created_by = auth.uid());
create policy "manual media update" on media_items for update to authenticated
  using (is_manual and created_by = auth.uid()) with check (is_manual and created_by = auth.uid());
create policy "external ids readable" on media_external_ids for select using (true);
create policy "episodes readable" on media_episodes for select using (true);

-- Personal tables: owners have full access; others may read public rows of
-- users whose relevant profile setting is public.
create function is_public_section(owner uuid, section text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from profiles p where p.id = owner and p.profile_visibility = 'public' and
      case section
        when 'library' then p.library_visibility = 'public'
        when 'reviews' then p.reviews_visibility = 'public'
        when 'activity' then p.activity_visibility = 'public'
        else false
      end
  )
$$;

create policy "library owner all" on library_entries for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "library public read" on library_entries for select
  using (visibility = 'public' and is_public_section(user_id, 'library'));

create policy "events owner all" on consumption_events for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "events public read" on consumption_events for select
  using (is_public_section(user_id, 'activity'));

create policy "reviews owner all" on reviews for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "reviews public read" on reviews for select
  using (visibility = 'public' and published_at is not null and is_public_section(user_id, 'reviews'));

create policy "lists owner all" on lists for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "lists public read" on lists for select
  using (visibility = 'public' and is_public_section(user_id, 'library'));

create policy "list items owner all" on list_items for all
  using (exists (select 1 from lists l where l.id = list_id and l.user_id = auth.uid()))
  with check (exists (select 1 from lists l where l.id = list_id and l.user_id = auth.uid()));
create policy "list items public read" on list_items for select
  using (exists (select 1 from lists l where l.id = list_id and l.visibility = 'public' and is_public_section(l.user_id, 'library')));

create policy "favourites owner all" on favourites for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "favourites public read" on favourites for select
  using (exists (select 1 from profiles p where p.id = user_id and p.profile_visibility = 'public'));

-- Storage buckets for avatars, banners and list covers ----------------------
insert into storage.buckets (id, name, public) values
  ('avatars', 'avatars', true), ('banners', 'banners', true), ('list-covers', 'list-covers', true)
on conflict (id) do nothing;

create policy "users upload own images" on storage.objects for insert to authenticated
  with check (bucket_id in ('avatars', 'banners', 'list-covers') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "users update own images" on storage.objects for update to authenticated
  using (bucket_id in ('avatars', 'banners', 'list-covers') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "users delete own images" on storage.objects for delete to authenticated
  using (bucket_id in ('avatars', 'banners', 'list-covers') and (storage.foldername(name))[1] = auth.uid()::text);
