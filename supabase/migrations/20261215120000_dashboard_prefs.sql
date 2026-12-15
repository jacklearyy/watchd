-- Home dashboard layout and display preferences, saved per account.
alter table profiles add column if not exists dashboard_prefs jsonb not null default '{}';
