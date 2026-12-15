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

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';

do $$
begin
  if (select count(*) from library_entries) <> 1 then
    raise exception 'RLS FAIL: bob can see % library rows, expected 1', (select count(*) from library_entries);
  end if;
  begin
    insert into library_entries (user_id, media_id) values
      ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000f1');
    raise exception 'RLS FAIL: bob inserted a row for alice';
  exception when insufficient_privilege then null;
  end;
  if (select count(*) from profiles) <> 2 then
    raise exception 'profiles not auto-created';
  end if;
  raise notice 'RLS isolation OK';
end $$;
rollback;
