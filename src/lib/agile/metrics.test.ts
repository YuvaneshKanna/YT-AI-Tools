import { describe, expect, it } from 'vitest'
import {
  bottleneckStage,
  burndownSeries,
  committedVelocity,
  cumulativeFlow,
  cycleTimeDays,
  cycleTimeSummary,
  onTimePercentage,
  overdueTasks,
  percentile,
  stageStats,
  throughput,
  velocity,
} from './metrics'
import type { Sprint, Task, TaskEvent, TaskStatus, TaskType } from '../types'

const SPRINT: Sprint = {
  id: 'sprint-1',
  objective_id: null,
  sprint_number: 1,
  index_in_pi: 1,
  starts_on: '2026-06-01',
  ends_on: '2026-06-07',
}

let seq = 0
function makeTask(overrides: Partial<Task> = {}): Task {
  seq += 1
  return {
    id: `task-${seq}`,
    video_id: 'video-1',
    sprint_id: 'sprint-1',
    type: 'edit',
    status: 'backlog',
    assignee_id: 'user-1',
    size: 'M',
    points: 2,
    suggested_due: null,
    due_date: null,
    blocked_reason: null,
    started_at: null,
    completed_at: null,
    created_at: '2026-06-01T09:00:00Z',
    ...overrides,
  }
}

function event(taskId: string, to: TaskStatus, at: string, from: TaskStatus | null = null): TaskEvent {
  return {
    id: `${taskId}-${to}-${at}`,
    task_id: taskId,
    actor_id: 'user-1',
    from_status: from,
    to_status: to,
    occurred_at: at,
  }
}

describe('throughput and velocity', () => {
  const tasks = [
    makeTask({ status: 'done', points: 3 }),
    makeTask({ status: 'done', points: 2 }),
    makeTask({ status: 'in_progress', points: 5 }),
  ]

  it('counts only finished tasks', () => {
    expect(throughput(tasks)).toBe(2)
  })

  it('sums points of finished tasks only', () => {
    expect(velocity(tasks)).toBe(5)
  })

  it('counts everything committed, done or not', () => {
    expect(committedVelocity(tasks)).toBe(10)
  })
})

describe('cycleTimeDays', () => {
  it('measures start to done', () => {
    const t = makeTask({
      started_at: '2026-06-01T09:00:00Z',
      completed_at: '2026-06-03T09:00:00Z',
    })
    expect(cycleTimeDays(t)).toBe(2)
  })

  it('is null when the task never started or never finished', () => {
    expect(cycleTimeDays(makeTask({ completed_at: '2026-06-03T09:00:00Z' }))).toBeNull()
    expect(cycleTimeDays(makeTask({ started_at: '2026-06-01T09:00:00Z' }))).toBeNull()
  })
})

describe('percentile', () => {
  it('returns null for an empty set rather than a misleading zero', () => {
    expect(percentile([], 0.5)).toBeNull()
  })

  it('computes nearest-rank percentiles', () => {
    const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
    expect(percentile(values, 0.5)).toBe(5)
    expect(percentile(values, 0.85)).toBe(9)
  })

  it('handles a single value', () => {
    expect(percentile([4.2], 0.5)).toBe(4.2)
  })

  it('does not care about input order', () => {
    expect(percentile([9, 1, 5, 3, 7], 0.5)).toBe(5)
  })
})

describe('cycleTimeSummary', () => {
  it('reports percentiles and sample size', () => {
    const tasks = [1, 2, 3, 8].map((days) =>
      makeTask({
        started_at: '2026-06-01T00:00:00Z',
        completed_at: new Date(Date.parse('2026-06-01T00:00:00Z') + days * 86400000).toISOString(),
      }),
    )
    const s = cycleTimeSummary(tasks)
    expect(s.sampleSize).toBe(4)
    expect(s.p50).toBe(2)
    // p85 must expose the slow tail that an average would bury.
    expect(s.p85).toBe(8)
  })

  it('is all null with no completed work', () => {
    expect(cycleTimeSummary([makeTask()])).toEqual({
      p50: null,
      p75: null,
      p85: null,
      sampleSize: 0,
    })
  })
})

describe('stageStats', () => {
  it('returns a row for every stage in the taxonomy, even empty ones', () => {
    expect(stageStats([])).toHaveLength(8)
    expect(stageStats([]).map((s) => s.type)).toContain('analytics_review')
  })

  it('separates completed from in-flight per stage', () => {
    const tasks = [
      makeTask({ type: 'edit', status: 'done' }),
      makeTask({ type: 'edit', status: 'in_progress' }),
      makeTask({ type: 'script', status: 'review' }),
    ]
    const stats = stageStats(tasks)
    const edit = stats.find((s) => s.type === 'edit')!
    const script = stats.find((s) => s.type === 'script')!
    expect(edit).toMatchObject({ completed: 1, inFlight: 1 })
    expect(script).toMatchObject({ completed: 0, inFlight: 1 })
  })
})

