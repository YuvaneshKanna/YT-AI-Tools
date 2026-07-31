/**
 * Shared domain types. These mirror the Postgres enums in supabase/schema.sql —
 * if you change one, change the other.
 */

export type UserRole = 'strategist' | 'creator'

export type TaskType =
  | 'research'
  | 'script'
  | 'voiceover'
  | 'edit'
  | 'thumbnail'
  | 'seo'
  | 'publish'
  | 'analytics_review'

export type TaskStatus = 'backlog' | 'todo' | 'in_progress' | 'review' | 'done'

export type EffortSize = 'S' | 'M' | 'L' | 'XL'

export type VideoStatus = 'idea' | 'in_production' | 'scheduled' | 'published' | 'archived'

export type MetricSource = 'youtube_api' | 'studio_sheet' | 'manual'

/**
 * The taxonomy, in pipeline order. This array is the single source of truth for
 * column ordering on the board and for "which stage comes next" logic.
 */
export const TASK_TYPES: readonly TaskType[] = [
  'research',
  'script',
  'voiceover',
  'edit',
  'thumbnail',
  'seo',
  'publish',
  'analytics_review',
] as const

export const TASK_STATUSES: readonly TaskStatus[] = [
  'backlog',
  'todo',
  'in_progress',
  'review',
  'done',
] as const

export const EFFORT_SIZES: readonly EffortSize[] = ['S', 'M', 'L', 'XL'] as const

export interface Profile {
  id: string
  /** Null for a placeholder member who has not signed in yet. */
  auth_user_id: string | null
  email: string
  display_name: string
  role: UserRole
  weekly_capacity_points: number
  avatar_color: string
}

export interface Sprint {
  id: string
  objective_id: string | null
  sprint_number: number
  index_in_pi: number
  starts_on: string // ISO date, 'YYYY-MM-DD'
  ends_on: string
}

export interface Objective {
  id: string
  title: string
  description: string | null
  pi_number: number
  starts_on: string
  ends_on: string
  targets: Record<string, number>
  is_active: boolean
}

export interface Channel {
  id: string
  name: string
  youtube_channel_id: string
  handle: string | null
  ingest_source: 'n8n' | 'oauth' | 'manual'
  is_active: boolean
}

export interface Video {
  id: string
  channel_id: string
  objective_id: string | null
  code: string
  title: string
  youtube_video_id: string | null
  status: VideoStatus
  published_at: string | null
}

export interface Task {
  id: string
  video_id: string
  sprint_id: string | null
  type: TaskType
  status: TaskStatus
  assignee_id: string | null
  size: EffortSize | null
  points: number
  suggested_due: string | null
  due_date: string | null
  blocked_reason: string | null
  started_at: string | null
  completed_at: string | null
  created_at: string
}

export interface TaskEvent {
  id: string
  task_id: string
  actor_id: string | null
  from_status: TaskStatus | null
  to_status: TaskStatus
  occurred_at: string
}

export interface WorkLog {
  id: string
  task_id: string
  author_id: string
  minutes: number | null
  note: string | null
  logged_at: string
}
