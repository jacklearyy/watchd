-- Watchd Phases 2–4: tracking runs, episode checklists, goals, social
-- architecture, display preferences and sample (demo) data flags.

-- Consumption events ------------------------------------------------------
-- `run` groups events into a viewing/reading run: 1 for the first time, 2 for
-- the first rewatch and so on. Episode progress counts distinct episodes in
-- the entry's current run, so rewatches never double-count progress.
alter table consumption_events
  add column run int not null default 1 check (run >= 1),
  add column origin text not null default 'app' check (origin in ('app', 'manual', 'import', 'demo')),
  add column progress_after int check (progress_after >= 0);
create index consumption_events_entry_idx on consumption_events (library_entry_id, run);
create index consumption_events_episode_idx on consumption_events (episode_id) where episode_id is not null;

-- Library and personal tables --------------------------------------------
alter table library_entries
  add column is_demo boolean not null default false,
  add column reading_minutes_override int check (reading_minutes_override >= 0);
create index library_entries_user_priority_idx on library_entries (user_id, status, queue_position);

alter table reviews add column is_demo boolean not null default false;
alter table lists add column is_demo boolean not null default false;
alter table list_items add column added_at timestamptz not null default now();
alter table media_items add column is_demo boolean not null default false;
alter table media_items add column next_release_on date;
alter table media_items add column next_release_label text;
alter table media_items add column country text;

-- Profiles: display and notification preferences ---------------------------
alter table profiles
  add column date_format text not null default 'd MMM yyyy' check (date_format in ('d MMM yyyy', 'dd/MM/yyyy', 'yyyy-MM-dd', 'MMM d, yyyy')),
  add column time_format text not null default '12h' check (time_format in ('12h', '24h')),
  add column week_starts_on smallint not null default 1 check (week_starts_on in (0, 1)),
  add column notification_prefs jsonb not null default '{"releases": true, "goals": true, "weekly_summary": false}';
alter table profiles drop constraint if exists profiles_accent_colour_check;
alter table profiles add constraint profiles_accent_colour_check
  check (accent_colour in ('amber', 'rose', 'emerald', 'sky', 'violet', 'lime'));

-- Manual media: creators may register a 'manual' external id for their item
-- so every title has a uniform /media/{source}/{id} address.
create policy "manual external id insert" on media_external_ids for insert to authenticated
  with check (
    source = 'manual'
    and exists (select 1 from media_items m where m.id = media_id and m.is_manual and m.created_by = auth.uid())
  );
create policy "manual media delete" on media_items for delete to authenticated
  using (is_manual and created_by = auth.uid());

-- Placeholder episodes for series without per-episode metadata. Callable by
-- signed-in users only for media in their own library, capped at 5,000.
create or replace function ensure_episodes(p_media uuid, p_upto int)
returns void language plpgsql security definer set search_path = public as $$
declare
  have int;
  per_ep int;
  src runtime_source;
begin
  if p_upto is null or p_upto < 1 then return; end if;
  if p_upto > 5000 then p_upto := 5000; end if;
  if not exists (select 1 from library_entries where media_id = p_media and user_id = auth.uid()) then
    raise exception 'not in library';
  end if;
  -- Media with real season data (more than one season, or numbered beyond 1) is left alone.
  if exists (select 1 from media_episodes where media_id = p_media and season_number <> 1) then return; end if;
  select coalesce(max(episode_number), 0) into have from media_episodes where media_id = p_media and season_number = 1;
  if have >= p_upto then return; end if;
  select runtime_minutes, case when runtime_minutes is null then null else 'estimated'::runtime_source end
    into per_ep, src from media_items where id = p_media;
  insert into media_episodes (media_id, season_number, episode_number, runtime_minutes, runtime_source)
  select p_media, 1, n, per_ep, src from generate_series(have + 1, p_upto) n
  on conflict do nothing;
end $$;
revoke all on function ensure_episodes(uuid, int) from public, anon;
grant execute on function ensure_episodes(uuid, int) to authenticated;

-- Goals ---------------------------------------------------------------------
create table goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text check (char_length(title) <= 120),
  metric text not null check (metric in ('completed', 'episodes', 'chapters', 'pages', 'minutes', 'backlog_reduction', 'reviews')),
  media_type media_type,                                    -- null = all types
  target int not null check (target > 0),
  starts_on date not null,
  ends_on date not null,
  baseline int,                                             -- backlog size when a reduction goal was created
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);
create trigger goals_updated_at before update on goals for each row execute function set_updated_at();
alter table goals enable row level security;
create policy "goals owner all" on goals for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Social architecture (optional, personal tracking comes first) -------------
create table follows (
  follower_id uuid not null references auth.users (id) on delete cascade,
  followee_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
alter table follows enable row level security;
create policy "follows readable" on follows for select using (
  follower_id = auth.uid() or followee_id = auth.uid()
  or exists (select 1 from profiles p where p.id = followee_id and p.profile_visibility = 'public')
);
create policy "follow as self" on follows for insert to authenticated with check (follower_id = auth.uid());
create policy "unfollow as self" on follows for delete to authenticated using (follower_id = auth.uid());

create table review_likes (
  review_id uuid not null references reviews (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (review_id, user_id)
);
alter table review_likes enable row level security;
create policy "likes readable" on review_likes for select using (true);
create policy "like as self" on review_likes for insert to authenticated with check (user_id = auth.uid());
create policy "unlike as self" on review_likes for delete to authenticated using (user_id = auth.uid());

create table review_comments (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references reviews (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
alter table review_comments enable row level security;
create policy "comments readable with review" on review_comments for select
  using (exists (select 1 from reviews r where r.id = review_id));  -- inherits the review's RLS
create policy "comment as self" on review_comments for insert to authenticated with check (user_id = auth.uid());
create policy "delete own comment" on review_comments for delete to authenticated using (user_id = auth.uid());

-- Public profiles need to look up the user's own rows by username ------------
create index profiles_username_idx on profiles (username);
