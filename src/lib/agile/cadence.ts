/**
 * Sprint / PI date maths.
 *
 * The cadence: a sprint is 7 days, a PI (program increment) is 3 sprints = 21 days.
 * Sprint numbers are global and 1-based, so sprint 1..3 are PI 1, sprint 4..6 are
 * PI 2, and so on.
 *
 * Everything here is pure and works in whole days, so it is unaffected by
 * timezones as long as callers pass plain 'YYYY-MM-DD' date strings.
 */

import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns'

export const SPRINT_LENGTH_DAYS = 7
export const SPRINTS_PER_PI = 3
export const PI_LENGTH_DAYS = SPRINT_LENGTH_DAYS * SPRINTS_PER_PI

export interface SprintWindow {
  sprintNumber: number
  piNumber: number
  indexInPi: number
  startsOn: string
  endsOn: string
}

/** Format a Date as the 'YYYY-MM-DD' string shape used throughout the app. */
export function toDateString(date: Date): string {
  return format(date, 'yyyy-MM-dd')
}

/**
 * Which PI a global sprint number belongs to, and its 1-based position within it.
 * Sprint 5 -> PI 2, position 2 (displayed as "PI-02 · Sprint 2 of 3").
 */
export function piPosition(sprintNumber: number): { piNumber: number; indexInPi: number } {
  if (!Number.isInteger(sprintNumber) || sprintNumber < 1) {
    throw new RangeError(`sprintNumber must be a positive integer, got ${sprintNumber}`)
  }
  return {
    piNumber: Math.floor((sprintNumber - 1) / SPRINTS_PER_PI) + 1,
    indexInPi: ((sprintNumber - 1) % SPRINTS_PER_PI) + 1,
  }
}

/**
 * The date window for a given sprint, counted from the date sprint 1 began.
 * A sprint runs [startsOn, endsOn] inclusive — 7 distinct days.
 */
export function sprintWindow(anchorDate: string, sprintNumber: number): SprintWindow {
  const anchor = parseISO(anchorDate)
  const offset = (sprintNumber - 1) * SPRINT_LENGTH_DAYS
  const start = addDays(anchor, offset)
  const end = addDays(start, SPRINT_LENGTH_DAYS - 1)
  return {
    sprintNumber,
    ...piPosition(sprintNumber),
    startsOn: toDateString(start),
    endsOn: toDateString(end),
  }
}

/**
 * Which sprint number a date falls in, relative to the anchor.
 * Returns null for dates before the anchor.
 */
export function sprintNumberForDate(anchorDate: string, date: string): number | null {
  const elapsed = differenceInCalendarDays(parseISO(date), parseISO(anchorDate))
  if (elapsed < 0) return null
  return Math.floor(elapsed / SPRINT_LENGTH_DAYS) + 1
}

/**
 * 1-based day within a sprint, clamped to 1..7.
 * Drives the "Day 3 of 7" readout on the on-air strip.
 */
export function sprintDay(sprint: { starts_on: string }, today: string): number {
  const elapsed = differenceInCalendarDays(parseISO(today), parseISO(sprint.starts_on))
  return Math.min(Math.max(elapsed + 1, 1), SPRINT_LENGTH_DAYS)
}

/**
 * How far through the sprint we are, 0..1. Used for the day-elapsed meter.
 * Day 1 reads as 0 (nothing elapsed yet), end of day 7 reads as 1.
 */
export function sprintProgress(sprint: { starts_on: string }, today: string): number {
  const elapsed = differenceInCalendarDays(parseISO(today), parseISO(sprint.starts_on))
  const clamped = Math.min(Math.max(elapsed, 0), SPRINT_LENGTH_DAYS)
  return clamped / SPRINT_LENGTH_DAYS
}

/** Whether `today` falls inside the sprint window, inclusive of both ends. */
export function isSprintActive(
  sprint: { starts_on: string; ends_on: string },
  today: string,
): boolean {
  const t = parseISO(today)
  return t >= parseISO(sprint.starts_on) && t <= parseISO(sprint.ends_on)
}

/** Whole days remaining in the sprint, including today. Never negative. */
export function daysRemaining(sprint: { ends_on: string }, today: string): number {
  return Math.max(differenceInCalendarDays(parseISO(sprint.ends_on), parseISO(today)) + 1, 0)
}

/** Every date in the sprint as 'YYYY-MM-DD', used as the burndown x-axis. */
export function sprintDates(sprint: { starts_on: string }): string[] {
  const start = parseISO(sprint.starts_on)
  return Array.from({ length: SPRINT_LENGTH_DAYS }, (_, i) => toDateString(addDays(start, i)))
}

/**
 * Generate a run of consecutive sprints from an anchor — used when seeding a new
 * PI or rolling the cadence forward.
 */
export function generateSprints(
  anchorDate: string,
  fromSprintNumber: number,
  count: number,
): SprintWindow[] {
  return Array.from({ length: count }, (_, i) =>
    sprintWindow(anchorDate, fromSprintNumber + i),
  )
}
