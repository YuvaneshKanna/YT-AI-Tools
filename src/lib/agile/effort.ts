/**
 * Effort sizing.
 *
 * Members pick a T-shirt size and never see a story point. The points exist only
 * so the strategist gets velocity and burndown; the mapping lives here and is
 * mirrored by a generated column in supabase/schema.sql.
 *
 * The suggested due date is the mechanism behind "they see the effort, then lock
 * in a date themselves" — we pre-fill, they adjust and commit.
 */

import { addDays, parseISO } from 'date-fns'
import { toDateString } from './cadence'
import type { EffortSize, TaskType } from '../types'

/** Must stay in sync with the `points` generated column in schema.sql. */
export const SIZE_POINTS: Record<EffortSize, number> = {
  S: 1,
  M: 2,
  L: 3,
  XL: 5,
}

/** Must stay in sync with the `effort_days()` function in schema.sql. */
export const SIZE_DAYS: Record<EffortSize, number> = {
  S: 0.5,
  M: 1,
  L: 2,
  XL: 3,
}

/** Plain-language sizing shown to creators — no agile vocabulary. */
export const SIZE_LABELS: Record<EffortSize, string> = {
  S: 'Half a day',
  M: 'A day',
  L: 'Two days',
  XL: 'Three days or more',
}

export const SIZE_HINTS: Record<EffortSize, string> = {
  S: 'A couple of hours',
  M: 'About a day of focus',
  L: 'Around two days',
  XL: 'Three days or more — consider splitting it',
}

export function pointsForSize(size: EffortSize | null | undefined): number {
  return size ? SIZE_POINTS[size] : 0
}

/**
 * Pre-fill a due date from the chosen size, counting today as working day 1.
 * So half-day and one-day work are due today, two-day work tomorrow, and so on.
 * It is only a suggestion — the member adjusts and commits to the real date.
 *
 * `from` is passed in rather than read from the clock so this stays pure.
 */
export function suggestDueDate(size: EffortSize, from: string): string {
  const wholeDays = Math.ceil(SIZE_DAYS[size])
  return toDateString(addDays(parseISO(from), wholeDays - 1))
}

/** Total committed points for a set of tasks — the numerator of the capacity meter. */
export function committedPoints(tasks: { points: number; status: string }[]): number {
  return tasks
    .filter((t) => t.status !== 'done')
    .reduce((sum, t) => sum + (t.points ?? 0), 0)
}

export interface CapacityReading {
  committed: number
  capacity: number
  ratio: number
  /** 'ok' under 80%, 'near' up to 100%, 'over' beyond it. Drives the meter colour. */
  state: 'ok' | 'near' | 'over'
}

/**
 * How loaded a member is this sprint. Rendered to creators as a friendly
 * "you're at 6 of 8 this week" bar rather than as a WIP limit.
 */
export function capacityReading(committed: number, capacity: number): CapacityReading {
  const safeCapacity = Math.max(capacity, 1)
  const ratio = committed / safeCapacity
  const state: CapacityReading['state'] = ratio > 1 ? 'over' : ratio >= 0.8 ? 'near' : 'ok'
  return { committed, capacity: safeCapacity, ratio, state }
}

/**
 * "Your Edit tasks usually take ~1.8 days" — calibrates future estimates against
 * what actually happened. Returns null until there is enough history to be
 * honest about, which is the point: a hint from one sample is noise, not data.
 */
export function typicalDurationDays(
  completed: { type: TaskType; started_at: string | null; completed_at: string | null }[],
  type: TaskType,
  minimumSamples = 3,
): number | null {
  const durations = completed
    .filter((t) => t.type === type && t.started_at && t.completed_at)
    .map(
      (t) =>
        (new Date(t.completed_at!).getTime() - new Date(t.started_at!).getTime()) /
        (1000 * 60 * 60 * 24),
    )
    .filter((d) => d >= 0)

  if (durations.length < minimumSamples) return null

  // Median, not mean: one abandoned task left open over a weekend would drag an
  // average badly, and these hints have to stay trustworthy to get used.
  const sorted = [...durations].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  const median =
    sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid]

  return Math.round(median * 10) / 10
}
