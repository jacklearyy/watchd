-- History of a title marked private stays private, even when the owner's
-- activity is public. Previously only the profile-level setting was checked.
drop policy if exists "events public read" on consumption_events;
create policy "events public read" on consumption_events for select
  using (
    is_public_section(user_id, 'activity')
    and exists (
      select 1 from library_entries e
      where e.id = consumption_events.library_entry_id and e.visibility = 'public'
    )
  );
