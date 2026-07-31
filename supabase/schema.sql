-- =====================================================================
-- Faceless Ops Deck — database schema
-- =====================================================================
-- Paste this whole file into Supabase Studio -> SQL Editor -> Run.
-- It is idempotent: running it twice is safe.
--
-- Cadence model: sprint = 7 days, PI (program increment) = 3 sprints = 21 days.
--
-- Two roles, enforced by Row-Level Security (not by the UI):
--   strategist -> everything, including combined channel analytics
--   creator    -> the board, their own tasks, their own work logs.
--                 Cannot read channels, metrics, or AI digests at all.
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- 1. Enums
-- ---------------------------------------------------------------------
-- Postgres has no "create type if not exists", so each is guarded.

do $$ begin
  create type user_role as enum ('strategist', 'creator');
exception when duplicate_object then null; end $$;

-- The mandatory taxonomy. Every task carries one of these, which is what
-- makes per-stage cycle time (and therefore bottleneck detection) possible.
do $$ begin
  create type task_type as enum (
    'research', 'script', 'voiceover', 'edit',
    'thumbnail', 'seo', 'publish', 'analytics_review'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type task_status as enum ('backlog', 'todo', 'in_progress', 'review', 'done');
exception when duplicate_object then null; end $$;

do $$ begin
  create type effort_size as enum ('S', 'M', 'L', 'XL');
exception when duplicate_object then null; end $$;

do $$ begin
  create type video_status as enum ('idea', 'in_production', 'scheduled', 'published', 'archived');
exception when duplicate_object then null; end $$;

do $$ begin
  create type metric_source as enum ('youtube_api', 'studio_sheet', 'manual');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------

-- profiles ------------------------------------------------------------
-- A team member. Deliberately NOT keyed on auth.users: the strategist needs to
-- create the team and assign work before everyone has signed in, and a
-- placeholder member may never sign in at all.
--
-- `auth_user_id` links a profile to a real account. It stays null for
-- placeholders, and the trigger in §4 fills it in by matching email the first
-- time that person signs in — so pre-assigned work follows them in.
create table if not exists profiles (
  id                    uuid primary key default gen_random_uuid(),
  auth_user_id          uuid unique references auth.users(id) on delete set null,
  email                 text not null unique,
  display_name          text not null default '',
  role                  user_role not null default 'creator',
  -- Drives the "you're at 6 of 8 this week" capacity meter in the creator view.
  weekly_capacity_points integer not null default 8 check (weekly_capacity_points between 1 and 100),
  avatar_color          text not null default '#22d3ee',
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

-- channels ------------------------------------------------------------
-- No OAuth tokens live here: n8n owns all YouTube pulling and writes in
-- via the service-role key. `ingest_source` exists so in-app OAuth can be
-- added later without a migration.
create table if not exists channels (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null,
  youtube_channel_id text not null unique,
  handle             text,
  ingest_source      text not null default 'n8n' check (ingest_source in ('n8n', 'oauth', 'manual')),
  is_active          boolean not null default true,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- objectives (PI level) ------------------------------------------------
create table if not exists objectives (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  description  text,
  pi_number    integer not null,
  starts_on    date not null,
  ends_on      date not null,
  -- Free-form targets, e.g. {"videos_published": 10, "target_ctr": 0.05}
  targets      jsonb not null default '{}'::jsonb,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint objectives_dates_valid check (ends_on > starts_on),
  constraint objectives_pi_number_unique unique (pi_number)
);

-- sprints --------------------------------------------------------------
create table if not exists sprints (
  id            uuid primary key default gen_random_uuid(),
  objective_id  uuid references objectives(id) on delete set null,
  sprint_number integer not null unique,          -- global, monotonically increasing
  index_in_pi   integer not null check (index_in_pi between 1 and 3),
  starts_on     date not null,
  ends_on       date not null,
  created_at    timestamptz not null default now(),
  constraint sprints_dates_valid check (ends_on > starts_on)
);

-- videos ---------------------------------------------------------------
create table if not exists videos (
  id               uuid primary key default gen_random_uuid(),
  channel_id       uuid not null references channels(id) on delete cascade,
  objective_id     uuid references objectives(id) on delete set null,
  code             text not null,                 -- human handle, e.g. 'V-05'
  title            text not null,
  youtube_video_id text unique,                   -- set once published
  status           video_status not null default 'idea',
  published_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint videos_code_unique_per_channel unique (channel_id, code)
);

-- tasks ----------------------------------------------------------------
create table if not exists tasks (
  id             uuid primary key default gen_random_uuid(),
  video_id       uuid not null references videos(id) on delete cascade,
  sprint_id      uuid references sprints(id) on delete set null,
  type           task_type not null,
  status         task_status not null default 'backlog',
  assignee_id    uuid references profiles(id) on delete set null,
  size           effort_size,
  -- Velocity maths. Creators never see this number; they only pick a size.
  points         integer generated always as (
                   case size
                     when 'S'  then 1
                     when 'M'  then 2
                     when 'L'  then 3
                     when 'XL' then 5
                     else 0
                   end
                 ) stored,
  suggested_due  date,        -- pre-filled from size
  due_date       date,        -- what the member actually committed to
  blocked_reason text,        -- non-null => card renders as blocked
  started_at     timestamptz, -- maintained by trigger, see §4
  completed_at   timestamptz, -- maintained by trigger, see §4
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists tasks_video_idx    on tasks(video_id);
create index if not exists tasks_sprint_idx   on tasks(sprint_id);
create index if not exists tasks_assignee_idx on tasks(assignee_id);
create index if not exists tasks_status_idx   on tasks(status);

-- task_events ----------------------------------------------------------
-- Append-only audit of every status transition, written by a trigger so it
-- can never be forgotten. This table is the ONLY reason per-stage cycle time
-- and future 3/6/12-month performance history are computable — without it
-- that history is unrecoverable after the fact.
create table if not exists task_events (
  id          uuid primary key default gen_random_uuid(),
  task_id     uuid not null references tasks(id) on delete cascade,
  actor_id    uuid references profiles(id) on delete set null,
  from_status task_status,
  to_status   task_status not null,
  occurred_at timestamptz not null default now()
);

create index if not exists task_events_task_idx on task_events(task_id, occurred_at);

-- work_logs ------------------------------------------------------------
create table if not exists work_logs (
  id         uuid primary key default gen_random_uuid(),
  task_id    uuid not null references tasks(id) on delete cascade,
  author_id  uuid not null references profiles(id) on delete cascade,
  minutes    integer check (minutes is null or minutes >= 0),
  note       text,
  logged_at  timestamptz not null default now()
);

create index if not exists work_logs_task_idx   on work_logs(task_id, logged_at desc);
create index if not exists work_logs_author_idx on work_logs(author_id, logged_at desc);

-- video_metrics --------------------------------------------------------
-- Written by n8n. Keyed on youtube_video_id (not video_id) so n8n can insert
-- using the ID it already holds, with no lookup round-trip, and so metrics for
-- videos not yet registered in the dashboard are still captured rather than lost.
-- The trigger in §4 back-fills video_id whenever a match exists.
--
-- impressions / impressions_ctr are NOT available from the YouTube Analytics
-- API (Studio-only). They arrive from the n8n Studio scrape with
-- source = 'studio_sheet'.
create table if not exists video_metrics (
  id                    uuid primary key default gen_random_uuid(),
  youtube_video_id      text not null,
  video_id              uuid references videos(id) on delete cascade,
  metric_date           date not null,
  views                 bigint,
  watch_time_minutes    bigint,
  avg_view_duration_sec integer,
  avg_view_percentage   numeric(5,2),
  subscribers_gained    integer,
  subscribers_lost      integer,
  impressions           bigint,
  impressions_ctr       numeric(6,4),   -- stored as a fraction: 0.0512 = 5.12%
  estimated_revenue     numeric(12,2),
  source                metric_source not null default 'youtube_api',
  updated_at            timestamptz not null default now(),
  constraint video_metrics_unique_per_day unique (youtube_video_id, metric_date)
);

create index if not exists video_metrics_video_idx on video_metrics(video_id, metric_date desc);

-- channel_metrics ------------------------------------------------------
create table if not exists channel_metrics (
  id                 uuid primary key default gen_random_uuid(),
  youtube_channel_id text not null,
  channel_id         uuid references channels(id) on delete cascade,
  metric_date        date not null,
  views              bigint,
  watch_time_minutes bigint,
  subscribers_gained integer,
  subscribers_lost   integer,
  impressions        bigint,
  impressions_ctr    numeric(6,4),
  estimated_revenue  numeric(12,2),
  source             metric_source not null default 'youtube_api',
  updated_at         timestamptz not null default now(),
  constraint channel_metrics_unique_per_day unique (youtube_channel_id, metric_date)
);

create index if not exists channel_metrics_channel_idx on channel_metrics(channel_id, metric_date desc);

-- ai_digests -----------------------------------------------------------
create table if not exists ai_digests (
  id           uuid primary key default gen_random_uuid(),
  sprint_id    uuid references sprints(id) on delete cascade,
  body         text not null,
  model        text not null default 'llama-3.3-70b-versatile',
  generated_at timestamptz not null default now()
);

create index if not exists ai_digests_sprint_idx on ai_digests(sprint_id, generated_at desc);

-- ---------------------------------------------------------------------
-- 3. Helper functions
-- ---------------------------------------------------------------------

-- The caller's profile id. Everything downstream keys off this rather than
-- auth.uid(), because a profile id and an auth user id are no longer the same
-- thing.
--
-- SECURITY DEFINER so it reads `profiles` without re-entering that table's own
-- RLS policies, which would recurse infinitely.
create or replace function current_profile_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select id from profiles where auth_user_id = auth.uid();
$$;

create or replace function is_strategist()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from profiles
    where auth_user_id = auth.uid() and role = 'strategist'
  );
$$;

-- Shared size -> working-days mapping. Kept in SQL as well as TypeScript so
-- the seed file and any future SQL reporting agree with the app.
create or replace function effort_days(p_size effort_size)
returns numeric
language sql
immutable
as $$
  select case p_size
    when 'S'  then 0.5
    when 'M'  then 1.0
    when 'L'  then 2.0
    when 'XL' then 3.0
    else 1.0
  end;
$$;

-- ---------------------------------------------------------------------
-- 4. Triggers
-- ---------------------------------------------------------------------

-- Keep updated_at honest ------------------------------------------------
create or replace function touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array[
    'profiles','channels','objectives','videos','tasks','video_metrics','channel_metrics'
  ] loop
    execute format('drop trigger if exists %I_touch on %I', t, t);
    execute format(
      'create trigger %I_touch before update on %I
       for each row execute function touch_updated_at()', t, t);
  end loop;
end $$;

-- Link or create a profile on signup ------------------------------------
-- If a placeholder profile already exists with this email, claim it — so work
-- the strategist pre-assigned carries over. Otherwise create a fresh profile.
-- Everyone starts as a creator; promote yourself with the UPDATE at the bottom.
create or replace function handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  existing_id uuid;
begin
  select id into existing_id from public.profiles
    where lower(email) = lower(new.email) and auth_user_id is null;

  if existing_id is not null then
    update public.profiles set auth_user_id = new.id where id = existing_id;
  else
    insert into public.profiles (auth_user_id, email, display_name)
    values (
      new.id,
      new.email,
      coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1))
    )
    on conflict (email) do update set auth_user_id = excluded.auth_user_id;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- Record every status transition ----------------------------------------
-- Done in the database rather than the app so a transition can never be
-- missed by a code path that forgot to log it.
create or replace function record_task_transition()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    insert into task_events (task_id, actor_id, from_status, to_status)
    values (new.id, current_profile_id(), null, new.status);
    return new;
  end if;

  if new.status is distinct from old.status then
    insert into task_events (task_id, actor_id, from_status, to_status)
    values (new.id, current_profile_id(), old.status, new.status);

    -- First move into in_progress stamps the clock; it is not reset if the
    -- card bounces back and forth, so cycle time measures the true span.
    if new.status = 'in_progress' and new.started_at is null then
      new.started_at := now();
    end if;

    if new.status = 'done' then
      new.completed_at := now();
    elsif old.status = 'done' then
      new.completed_at := null;   -- reopened
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists tasks_record_transition_ins on tasks;
create trigger tasks_record_transition_ins
  after insert on tasks
  for each row execute function record_task_transition();

drop trigger if exists tasks_record_transition_upd on tasks;
create trigger tasks_record_transition_upd
  before update on tasks
  for each row execute function record_task_transition();

-- Resolve metric rows to videos/channels ---------------------------------
create or replace function resolve_video_metric_fk()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.video_id is null then
    select id into new.video_id from videos
    where youtube_video_id = new.youtube_video_id;
  end if;
  return new;
end;
$$;

drop trigger if exists video_metrics_resolve_fk on video_metrics;
create trigger video_metrics_resolve_fk
  before insert or update on video_metrics
  for each row execute function resolve_video_metric_fk();

create or replace function resolve_channel_metric_fk()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.channel_id is null then
    select id into new.channel_id from channels
    where youtube_channel_id = new.youtube_channel_id;
  end if;
  return new;
end;
$$;

drop trigger if exists channel_metrics_resolve_fk on channel_metrics;
create trigger channel_metrics_resolve_fk
  before insert or update on channel_metrics
  for each row execute function resolve_channel_metric_fk();

-- When a video gains its YouTube ID, adopt any metrics already collected.
create or replace function adopt_orphan_metrics()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.youtube_video_id is not null
     and new.youtube_video_id is distinct from old.youtube_video_id then
    update video_metrics
      set video_id = new.id
      where youtube_video_id = new.youtube_video_id and video_id is null;
  end if;
  return new;
end;
$$;

drop trigger if exists videos_adopt_metrics on videos;
create trigger videos_adopt_metrics
  after update on videos
  for each row execute function adopt_orphan_metrics();

-- ---------------------------------------------------------------------
-- 5. Row-Level Security
-- ---------------------------------------------------------------------
-- This is the load-bearing part of the two-role split. Creators are denied
-- channels / metrics / digests at the database, so the restriction holds
-- even if someone calls the REST API directly rather than using the UI.
--
-- n8n and the nightly cron use the service-role key, which bypasses RLS
-- entirely. That key must never reach client-side code.

-- Supabase normally grants these automatically via default privileges. They are
-- stated explicitly so the schema stands on its own and the permission model is
-- readable in one place. Grants decide which tables a role may attempt to touch;
-- the RLS policies below decide which rows it actually gets.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;

alter table profiles        enable row level security;
alter table channels        enable row level security;
alter table objectives      enable row level security;
alter table sprints         enable row level security;
alter table videos          enable row level security;
alter table tasks           enable row level security;
alter table task_events     enable row level security;
alter table work_logs       enable row level security;
alter table video_metrics   enable row level security;
alter table channel_metrics enable row level security;
alter table ai_digests      enable row level security;

-- profiles -------------------------------------------------------------
drop policy if exists profiles_select on profiles;
create policy profiles_select on profiles for select to authenticated
  using (true);   -- names/avatars are needed to render assignees on cards

drop policy if exists profiles_update_own on profiles;
create policy profiles_update_own on profiles for update to authenticated
  using (id = current_profile_id() or is_strategist())
  with check (id = current_profile_id() or is_strategist());

-- Strategist-only tables ------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['channels','video_metrics','channel_metrics','ai_digests'] loop
    execute format('drop policy if exists %I_strategist_all on %I', t, t);
    execute format(
      'create policy %I_strategist_all on %I for all to authenticated
       using (is_strategist()) with check (is_strategist())', t, t);
  end loop;
end $$;

-- Shared read, strategist write ----------------------------------------
-- Objectives and sprints are readable by everyone: knowing what the team is
-- driving at is motivating, and neither exposes channel or revenue data.
do $$
declare t text;
begin
  foreach t in array array['objectives','sprints','videos'] loop
    execute format('drop policy if exists %I_select_all on %I', t, t);
    execute format(
      'create policy %I_select_all on %I for select to authenticated using (true)', t, t);

    execute format('drop policy if exists %I_strategist_write on %I', t, t);
    execute format(
      'create policy %I_strategist_write on %I for all to authenticated
       using (is_strategist()) with check (is_strategist())', t, t);
  end loop;
end $$;

-- tasks ----------------------------------------------------------------
drop policy if exists tasks_select_all on tasks;
create policy tasks_select_all on tasks for select to authenticated
  using (true);

drop policy if exists tasks_strategist_write on tasks;
create policy tasks_strategist_write on tasks for all to authenticated
  using (is_strategist()) with check (is_strategist());

-- A creator may update only a task assigned to them, and may not reassign it
-- away from themselves. Column-level restrictions (status/size/due_date/
-- blocked_reason only) are enforced in the app's update helpers; the row-level
-- guarantee here is that they cannot touch anyone else's work.
drop policy if exists tasks_assignee_update on tasks;
create policy tasks_assignee_update on tasks for update to authenticated
  using (assignee_id = current_profile_id())
  with check (assignee_id = current_profile_id());

-- task_events ----------------------------------------------------------
-- Insert-only from the trigger (SECURITY DEFINER, so it bypasses these).
-- Readable so the activity feed and cycle-time views work.
drop policy if exists task_events_select on task_events;
create policy task_events_select on task_events for select to authenticated
  using (true);

-- work_logs ------------------------------------------------------------
drop policy if exists work_logs_select on work_logs;
create policy work_logs_select on work_logs for select to authenticated
  using (author_id = current_profile_id() or is_strategist());

drop policy if exists work_logs_insert_own on work_logs;
create policy work_logs_insert_own on work_logs for insert to authenticated
  with check (author_id = current_profile_id());

drop policy if exists work_logs_modify_own on work_logs;
create policy work_logs_modify_own on work_logs for update to authenticated
  using (author_id = current_profile_id()) with check (author_id = current_profile_id());

drop policy if exists work_logs_delete_own on work_logs;
create policy work_logs_delete_own on work_logs for delete to authenticated
  using (author_id = current_profile_id() or is_strategist());

-- ---------------------------------------------------------------------
-- 6. Set up your team
-- ---------------------------------------------------------------------
-- Edit the three emails below and run this block. Use your REAL email for the
-- strategist row — that is the one you will sign in with. The two creator rows
-- can be placeholders; they will be claimed automatically if those people ever
-- sign in with the same address.
--
-- Safe to re-run: it updates rather than duplicating.

insert into profiles (email, display_name, role, weekly_capacity_points, avatar_color)
values
  ('rastronfps@gmail.com',        'Yuvanesh',  'strategist', 10, '#22d3ee'),
  ('padmanabanp1998@gmail.com',   'Padmanaban', 'creator',    8, '#f59e0b'),
  ('josephdiva007@gmail.com',     'Joseph',     'creator',    8, '#a78bfa')
on conflict (email) do update
  set display_name           = excluded.display_name,
      role                   = excluded.role,
      weekly_capacity_points = excluded.weekly_capacity_points,
      avatar_color           = excluded.avatar_color;

-- Verify with:  select email, display_name, role, auth_user_id from profiles;
-- auth_user_id stays null until that person signs in. That is expected.
-- ---------------------------------------------------------------------
