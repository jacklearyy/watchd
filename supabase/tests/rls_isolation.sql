-- RLS isolation check: run against a database with the migrations applied.
-- Private library rows of one user must be invisible to another.
begin;
grant usage on schema public to authenticated;
grant all on all tables in schema public to authenticated;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'alice@example.test'),
  ('00000000-0000-0000-0000-00000000000b', 'bob@example.test');
insert into media_items (id, type, title) values ('00000000-0000-0000-0000-0000000000f1', 'movie', 'Test Film');
insert into library_entries (user_id, media_id, visibility) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000f1', 'private'),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000f1', 'public');
insert into goals (user_id, title, metric, target, starts_on, ends_on) values
  ('00000000-0000-0000-0000-00000000000a', 'Alice goal', 'completed', 10, '2026-01-01', '2026-12-31');
insert into consumption_events (user_id, library_entry_id, media_id, kind, occurred_on)
  select user_id, id, media_id, 'movie_watch', '2026-06-01' from library_entries where user_id = '00000000-0000-0000-0000-00000000000a';

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';

do $$
begin
  if (select count(*) from library_entries where media_id = '00000000-0000-0000-0000-0000000000f1') <> 1 then
    raise exception 'RLS FAIL: bob can see % library rows for the test film, expected 1', (select count(*) from library_entries where media_id = '00000000-0000-0000-0000-0000000000f1');
  end if;
  begin
    insert into library_entries (user_id, media_id) values
      ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000f1');
    raise exception 'RLS FAIL: bob inserted a row for alice';
  exception when insufficient_privilege then null;
  end;
  if (select count(*) from profiles where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b')) <> 2 then
    raise exception 'profiles not auto-created';
  end if;
  if (select count(*) from goals where user_id = '00000000-0000-0000-0000-00000000000a') <> 0 then
    raise exception 'RLS FAIL: bob can see alice''s goals';
  end if;
  if (select count(*) from consumption_events where user_id = '00000000-0000-0000-0000-00000000000a') <> 0 then
    raise exception 'RLS FAIL: bob can see alice''s private history';
  end if;
  delete from media_items where id = '00000000-0000-0000-0000-0000000000f1';
  if (select count(*) from media_items where id = '00000000-0000-0000-0000-0000000000f1') <> 1 then
    raise exception 'RLS FAIL: bob deleted shared metadata';
  end if;
  raise notice 'RLS isolation OK';
end $$;
rollback;
