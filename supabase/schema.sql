-- Dayline database schema for Supabase.
-- Paste this whole file into Supabase → SQL Editor → New query → Run.
-- Safe to run once on a fresh project.

-- ─────────────────────────────────────────────
-- Profiles: one row per user, holds the public username.
-- ─────────────────────────────────────────────
create table if not exists public.profiles (
  id         uuid primary key references auth.users on delete cascade,
  username   text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Signed-in members can see each other's usernames (for the dashboard and rank).
create policy "members can read profiles"
  on public.profiles for select to authenticated
  using (true);

-- Create the profile automatically when someone signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, username)
  values (new.id, lower(new.raw_user_meta_data ->> 'username'));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ─────────────────────────────────────────────
-- Tasks: private to their owner.
-- Which section a task is in is worked out from its date:
--   due_date = today            → Today
--   due_date > today            → Future
--   due_date < today, not done  → Past
-- So nothing has to run at midnight.
-- ─────────────────────────────────────────────
create table if not exists public.tasks (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  title      text not null check (char_length(title) between 1 and 200),
  due_date   date not null,
  done       boolean not null default false,
  done_at    timestamptz,
  dropped    boolean not null default false,
  moved_from date,
  created_at timestamptz not null default now()
);

create index if not exists tasks_user_due_idx on public.tasks (user_id, due_date);

-- 1.35.1: a description under each task (shown when you tap the task).
alter table public.tasks add column if not exists details text check (char_length(details) <= 2000);

alter table public.tasks enable row level security;

create policy "owner reads own tasks"
  on public.tasks for select to authenticated
  using (auth.uid() = user_id);

create policy "owner adds own tasks"
  on public.tasks for insert to authenticated
  with check (auth.uid() = user_id);

create policy "owner updates own tasks"
  on public.tasks for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Deleting is only for fixing typos (first 15 minutes) or for Future tasks,
-- so nobody can delete unfinished tasks to dodge the Past penalty.
create policy "owner deletes fresh or future tasks"
  on public.tasks for delete to authenticated
  using (
    auth.uid() = user_id
    and not done
    and (due_date > current_date or created_at > now() - interval '15 minutes')
  );

-- Anti-cheat rules that the app UI also follows.
-- current_date is UTC, so one day of slack covers every time zone.
create or replace function public.guard_task()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    if new.due_date < current_date - 1 then
      raise exception 'Tasks cannot be added to past days';
    end if;
    new.done := false;
    new.done_at := null;
    new.dropped := false;
    new.created_at := now();
  else
    if new.user_id <> old.user_id then
      raise exception 'Tasks cannot change owner';
    end if;
    if new.created_at <> old.created_at then
      raise exception 'created_at cannot change';
    end if;
    if new.due_date <> old.due_date and new.due_date < current_date - 1 then
      raise exception 'Tasks cannot be moved into the past';
    end if;
    if new.done and not old.done and new.due_date < current_date - 1 then
      raise exception 'Move a past task to today before finishing it';
    end if;
    if old.dropped and not new.dropped then
      raise exception 'A task you let go stays gone';
    end if;
    if new.done is distinct from old.done then
      new.done_at := case when new.done then now() end;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists tasks_guard on public.tasks;
create trigger tasks_guard
  before insert or update on public.tasks
  for each row execute function public.guard_task();

-- ─────────────────────────────────────────────
-- Rank data: per user, per day, how many tasks there were and how many got done.
-- Only counts leave the database, never task titles.
-- The app turns these counts into points (js/scoring.js).
-- ─────────────────────────────────────────────
create or replace function public.day_counts()
returns table (username text, d date, total int, done int)
language sql
stable
security definer set search_path = public
as $$
  select p.username,
         t.due_date as d,
         count(*)::int as total,
         count(*) filter (where t.done)::int as done
  from public.tasks t
  join public.profiles p on p.id = t.user_id
  group by p.username, t.due_date
$$;

revoke all on function public.day_counts() from public, anon;
grant execute on function public.day_counts() to authenticated;

-- ─────────────────────────────────────────────
-- Habits: daily things you track (water, gym, study, sleep…).
-- Private to their owner. They don't affect points or rank.
-- This section can be run on its own if you set up the rest earlier.
-- ─────────────────────────────────────────────
create table if not exists public.habits (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  name       text not null check (char_length(name) between 1 and 60),
  target     int  not null default 1 check (target between 1 and 100),
  unit       text check (unit is null or char_length(unit) <= 20),
  archived   boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.habit_logs (
  habit_id uuid not null references public.habits on delete cascade,
  user_id  uuid not null default auth.uid() references auth.users on delete cascade,
  d        date not null,
  value    int  not null default 0 check (value between 0 and 1000),
  primary key (habit_id, d)
);

create index if not exists habit_logs_user_d_idx on public.habit_logs (user_id, d);

alter table public.habits enable row level security;
alter table public.habit_logs enable row level security;

drop policy if exists "owner manages own habits" on public.habits;
create policy "owner manages own habits"
  on public.habits for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "owner manages own habit logs" on public.habit_logs;
create policy "owner manages own habit logs"
  on public.habit_logs for all to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.habits h where h.id = habit_id and h.user_id = auth.uid())
    -- today only (one day of slack each way for time zones)
    and d between current_date - 1 and current_date + 1
  );

-- ─────────────────────────────────────────────
-- Profile photos.
-- Stored in the public "avatars" bucket as <user id>/avatar.jpg.
-- This section can be run on its own if you set up the rest earlier.
-- ─────────────────────────────────────────────
alter table public.profiles add column if not exists avatar_url text;

alter table public.profiles drop constraint if exists profiles_avatar_url_check;
alter table public.profiles add constraint profiles_avatar_url_check
  check (avatar_url is null or (char_length(avatar_url) <= 500 and avatar_url like '%/storage/v1/object/public/avatars/%'));

-- People may change their own photo, but never their username.
revoke update on public.profiles from authenticated;
grant update (avatar_url) on public.profiles to authenticated;

drop policy if exists "owner updates own photo" on public.profiles;
create policy "owner updates own photo"
  on public.profiles for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Each person can only write inside their own folder.
drop policy if exists "avatar upload own folder" on storage.objects;
create policy "avatar upload own folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatar replace own folder" on storage.objects;
create policy "avatar replace own folder"
  on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatar delete own folder" on storage.objects;
create policy "avatar delete own folder"
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- Upsert needs to read the existing file first.
drop policy if exists "avatar read own folder" on storage.objects;
create policy "avatar read own folder"
  on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- ─────────────────────────────────────────────
-- Table access for signed-in members.
-- Newer Supabase projects don't open new tables to the app automatically.
-- The row level security policies above still decide which rows each person can touch.
-- ─────────────────────────────────────────────
grant usage on schema public to anon, authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.tasks to authenticated;
grant select, insert, update, delete on public.habits to authenticated;
grant select, insert, update, delete on public.habit_logs to authenticated;

-- ─────────────────────────────────────────────
-- App updates.
-- Public "releases" bucket that the app checks for new versions:
--   releases/latest.json          what's newest (made by scripts/release.mjs)
--   releases/web/<version>.zip    live screen updates
--   releases/apk/<code>.apk       full app updates
-- Anyone can download. Only the release script (with your secret service key) can upload.
-- ─────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('releases', 'releases', true, 104857600,
        array['application/json', 'application/zip', 'application/vnd.android.package-archive', 'application/octet-stream'])
on conflict (id) do nothing;
