-- =====================================================================
-- Faceless Ops Deck — sample data
-- =====================================================================
-- Run AFTER schema.sql, and after all three of you have signed in once
-- (signing in is what creates the profile rows this script assigns work to).
--
-- Everything is dated relative to current_date, so the board always shows a
-- live sprint mid-flight no matter when you run it.
--
-- Safe to re-run: it clears its own sample rows first. It never touches
-- profiles, so nobody's account or role is affected.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- Reset previous sample data (leaves profiles alone)
-- ---------------------------------------------------------------------
delete from work_logs;
delete from task_events;
delete from tasks;
delete from video_metrics;
delete from channel_metrics;
delete from ai_digests;
delete from videos;
delete from sprints;
delete from objectives;
delete from channels;

do $$
declare
  -- Sprint 5 is the live one: started 2 days ago, so today is day 3 of 7.
  s5_start date := current_date - 2;
  s4_start date := current_date - 9;
  s6_start date := current_date + 5;

  ch_stoic  uuid := gen_random_uuid();
  ch_space  uuid := gen_random_uuid();
  obj_id    uuid := gen_random_uuid();
  sp4       uuid := gen_random_uuid();
  sp5       uuid := gen_random_uuid();
  sp6       uuid := gen_random_uuid();

  -- Whoever exists. The board still renders if only some have signed in.
  strategist_id uuid;
  creator_a     uuid;
  creator_b     uuid;

  v1 uuid := gen_random_uuid();
  v2 uuid := gen_random_uuid();
  v3 uuid := gen_random_uuid();
  v4 uuid := gen_random_uuid();
  v5 uuid := gen_random_uuid();
  v6 uuid := gen_random_uuid();
  v7 uuid := gen_random_uuid();
  v8 uuid := gen_random_uuid();

  t uuid;
