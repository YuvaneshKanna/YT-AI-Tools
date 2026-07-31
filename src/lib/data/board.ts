import 'server-only'

import { cache } from 'react'
import { createClient } from '../supabase/server'
import { toDateString } from '../agile/cadence'
import type { Profile, Sprint, Task, TaskEvent, Video, WorkLog } from '../types'

/**
 * Board reads. Every query here runs as the signed-in user, so RLS decides
 * what comes back — a creator calling these gets their permitted slice
 * automatically rather than needing a parallel set of "creator queries".
 */

export interface BoardData {
  sprint: Sprint | null
  tasks: Task[]
  videos: Video[]
  profiles: Profile[]
  events: TaskEvent[]
  today: string
}

export const getActiveSprint = cache(async (): Promise<Sprint | null> => {
  const supabase = await createClient()
  const today = toDateString(new Date())

  const { data } = await supabase
    .from('sprints')
    .select('id, objective_id, sprint_number, index_in_pi, starts_on, ends_on')
    .lte('starts_on', today)
    .gte('ends_on', today)
    .order('sprint_number', { ascending: false })
    .limit(1)
    .maybeSingle<Sprint>()

  return data ?? null
})

export const getBoardData = cache(async (): Promise<BoardData> => {
  const supabase = await createClient()
  const today = toDateString(new Date())
  const sprint = await getActiveSprint()

  // Profiles and videos are needed to render cards regardless of sprint state.
  const [{ data: profiles }, { data: videos }] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, auth_user_id, email, display_name, role, weekly_capacity_points, avatar_color')
      .order('created_at'),
    supabase
      .from('videos')
      .select('id, channel_id, objective_id, code, title, youtube_video_id, status, published_at')
      .order('code'),
  ])

  if (!sprint) {
    return {
      sprint: null,
      tasks: [],
      videos: (videos ?? []) as Video[],
      profiles: (profiles ?? []) as Profile[],
      events: [],
      today,
    }
  }

  const { data: tasks } = await supabase
    .from('tasks')
    .select(
      'id, video_id, sprint_id, type, status, assignee_id, size, points, suggested_due, due_date, blocked_reason, started_at, completed_at, created_at',
    )
    .eq('sprint_id', sprint.id)
    .order('created_at')

  const taskIds = (tasks ?? []).map((t) => t.id)
  const { data: events } = taskIds.length
    ? await supabase
        .from('task_events')
        .select('id, task_id, actor_id, from_status, to_status, occurred_at')
        .in('task_id', taskIds)
        .order('occurred_at')
    : { data: [] }

  return {
    sprint,
    tasks: (tasks ?? []) as Task[],
    videos: (videos ?? []) as Video[],
    profiles: (profiles ?? []) as Profile[],
    events: (events ?? []) as TaskEvent[],
    today,
  }
})

/**
 * Completed tasks across all sprints, for the "your Edit tasks usually take
 * ~1.8 days" hints. Capped because the hint only needs a recent sample.
 */
export const getCompletedHistory = cache(async (): Promise<Task[]> => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('tasks')
    .select(
      'id, video_id, sprint_id, type, status, assignee_id, size, points, suggested_due, due_date, blocked_reason, started_at, completed_at, created_at',
    )
    .eq('status', 'done')
    .not('started_at', 'is', null)
    .not('completed_at', 'is', null)
    .order('completed_at', { ascending: false })
    .limit(200)

  return (data ?? []) as Task[]
})

export const getRecentLogs = cache(async (limit = 8): Promise<(WorkLog & { task_id: string })[]> => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('work_logs')
    .select('id, task_id, author_id, minutes, note, logged_at')
    .order('logged_at', { ascending: false })
    .limit(limit)

  return (data ?? []) as WorkLog[]
})
