/**
 * Two vocabularies over one dataset.
 *
 * The strategist reads agile terms; the creators read plain English. Keeping
 * every pairing in this one file is what stops jargon leaking into the creator
 * view six screens from now — if a term isn't here, it shouldn't be rendered.
 *
 * Rule of thumb for the creator column: name the thing the person did or should
 * do next. Never a ratio, never a rank against a teammate.
 */

import type { TaskStatus, TaskType, UserRole } from './types'

export type ViewMode = 'strategist' | 'creator'

/** Pipeline stage names. Creators get verbs, because a stage is work to do. */
export const TASK_TYPE_LABELS: Record<TaskType, { strategist: string; creator: string }> = {
  research: { strategist: 'Research', creator: 'Find the idea' },
  script: { strategist: 'Script', creator: 'Write the script' },
  voiceover: { strategist: 'Voiceover', creator: 'Record the voice' },
  edit: { strategist: 'Edit', creator: 'Edit the video' },
  thumbnail: { strategist: 'Thumbnail', creator: 'Make the thumbnail' },
  seo: { strategist: 'SEO / Metadata', creator: 'Title, tags & description' },
  publish: { strategist: 'Schedule / Publish', creator: 'Schedule it' },
  analytics_review: { strategist: 'Analytics review', creator: 'Check how it did' },
}

/**
 * Column headers for the pipeline tracker, where eight stages must fit across
 * one row. Written out rather than truncated: slicing "Find the idea" to three
 * characters gives "Fin", which tells the reader nothing.
 */
export const TASK_TYPE_SHORT: Record<TaskType, { strategist: string; creator: string }> = {
  research: { strategist: 'Rsch', creator: 'Idea' },
  script: { strategist: 'Script', creator: 'Script' },
  voiceover: { strategist: 'VO', creator: 'Voice' },
  edit: { strategist: 'Edit', creator: 'Edit' },
  thumbnail: { strategist: 'Thumb', creator: 'Thumb' },
  seo: { strategist: 'SEO', creator: 'Title' },
  publish: { strategist: 'Pub', creator: 'Post' },
  analytics_review: { strategist: 'Rvw', creator: 'Check' },
}

export const TASK_STATUS_LABELS: Record<TaskStatus, { strategist: string; creator: string }> = {
  backlog: { strategist: 'Backlog', creator: 'Later' },
  todo: { strategist: 'To do', creator: 'Up next' },
  in_progress: { strategist: 'In progress', creator: 'Working on it' },
  review: { strategist: 'Review', creator: 'Waiting on check' },
  done: { strategist: 'Done', creator: 'Finished' },
}

/** Metric names. The creator side avoids anything that reads as a score. */
export const METRIC_LABELS = {
  throughput: { strategist: 'Throughput', creator: 'Finished this week' },
  velocity: { strategist: 'Velocity', creator: 'Work completed' },
  cycleTime: { strategist: 'Cycle time (p50)', creator: 'Typical turnaround' },
  wip: { strategist: 'WIP', creator: 'On your plate' },
  capacity: { strategist: 'Capacity', creator: 'Your week' },
  burndown: { strategist: 'Sprint burndown', creator: 'Sprint pace' },
  cumulativeFlow: { strategist: 'Cumulative flow', creator: 'Where work sits' },
  onTime: { strategist: 'On-time %', creator: 'Hit your dates' },
} as const

/** Cadence words. "PI" means nothing to someone who hasn't read SAFe. */
export const CADENCE_LABELS = {
  sprint: { strategist: 'Sprint', creator: 'This week' },
  pi: { strategist: 'PI', creator: '3-week cycle' },
  objective: { strategist: 'Objective', creator: 'What we’re aiming for' },
  storyPoints: { strategist: 'Points', creator: 'Effort' },
} as const

type LabelPair = { strategist: string; creator: string }

/** Pick the right side of a label pair for the active view. */
export function label(pair: LabelPair, mode: ViewMode): string {
  return pair[mode]
}

export function taskTypeLabel(type: TaskType, mode: ViewMode): string {
  return TASK_TYPE_LABELS[type][mode]
}

export function taskTypeShort(type: TaskType, mode: ViewMode): string {
  return TASK_TYPE_SHORT[type][mode]
}

export function taskStatusLabel(status: TaskStatus, mode: ViewMode): string {
  return TASK_STATUS_LABELS[status][mode]
}

/**
 * The view a role gets by default. The strategist can switch to the creator
 * view to preview what the team sees; a creator has no such toggle, since the
 * strategist view exposes combined channel analytics they cannot read anyway.
 */
export function defaultViewMode(role: UserRole): ViewMode {
  return role === 'strategist' ? 'strategist' : 'creator'
}

export function canSwitchViewMode(role: UserRole): boolean {
  return role === 'strategist'
}

/**
 * Sprint position as a single string.
 * Strategist: "PI-02 · Sprint 2 of 3 · Day 3 of 7"
 * Creator:    "Week 2 of 3 · Day 3"
 */
export function cadenceReadout(
  { piNumber, indexInPi, day }: { piNumber: number; indexInPi: number; day: number },
  mode: ViewMode,
): string {
  if (mode === 'creator') {
    return `Week ${indexInPi} of 3 · Day ${day}`
  }
  return `PI-${String(piNumber).padStart(2, '0')} · Sprint ${indexInPi} of 3 · Day ${day} of 7`
}
