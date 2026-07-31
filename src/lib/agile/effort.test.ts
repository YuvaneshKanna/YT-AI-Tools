import { describe, expect, it } from 'vitest'
import {
  SIZE_DAYS,
  SIZE_POINTS,
  capacityReading,
  committedPoints,
  pointsForSize,
  suggestDueDate,
  typicalDurationDays,
} from './effort'
import type { TaskType } from '../types'

describe('SIZE_POINTS', () => {
  // If this drifts from the generated `points` column in schema.sql, velocity
  // silently disagrees between the app and the database.
  it('matches the mapping in supabase/schema.sql', () => {
    expect(SIZE_POINTS).toEqual({ S: 1, M: 2, L: 3, XL: 5 })
  })

  it('matches the effort_days() mapping in supabase/schema.sql', () => {
    expect(SIZE_DAYS).toEqual({ S: 0.5, M: 1, L: 2, XL: 3 })
  })
})

describe('pointsForSize', () => {
  it('scores each size', () => {
    expect(pointsForSize('S')).toBe(1)
    expect(pointsForSize('XL')).toBe(5)
  })

  it('treats an unsized task as zero rather than throwing', () => {
    expect(pointsForSize(null)).toBe(0)
    expect(pointsForSize(undefined)).toBe(0)
  })
})

describe('suggestDueDate', () => {
  it('counts today as working day one', () => {
    expect(suggestDueDate('S', '2026-06-01')).toBe('2026-06-01')
    expect(suggestDueDate('M', '2026-06-01')).toBe('2026-06-01')
    expect(suggestDueDate('L', '2026-06-01')).toBe('2026-06-02')
    expect(suggestDueDate('XL', '2026-06-01')).toBe('2026-06-03')
  })

  it('crosses a month boundary', () => {
    expect(suggestDueDate('XL', '2026-06-30')).toBe('2026-07-02')
  })

  it('never suggests a date before today', () => {
    for (const size of ['S', 'M', 'L', 'XL'] as const) {
      expect(suggestDueDate(size, '2026-06-01') >= '2026-06-01').toBe(true)
    }
  })
})

describe('committedPoints', () => {
  it('sums only unfinished work, since done work is no longer a commitment', () => {
    const tasks = [
      { points: 3, status: 'in_progress' },
      { points: 2, status: 'todo' },
      { points: 5, status: 'done' },
    ]
    expect(committedPoints(tasks)).toBe(5)
  })

  it('is zero for an empty list', () => {
    expect(committedPoints([])).toBe(0)
  })
})

describe('capacityReading', () => {
  it('reads ok well under capacity', () => {
    expect(capacityReading(4, 8).state).toBe('ok')
  })

  it('warns at 80% before the member is actually over', () => {
    expect(capacityReading(6.4, 8).state).toBe('near')
    expect(capacityReading(8, 8).state).toBe('near')
  })

  it('flags over-commitment past capacity', () => {
    expect(capacityReading(9, 8).state).toBe('over')
  })

  it('does not divide by zero when capacity is unset', () => {
    const r = capacityReading(3, 0)
    expect(Number.isFinite(r.ratio)).toBe(true)
    expect(r.capacity).toBe(1)
  })
})

describe('typicalDurationDays', () => {
  const task = (type: TaskType, startDay: number, endDay: number) => ({
    type,
    started_at: `2026-06-${String(startDay).padStart(2, '0')}T09:00:00Z`,
    completed_at: `2026-06-${String(endDay).padStart(2, '0')}T09:00:00Z`,
  })

  it('stays silent until there is enough history to be honest about', () => {
    expect(typicalDurationDays([task('edit', 1, 3)], 'edit')).toBeNull()
    expect(typicalDurationDays([task('edit', 1, 3), task('edit', 4, 6)], 'edit')).toBeNull()
  })

  it('reports a median once there are enough samples', () => {
    const tasks = [task('edit', 1, 3), task('edit', 4, 6), task('edit', 7, 8)]
    expect(typicalDurationDays(tasks, 'edit')).toBe(2)
  })

  it('uses the median so one abandoned task does not skew the hint', () => {
    // Three one-day tasks and one that sat open for 29 days.
    const tasks = [task('edit', 1, 2), task('edit', 4, 5), task('edit', 7, 8), task('edit', 1, 30)]
    // The mean would be 8 days and would make the hint useless; the median holds at 1.
    expect(typicalDurationDays(tasks, 'edit')).toBe(1)
  })

  it('ignores other stages', () => {
    const tasks = [task('script', 1, 3), task('script', 4, 6), task('script', 7, 9)]
    expect(typicalDurationDays(tasks, 'edit')).toBeNull()
  })

  it('ignores tasks that never started or never finished', () => {
    const tasks = [
      { type: 'edit' as TaskType, started_at: null, completed_at: '2026-06-03T09:00:00Z' },
      { type: 'edit' as TaskType, started_at: '2026-06-01T09:00:00Z', completed_at: null },
      task('edit', 1, 3),
    ]
    expect(typicalDurationDays(tasks, 'edit')).toBeNull()
  })
})
