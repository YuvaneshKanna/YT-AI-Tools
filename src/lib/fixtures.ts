/**
 * Fixture data mirroring supabase/seed.sql.
 *
 * Used only by the dev-only /preview route, so the board can be designed and
 * reviewed without a live database. Kept in sync with the seed by hand — if
 * they drift, the preview is still representative, which is all it needs to be.
 */

import { addDays, format, subDays } from 'date-fns'
import type { Profile, Sprint, Task, Video, WorkLog } from './types'

const d = (date: Date) => format(date, 'yyyy-MM-dd')
/** A timestamp `h` hours after the sprint began — cycle time needs real clock time. */
const ts = (hoursFromSprintStart: number) =>
  new Date(sprintStart.getTime() + hoursFromSprintStart * 3600_000).toISOString()
const now = new Date()

// Sprint 5 started 2 days ago -> today is day 3 of 7, as in the seed.
const sprintStart = subDays(now, 2)

export const fixtureToday = d(now)

export const fixtureSprint: Sprint = {
  id: 'sprint-5',
  objective_id: 'obj-2',
  sprint_number: 5,
  index_in_pi: 2,
  starts_on: d(sprintStart),
  ends_on: d(addDays(sprintStart, 6)),
}

export const fixtureProfiles: Profile[] = [
  {
    id: 'p-strategist',
    auth_user_id: 'auth-1',
    email: 'rastronfps@gmail.com',
    display_name: 'Yuvanesh',
    role: 'strategist',
    weekly_capacity_points: 10,
    avatar_color: '#22d3ee',
  },
  {
    id: 'p-padma',
    auth_user_id: null,
    email: 'padmanabanp1998@gmail.com',
    display_name: 'Padmanaban',
    role: 'creator',
    weekly_capacity_points: 8,
    avatar_color: '#f59e0b',
  },
  {
    id: 'p-joseph',
    auth_user_id: null,
    email: 'josephdiva007@gmail.com',
    display_name: 'Joseph',
    role: 'creator',
    weekly_capacity_points: 8,
    avatar_color: '#a78bfa',
  },
]

export const fixtureVideos: Video[] = [
  { id: 'v4', channel_id: 'c1', objective_id: 'obj-2', code: 'V-04', title: 'Epictetus on things you cannot control', youtube_video_id: null, status: 'in_production', published_at: null },
  { id: 'v5', channel_id: 'c1', objective_id: 'obj-2', code: 'V-05', title: 'The 5am myth, examined by a Stoic', youtube_video_id: null, status: 'in_production', published_at: null },
  { id: 'v6', channel_id: 'c1', objective_id: 'obj-2', code: 'V-06', title: 'Amor fati, explained in 60 seconds', youtube_video_id: null, status: 'in_production', published_at: null },
  { id: 'v7', channel_id: 'c2', objective_id: 'obj-2', code: 'V-07', title: 'What Voyager 1 is doing right now', youtube_video_id: null, status: 'idea', published_at: null },
]

let n = 0
function task(t: Partial<Task> & Pick<Task, 'video_id' | 'type' | 'status'>): Task {
  n += 1
  const points = { S: 1, M: 2, L: 3, XL: 5 }[t.size ?? 'S'] ?? 0
  return {
    id: `t-${n}`,
    sprint_id: 'sprint-5',
    assignee_id: null,
    size: null,
    points: t.size ? points : 0,
    suggested_due: null,
    due_date: null,
    blocked_reason: null,
    started_at: null,
    completed_at: null,
    created_at: d(sprintStart),
    ...t,
  }
}

export const fixtureTasks: Task[] = [
  // V-04 — moved through to review on the thumbnail
  task({ video_id: 'v4', type: 'research', status: 'done', assignee_id: 'p-padma', size: 'S', started_at: ts(1), completed_at: ts(4) }),
  task({ video_id: 'v4', type: 'script', status: 'done', assignee_id: 'p-padma', size: 'M', started_at: ts(5), completed_at: ts(13) }),
  task({ video_id: 'v4', type: 'voiceover', status: 'done', assignee_id: 'p-joseph', size: 'M', started_at: ts(24), completed_at: ts(31) }),
  task({ video_id: 'v4', type: 'edit', status: 'done', assignee_id: 'p-joseph', size: 'L', started_at: ts(32), completed_at: ts(82) }),
  task({ video_id: 'v4', type: 'thumbnail', status: 'review', assignee_id: 'p-joseph', size: 'S', due_date: fixtureToday, started_at: new Date(now.getTime() - 5 * 3600_000).toISOString() }),
  task({ video_id: 'v4', type: 'seo', status: 'todo', assignee_id: 'p-padma', size: 'S', due_date: d(addDays(now, 1)) }),

  // V-05 — the blocked example
  task({ video_id: 'v5', type: 'research', status: 'done', assignee_id: 'p-padma', size: 'S', started_at: ts(2), completed_at: ts(6) }),
  task({ video_id: 'v5', type: 'script', status: 'done', assignee_id: 'p-padma', size: 'M', started_at: ts(20), completed_at: ts(30) }),
  task({ video_id: 'v5', type: 'voiceover', status: 'in_progress', assignee_id: 'p-joseph', size: 'M', due_date: fixtureToday, started_at: new Date(now.getTime() - 5 * 3600_000).toISOString() }),
  task({ video_id: 'v5', type: 'edit', status: 'todo', assignee_id: 'p-joseph', size: 'L', due_date: d(addDays(now, 2)), blocked_reason: 'Waiting on the voiceover for V-05' }),

  // V-06 — just started
  task({ video_id: 'v6', type: 'research', status: 'in_progress', assignee_id: 'p-padma', size: 'S', due_date: fixtureToday, started_at: new Date(now.getTime() - 5 * 3600_000).toISOString() }),
  task({ video_id: 'v6', type: 'script', status: 'todo', assignee_id: 'p-padma', size: 'M', due_date: d(addDays(now, 1)) }),
  task({ video_id: 'v6', type: 'edit', status: 'backlog', assignee_id: 'p-joseph', size: 'L' }),

  // Overdue example, so the red state is visible
  task({ video_id: 'v7', type: 'research', status: 'todo', assignee_id: 'p-padma', size: 'S', due_date: d(subDays(now, 1)) }),
]

export const fixtureLogs: WorkLog[] = [
  { id: 'l1', task_id: 't-9', author_id: 'p-joseph', minutes: 45, note: 'Recorded a first pass, re-doing the last third — pacing was off.', logged_at: d(now) },
  { id: 'l2', task_id: 't-5', author_id: 'p-joseph', minutes: 90, note: 'Three thumbnail variants done, picking one with the strategist.', logged_at: d(now) },
  { id: 'l3', task_id: 't-11', author_id: 'p-padma', minutes: 30, note: 'Pulled five hooks from the comments on V-02.', logged_at: d(now) },
]
