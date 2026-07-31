/**
 * Flow metrics.
 *
 * Deliberately a small set. The consistent finding in the research is that
 * dashboards fail from too many metrics, not too few — so this covers throughput,
 * cycle time, velocity, and where work piles up, and nothing else.
 *
 * Cycle time is reported as percentiles rather than averages: averages hide
 * variation, and p85 is what you actually forecast against.
 */

import { differenceInCalendarDays, parseISO } from 'date-fns'
import { sprintDates } from './cadence'
import type { Sprint, Task, TaskEvent, TaskType } from '../types'
import { TASK_TYPES } from '../types'

const MS_PER_DAY = 1000 * 60 * 60 * 24

/** Tasks finished inside the sprint window. The core "did we ship" number. */
export function throughput(tasks: Task[]): number {
  return tasks.filter((t) => t.status === 'done').length
}

/** Points completed — the strategist's forecasting input. Never shown to creators. */
export function velocity(tasks: Task[]): number {
  return tasks.filter((t) => t.status === 'done').reduce((sum, t) => sum + (t.points ?? 0), 0)
}

/** Points committed to the sprint, done or not. */
export function committedVelocity(tasks: Task[]): number {
  return tasks.reduce((sum, t) => sum + (t.points ?? 0), 0)
}

/** Elapsed days from first in_progress to done, for tasks that reached done. */
export function cycleTimeDays(task: Task): number | null {
  if (!task.started_at || !task.completed_at) return null
  const days =
    (new Date(task.completed_at).getTime() - new Date(task.started_at).getTime()) / MS_PER_DAY
  return days >= 0 ? days : null
}

/**
 * Nearest-rank percentile. p should be 0..1.
 * Returns null for an empty set rather than a misleading zero.
 */
export function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const rank = Math.ceil(p * sorted.length)
  const index = Math.min(Math.max(rank - 1, 0), sorted.length - 1)
  return Math.round(sorted[index] * 10) / 10
}

export interface CycleTimeSummary {
  p50: number | null
  p75: number | null
  p85: number | null
  sampleSize: number
}

export function cycleTimeSummary(tasks: Task[]): CycleTimeSummary {
  const values = tasks
    .map(cycleTimeDays)
    .filter((d): d is number => d !== null)
  return {
    p50: percentile(values, 0.5),
    p75: percentile(values, 0.75),
    p85: percentile(values, 0.85),
    sampleSize: values.length,
  }
}

export interface StageStat {
  type: TaskType
  completed: number
  inFlight: number
  medianDays: number | null
}

/**
 * Per-stage flow. This is what the mandatory taxonomy buys: instead of
 * "we're behind", you get "editing is the bottleneck at 2.1 days median".
 */
export function stageStats(tasks: Task[]): StageStat[] {
  return TASK_TYPES.map((type) => {
    const ofType = tasks.filter((t) => t.type === type)
    const durations = ofType
      .map(cycleTimeDays)
      .filter((d): d is number => d !== null)
    return {
      type,
      completed: ofType.filter((t) => t.status === 'done').length,
      inFlight: ofType.filter((t) => t.status === 'in_progress' || t.status === 'review').length,
      medianDays: percentile(durations, 0.5),
    }
  })
}

/**
 * The slowest stage with enough evidence behind it. Returns null when no stage
 * has cleared `minimumSamples`, because naming a bottleneck off one data point
 * would send the team chasing noise.
 */
export function bottleneckStage(tasks: Task[], minimumSamples = 2): StageStat | null {
  const candidates = stageStats(tasks).filter(
    (s) => s.medianDays !== null && s.completed >= minimumSamples,
  )
  if (candidates.length === 0) return null
  return candidates.reduce((worst, s) => (s.medianDays! > worst.medianDays! ? s : worst))
}

export interface BurndownPoint {
  date: string
  ideal: number
  actual: number | null
}

/**
 * Remaining points per day across the sprint.
 *
 * `actual` is null for dates after today so the chart line stops at the present
 * rather than plunging to zero and implying work that has not happened.
 */
export function burndownSeries(
  sprint: Sprint,
  tasks: Task[],
  events: TaskEvent[],
  today: string,
): BurndownPoint[] {
  const dates = sprintDates(sprint)
  const total = committedVelocity(tasks)
  const pointsByTask = new Map(tasks.map((t) => [t.id, t.points ?? 0]))

  // The date each task most recently entered `done`, so a reopened-then-finished
  // task burns down on the day it actually landed.
  const doneOn = new Map<string, string>()
  for (const e of [...events].sort(
    (a, b) => parseISO(a.occurred_at).getTime() - parseISO(b.occurred_at).getTime(),
  )) {
    if (!pointsByTask.has(e.task_id)) continue
    if (e.to_status === 'done') {
      doneOn.set(e.task_id, e.occurred_at.slice(0, 10))
    } else if (e.from_status === 'done') {
      doneOn.delete(e.task_id)
    }
  }

  const step = dates.length > 1 ? total / (dates.length - 1) : total

  return dates.map((date, i) => {
    const burned = [...doneOn.entries()]
      .filter(([, d]) => d <= date)
      .reduce((sum, [taskId]) => sum + (pointsByTask.get(taskId) ?? 0), 0)

    return {
      date,
      ideal: Math.max(Math.round((total - step * i) * 10) / 10, 0),
      actual: date <= today ? Math.max(total - burned, 0) : null,
    }
  })
}

export interface FlowPoint {
  date: string
  backlog: number
  todo: number
  in_progress: number
  review: number
  done: number
}

/**
 * Cumulative flow — how many tasks sat in each status on each day of the sprint.
 * A widening band is a bottleneck forming.
 */
export function cumulativeFlow(
  sprint: Sprint,
  tasks: Task[],
  events: TaskEvent[],
  today: string,
): FlowPoint[] {
  const taskIds = new Set(tasks.map((t) => t.id))
  const ordered = [...events]
    .filter((e) => taskIds.has(e.task_id))
    .sort((a, b) => parseISO(a.occurred_at).getTime() - parseISO(b.occurred_at).getTime())

  return sprintDates(sprint)
    .filter((date) => date <= today)
    .map((date) => {
      // Replay transitions up to end-of-day to get each task's status that day.
      const statusAt = new Map<string, string>()
      for (const e of ordered) {
        if (e.occurred_at.slice(0, 10) <= date) statusAt.set(e.task_id, e.to_status)
      }
      const count = (s: string) => [...statusAt.values()].filter((v) => v === s).length
      return {
        date,
        backlog: count('backlog'),
        todo: count('todo'),
        in_progress: count('in_progress'),
        review: count('review'),
        done: count('done'),
      }
    })
}

/** Tasks past their committed date and not finished. */
export function overdueTasks(tasks: Task[], today: string): Task[] {
  return tasks.filter(
    (t) => t.status !== 'done' && t.due_date !== null && t.due_date < today,
  )
}

/** Share of completed tasks that landed on or before their committed date. */
export function onTimePercentage(tasks: Task[]): number | null {
  const withCommitment = tasks.filter((t) => t.status === 'done' && t.due_date && t.completed_at)
  if (withCommitment.length === 0) return null
  const onTime = withCommitment.filter(
    (t) => differenceInCalendarDays(parseISO(t.completed_at!), parseISO(t.due_date!)) <= 0,
  ).length
  return Math.round((onTime / withCommitment.length) * 100)
}