describe('bottleneckStage', () => {
  const done = (type: TaskType, days: number) =>
    makeTask({
      type,
      status: 'done',
      started_at: '2026-06-01T00:00:00Z',
      completed_at: new Date(Date.parse('2026-06-01T00:00:00Z') + days * 86400000).toISOString(),
    })

  it('names the slowest stage that has enough evidence', () => {
    const tasks = [
      done('script', 1),
      done('script', 1),
      done('edit', 4),
      done('edit', 4),
    ]
    expect(bottleneckStage(tasks)?.type).toBe('edit')
  })

  it('stays silent rather than blaming a stage on a single data point', () => {
    expect(bottleneckStage([done('edit', 9)])).toBeNull()
  })

  it('is null when nothing has completed', () => {
    expect(bottleneckStage([makeTask({ status: 'in_progress' })])).toBeNull()
  })
})

describe('burndownSeries', () => {
  it('spans the sprint and starts at the committed total', () => {
    const tasks = [makeTask({ points: 4 }), makeTask({ points: 6 })]
    const series = burndownSeries(SPRINT, tasks, [], '2026-06-01')
    expect(series).toHaveLength(7)
    expect(series[0].ideal).toBe(10)
    expect(series[6].ideal).toBe(0)
  })

  it('stops the actual line at today instead of implying future work', () => {
    const tasks = [makeTask({ points: 4 })]
    const series = burndownSeries(SPRINT, tasks, [], '2026-06-03')
    expect(series.filter((p) => p.actual !== null)).toHaveLength(3)
    expect(series[3].actual).toBeNull()
  })

  it('burns points down on the day a task reached done', () => {
    const a = makeTask({ points: 4 })
    const b = makeTask({ points: 6 })
    const events = [event(a.id, 'done', '2026-06-03T10:00:00Z', 'in_progress')]
    const series = burndownSeries(SPRINT, [a, b], events, '2026-06-05')
    expect(series[1].actual).toBe(10) // 2 Jun, nothing done yet
    expect(series[2].actual).toBe(6) // 3 Jun, task a landed
    expect(series[4].actual).toBe(6)
  })

  it('puts points back when a task is reopened after being done', () => {
    const a = makeTask({ points: 4 })
    const events = [
      event(a.id, 'done', '2026-06-02T10:00:00Z', 'in_progress'),
      event(a.id, 'in_progress', '2026-06-04T10:00:00Z', 'done'),
    ]
    const series = burndownSeries(SPRINT, [a], events, '2026-06-05')
    // Reopened, so by 5 Jun the work is outstanding again.
    expect(series[4].actual).toBe(4)
  })

  it('ignores events belonging to tasks outside this sprint', () => {
    const a = makeTask({ points: 4 })
    const events = [event('some-other-task', 'done', '2026-06-02T10:00:00Z')]
    const series = burndownSeries(SPRINT, [a], events, '2026-06-05')
    expect(series[4].actual).toBe(4)
  })
})

describe('cumulativeFlow', () => {
  it('only covers days up to today', () => {
    const flow = cumulativeFlow(SPRINT, [makeTask()], [], '2026-06-03')
    expect(flow).toHaveLength(3)
  })

  it('tracks a task moving across statuses', () => {
    const a = makeTask()
    const events = [
      event(a.id, 'todo', '2026-06-01T09:00:00Z', 'backlog'),
      event(a.id, 'in_progress', '2026-06-02T09:00:00Z', 'todo'),
      event(a.id, 'done', '2026-06-03T09:00:00Z', 'in_progress'),
    ]
    const flow = cumulativeFlow(SPRINT, [a], events, '2026-06-03')
    expect(flow[0]).toMatchObject({ todo: 1, in_progress: 0, done: 0 })
    expect(flow[1]).toMatchObject({ todo: 0, in_progress: 1, done: 0 })
    expect(flow[2]).toMatchObject({ in_progress: 0, done: 1 })
  })
})

describe('overdueTasks', () => {
  it('finds unfinished work past its committed date', () => {
    const late = makeTask({ due_date: '2026-06-02', status: 'in_progress' })
    const onTime = makeTask({ due_date: '2026-06-09', status: 'in_progress' })
    const finished = makeTask({ due_date: '2026-06-02', status: 'done' })
    expect(overdueTasks([late, onTime, finished], '2026-06-05')).toEqual([late])
  })

  it('ignores tasks with no committed date', () => {
    expect(overdueTasks([makeTask({ status: 'todo' })], '2026-06-05')).toEqual([])
  })
})

describe('onTimePercentage', () => {
  it('counts landing exactly on the due date as on time', () => {
    const t = makeTask({
      status: 'done',
      due_date: '2026-06-03',
      completed_at: '2026-06-03T23:00:00Z',
    })
    expect(onTimePercentage([t])).toBe(100)
  })

  it('scores a mixed set', () => {
    const tasks = [
      makeTask({ status: 'done', due_date: '2026-06-03', completed_at: '2026-06-02T09:00:00Z' }),
      makeTask({ status: 'done', due_date: '2026-06-03', completed_at: '2026-06-05T09:00:00Z' }),
    ]
    expect(onTimePercentage(tasks)).toBe(50)
  })

  it('is null when nothing has both a commitment and a completion', () => {
    expect(onTimePercentage([makeTask({ status: 'done' })])).toBeNull()
  })
})