begin
  select id into strategist_id from profiles where role = 'strategist'
    order by created_at limit 1;

  select id into creator_a from profiles where role = 'creator'
    order by created_at offset 0 limit 1;

  select id into creator_b from profiles where role = 'creator'
    order by created_at offset 1 limit 1;

  -- Fall back so tasks are still assigned to somebody when the team hasn't
  -- all signed in yet.
  creator_a := coalesce(creator_a, strategist_id);
  creator_b := coalesce(creator_b, creator_a, strategist_id);

  -- -------------------------------------------------------------------
  -- Channels
  -- -------------------------------------------------------------------
  insert into channels (id, name, youtube_channel_id, handle) values
    (ch_stoic, 'Stoic Shorts',      'UC_SAMPLE_STOIC_0001', '@stoicshorts'),
    (ch_space, 'Space Facts Daily', 'UC_SAMPLE_SPACE_0002', '@spacefactsdaily');

  -- -------------------------------------------------------------------
  -- Objective (PI-02) and its three sprints
  -- -------------------------------------------------------------------
  insert into objectives (id, title, description, pi_number, starts_on, ends_on, targets)
  values (
    obj_id,
    'Validate the Stoic shorts niche',
    'Ship 10 videos on Stoic Shorts and find out whether the format holds retention before committing the next quarter to it.',
    2,
    s4_start,
    s6_start + 6,
    '{"videos_published": 10, "target_ctr": 0.05}'::jsonb
  );

  insert into sprints (id, objective_id, sprint_number, index_in_pi, starts_on, ends_on) values
    (sp4, obj_id, 4, 1, s4_start, s4_start + 6),
    (sp5, obj_id, 5, 2, s5_start, s5_start + 6),
    (sp6, obj_id, 6, 3, s6_start, s6_start + 6);

  -- -------------------------------------------------------------------
  -- Videos — a realistic mix of shipped, in-flight and queued
  -- -------------------------------------------------------------------
  insert into videos (id, channel_id, objective_id, code, title, youtube_video_id, status, published_at) values
    (v1, ch_stoic, obj_id, 'V-01', 'Marcus Aurelius on wasted time',    'SAMPLEvid001', 'published', now() - interval '9 days'),
    (v2, ch_stoic, obj_id, 'V-02', 'The Stoic answer to being ignored', 'SAMPLEvid002', 'published', now() - interval '7 days'),
    (v3, ch_stoic, obj_id, 'V-03', 'Why Seneca feared comfort',         'SAMPLEvid003', 'published', now() - interval '4 days'),
    (v4, ch_stoic, obj_id, 'V-04', 'Epictetus on things you cannot control', null, 'in_production', null),
    (v5, ch_stoic, obj_id, 'V-05', 'The 5am myth, examined by a Stoic',      null, 'in_production', null),
    (v6, ch_stoic, obj_id, 'V-06', 'Amor fati, explained in 60 seconds',     null, 'in_production', null),
    (v7, ch_space, obj_id, 'V-07', 'What Voyager 1 is doing right now',      null, 'idea', null),
    (v8, ch_space, obj_id, 'V-08', 'The sound of a black hole',              null, 'idea', null);

  -- -------------------------------------------------------------------
  -- Tasks
  -- -------------------------------------------------------------------
  -- Sprint 4 (finished): the three published videos, all stages done. This is
  -- what gives cycle-time percentiles and the "typical time" hints real data.
  -- -------------------------------------------------------------------
  declare
    v_ids uuid[] := array[v1, v2, v3];
    stages task_type[] := array['research','script','voiceover','edit','thumbnail','seo','publish','analytics_review'];
    vid uuid;
    stg task_type;
    i int;
    j int;
    base timestamptz;
    owner_id uuid;
  begin
    for i in 1..array_length(v_ids, 1) loop
      vid := v_ids[i];
      for j in 1..array_length(stages, 1) loop
        stg := stages[j];
        -- Edit runs slower than everything else, so the bottleneck detector
        -- has something true to find.
        base := (s4_start::timestamptz) + ((i - 1) * interval '2 days') + ((j - 1) * interval '7 hours');
        owner_id := case when stg in ('research','script','seo') then creator_a else creator_b end;

        insert into tasks (video_id, sprint_id, type, status, assignee_id, size,
                           suggested_due, due_date, started_at, completed_at)
        values (
          vid, sp4, stg, 'done', owner_id,
          (case stg when 'edit' then 'L' when 'script' then 'M' when 'voiceover' then 'M' else 'S' end)::effort_size,
          (base + interval '1 day')::date,
          (base + interval '1 day')::date,
          base,
          base + case when stg = 'edit' then interval '2 days 3 hours' else interval '6 hours' end
        );
      end loop;
    end loop;
  end;

  -- -------------------------------------------------------------------
  -- Sprint 5 (live) — the board you'll actually be looking at
  -- -------------------------------------------------------------------

  -- V-04: through the pipeline, sitting in review on the thumbnail
  insert into tasks (video_id, sprint_id, type, status, assignee_id, size, suggested_due, due_date, started_at, completed_at)
  values
    (v4, sp5, 'research',  'done',        creator_a, 'S', s5_start,     s5_start,     s5_start::timestamptz,                   s5_start::timestamptz + interval '3 hours'),
    (v4, sp5, 'script',    'done',        creator_a, 'M', s5_start,     s5_start,     s5_start::timestamptz + interval '4 h',  s5_start::timestamptz + interval '10 hours'),
    (v4, sp5, 'voiceover', 'done',        creator_b, 'M', s5_start + 1, s5_start + 1, s5_start::timestamptz + interval '1 day', s5_start::timestamptz + interval '1 day 5 hours'),
    (v4, sp5, 'edit',      'done',        creator_b, 'L', s5_start + 2, s5_start + 2, s5_start::timestamptz + interval '1 day 6 h', s5_start::timestamptz + interval '2 days 2 hours');

  insert into tasks (video_id, sprint_id, type, status, assignee_id, size, suggested_due, due_date, started_at)
  values (v4, sp5, 'thumbnail', 'review', creator_b, 'S', current_date, current_date, now() - interval '5 hours')
  returning id into t;

  insert into tasks (video_id, sprint_id, type, status, assignee_id, size, suggested_due, due_date)
  values (v4, sp5, 'seo', 'todo', creator_a, 'S', current_date + 1, current_date + 1);

  -- V-05: the blocked example — edit cannot start until the voiceover lands
  insert into tasks (video_id, sprint_id, type, status, assignee_id, size, suggested_due, due_date, started_at, completed_at)
  values
    (v5, sp5, 'research', 'done',        creator_a, 'S', s5_start,     s5_start,     s5_start::timestamptz + interval '2 h', s5_start::timestamptz + interval '5 hours'),
    (v5, sp5, 'script',   'done',        creator_a, 'M', s5_start + 1, s5_start + 1, s5_start::timestamptz + interval '1 day', s5_start::timestamptz + interval '1 day 6 hours');

  insert into tasks (video_id, sprint_id, type, status, assignee_id, size, suggested_due, due_date, started_at)
  values (v5, sp5, 'voiceover', 'in_progress', creator_b, 'M', current_date, current_date, now() - interval '8 hours');

  insert into tasks (video_id, sprint_id, type, status, assignee_id, size, suggested_due, due_date, blocked_reason)
  values (v5, sp5, 'edit', 'todo', creator_b, 'L', current_date + 1, current_date + 2,
          'Waiting on the voiceover for V-05');

  -- V-06: just started this sprint
  insert into tasks (video_id, sprint_id, type, status, assignee_id, size, suggested_due, due_date, started_at)
  values (v6, sp5, 'research', 'in_progress', creator_a, 'S', current_date, current_date, now() - interval '2 hours');

  insert into tasks (video_id, sprint_id, type, status, assignee_id, size, suggested_due, due_date)
  values
    (v6, sp5, 'script', 'todo',    creator_a, 'M', current_date + 1, current_date + 1),
    (v6, sp5, 'edit',   'backlog', creator_b, 'L', null, null);

  -- Next sprint's queue, unsized so the team can size it themselves
  insert into tasks (video_id, sprint_id, type, status, assignee_id)
  values
    (v7, sp6, 'research', 'backlog', creator_a),
    (v8, sp6, 'research', 'backlog', creator_b);

  -- -------------------------------------------------------------------
  -- Work logs on the live sprint
  -- -------------------------------------------------------------------
  insert into work_logs (task_id, author_id, minutes, note, logged_at)
  select id, assignee_id, 45, 'Recorded a first pass, re-doing the last third — pacing was off.', now() - interval '3 hours'
  from tasks where video_id = v5 and type = 'voiceover';

  insert into work_logs (task_id, author_id, minutes, note, logged_at)
  select id, assignee_id, 90, 'Three thumbnail variants done, picking one with the strategist.', now() - interval '2 hours'
  from tasks where video_id = v4 and type = 'thumbnail';

  insert into work_logs (task_id, author_id, minutes, note, logged_at)
  select id, assignee_id, 30, 'Pulled five hooks from the comments on V-02.', now() - interval '1 hour'
  from tasks where video_id = v6 and type = 'research';

  -- -------------------------------------------------------------------
  -- Metrics for the published videos.
  -- impressions / impressions_ctr are marked studio_sheet because they can
  -- only come from your n8n Studio scrape — the Analytics API does not
  -- expose them.
  -- -------------------------------------------------------------------
  insert into video_metrics (youtube_video_id, metric_date, views, watch_time_minutes,
                             avg_view_duration_sec, avg_view_percentage,
                             subscribers_gained, subscribers_lost,
                             impressions, impressions_ctr, estimated_revenue, source)
  select
    m.yt,
    current_date - d,
    (m.base_views * (1.0 - d * 0.06))::bigint,
    (m.base_views * (1.0 - d * 0.06) * 0.7)::bigint,
    38 + (d % 5),
    62.5 - (d * 0.4),
    greatest((m.base_views / 240.0 * (1.0 - d * 0.05))::int, 0),
    (d % 3),
    (m.base_views * 21)::bigint,
    round((0.044 + (d % 4) * 0.003)::numeric, 4),
    round((m.base_views * 0.0021)::numeric, 2),
    'studio_sheet'
  from (values
    ('SAMPLEvid001', 14200),
    ('SAMPLEvid002', 9800),
    ('SAMPLEvid003', 21500)
  ) as m(yt, base_views)
  cross join generate_series(0, 6) as d;

  insert into channel_metrics (youtube_channel_id, metric_date, views, watch_time_minutes,
                               subscribers_gained, subscribers_lost,
                               impressions, impressions_ctr, estimated_revenue, source)
  select
    c.yt,
    current_date - d,
    (c.base * (1.0 - d * 0.04))::bigint,
    (c.base * (1.0 - d * 0.04) * 0.68)::bigint,
    (c.base / 200.0)::int,
    (d % 4),
    (c.base * 19)::bigint,
    round((0.047 + (d % 3) * 0.002)::numeric, 4),
    round((c.base * 0.0019)::numeric, 2),
    'studio_sheet'
  from (values
    ('UC_SAMPLE_STOIC_0001', 45500),
    ('UC_SAMPLE_SPACE_0002', 12300)
  ) as c(yt, base)
  cross join generate_series(0, 6) as d;

  raise notice 'Seeded: 2 channels, 8 videos, sprint % live (day 3 of 7).', 5;
end $$;

commit;
