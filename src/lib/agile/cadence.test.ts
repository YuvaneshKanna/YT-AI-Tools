import { describe, expect, it } from 'vitest'
import {
  daysRemaining,
  generateSprints,
  isSprintActive,
  piPosition,
  sprintDates,
  sprintDay,
  sprintNumberForDate,
  sprintProgress,
  sprintWindow,
} from './cadence'

// Sprint 1 begins Monday 1 June 2026 in all of these.
const ANCHOR = '2026-06-01'

describe('piPosition', () => {
  it('maps the first PI', () => {
    expect(piPosition(1)).toEqual({ piNumber: 1, indexInPi: 1 })
    expect(piPosition(2)).toEqual({ piNumber: 1, indexInPi: 2 })
    expect(piPosition(3)).toEqual({ piNumber: 1, indexInPi: 3 })
  })

  it('rolls over to the next PI on sprint 4, not sprint 3', () => {
    expect(piPosition(4)).toEqual({ piNumber: 2, indexInPi: 1 })
  })

  it('matches the worked example: sprint 5 is PI 2, position 2', () => {
    expect(piPosition(5)).toEqual({ piNumber: 2, indexInPi: 2 })
  })

  it('handles a far-out sprint', () => {
    expect(piPosition(30)).toEqual({ piNumber: 10, indexInPi: 3 })
    expect(piPosition(31)).toEqual({ piNumber: 11, indexInPi: 1 })
  })

  it('rejects nonsense input rather than silently returning PI 0', () => {
    expect(() => piPosition(0)).toThrow(RangeError)
    expect(() => piPosition(-1)).toThrow(RangeError)
    expect(() => piPosition(1.5)).toThrow(RangeError)
  })
})

describe('sprintWindow', () => {
  it('spans 7 inclusive days', () => {
    const w = sprintWindow(ANCHOR, 1)
    expect(w.startsOn).toBe('2026-06-01')
    expect(w.endsOn).toBe('2026-06-07')
  })

  it('starts the next sprint the day after the previous one ends', () => {
    const first = sprintWindow(ANCHOR, 1)
    const second = sprintWindow(ANCHOR, 2)
    expect(first.endsOn).toBe('2026-06-07')
    expect(second.startsOn).toBe('2026-06-08')
  })

  it('carries PI position through', () => {
    expect(sprintWindow(ANCHOR, 5)).toMatchObject({ piNumber: 2, indexInPi: 2 })
  })

  it('crosses a month boundary correctly', () => {
    const w = sprintWindow(ANCHOR, 5)
    expect(w.startsOn).toBe('2026-06-29')
    expect(w.endsOn).toBe('2026-07-05')
  })
})

describe('sprintNumberForDate', () => {
  it('finds the sprint containing a date', () => {
    expect(sprintNumberForDate(ANCHOR, '2026-06-01')).toBe(1)
    expect(sprintNumberForDate(ANCHOR, '2026-06-07')).toBe(1)
    expect(sprintNumberForDate(ANCHOR, '2026-06-08')).toBe(2)
  })

  it('returns null before the cadence began', () => {
    expect(sprintNumberForDate(ANCHOR, '2026-05-31')).toBeNull()
  })
})

describe('sprintDay', () => {
  const sprint = { starts_on: '2026-06-01' }

  it('is 1-based on the first day', () => {
    expect(sprintDay(sprint, '2026-06-01')).toBe(1)
  })

  it('reaches 7 on the last day', () => {
    expect(sprintDay(sprint, '2026-06-07')).toBe(7)
  })

  it('clamps rather than overflowing when the sprint has run over', () => {
    expect(sprintDay(sprint, '2026-06-20')).toBe(7)
    expect(sprintDay(sprint, '2026-05-01')).toBe(1)
  })
})

describe('sprintProgress', () => {
  const sprint = { starts_on: '2026-06-01' }

  it('is 0 on day one and 1 at the end of day seven', () => {
    expect(sprintProgress(sprint, '2026-06-01')).toBe(0)
    expect(sprintProgress(sprint, '2026-06-08')).toBe(1)
  })

  it('is fractional mid-sprint', () => {
    expect(sprintProgress(sprint, '2026-06-04')).toBeCloseTo(3 / 7)
  })

  it('never exceeds 1', () => {
    expect(sprintProgress(sprint, '2026-07-01')).toBe(1)
  })
})

describe('isSprintActive', () => {
  const sprint = { starts_on: '2026-06-01', ends_on: '2026-06-07' }

  it('includes both endpoints', () => {
    expect(isSprintActive(sprint, '2026-06-01')).toBe(true)
    expect(isSprintActive(sprint, '2026-06-07')).toBe(true)
  })

  it('excludes the days either side', () => {
    expect(isSprintActive(sprint, '2026-05-31')).toBe(false)
    expect(isSprintActive(sprint, '2026-06-08')).toBe(false)
  })
})

describe('daysRemaining', () => {
  const sprint = { ends_on: '2026-06-07' }

  it('counts today as remaining', () => {
    expect(daysRemaining(sprint, '2026-06-07')).toBe(1)
    expect(daysRemaining(sprint, '2026-06-05')).toBe(3)
  })

  it('floors at zero once the sprint has passed', () => {
    expect(daysRemaining(sprint, '2026-06-10')).toBe(0)
  })
})

describe('sprintDates', () => {
  it('lists exactly seven consecutive days', () => {
    const dates = sprintDates({ starts_on: '2026-06-01' })
    expect(dates).toHaveLength(7)
    expect(dates[0]).toBe('2026-06-01')
    expect(dates[6]).toBe('2026-06-07')
  })
})

describe('generateSprints', () => {
  it('produces a contiguous PI of three sprints', () => {
    const sprints = generateSprints(ANCHOR, 4, 3)
    expect(sprints.map((s) => s.sprintNumber)).toEqual([4, 5, 6])
    expect(sprints.every((s) => s.piNumber === 2)).toBe(true)
    expect(sprints.map((s) => s.indexInPi)).toEqual([1, 2, 3])
    expect(sprints[0].startsOn).toBe('2026-06-22')
    expect(sprints[2].endsOn).toBe('2026-07-12')
  })
})
