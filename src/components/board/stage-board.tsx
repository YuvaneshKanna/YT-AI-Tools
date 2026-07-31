import { TASK_TYPES } from '@/lib/types'
import { taskTypeLabel, type ViewMode } from '@/lib/vocab'
import { TaskCard } from './task-card'
import { WipMeter } from './wip-meter'
import type { Profile, Task, Video } from '@/lib/types'

/**
 * The compact stage-Kanban: one column per pipeline stage, cards tagged with
 * their video. This is the working board — dense enough to read the whole
 * sprint at once, which a swimlane-per-video layout can't manage with only a
 * handful of videos in flight.
 *
 * Columns scroll horizontally inside their own container so the page body
 * never scrolls sideways on a phone.
 */

/** Per-stage WIP limits, sized for a 3-person team. */
const WIP_LIMITS: Record<Task['type'], number> = {
  research: 3,
  script: 2,
  voiceover: 2,
  edit: 2,
  thumbnail: 2,
  seo: 2,
  publish: 2,
  analytics_review: 3,
}

export function StageBoard({
  tasks,
  videos,
  profiles,
  mode,
  today,
}: {
  tasks: Task[]
  videos: Video[]
  profiles: Profile[]
  mode: ViewMode
  today: string
}) {
  const videoById = new Map(videos.map((v) => [v.id, v]))
  const profileById = new Map(profiles.map((p) => [p.id, p]))

  return (
    <div className="board-scroll -mx-4 px-4 pb-2 sm:-mx-6 sm:px-6">
      <div className="flex min-w-max gap-3">
        {TASK_TYPES.map((type) => {
          const inColumn = tasks.filter((t) => t.type === type && t.status !== 'done')
          const done = tasks.filter((t) => t.type === type && t.status === 'done').length
          // WIP counts work actually underway, not everything queued.
          const active = inColumn.filter(
            (t) => t.status === 'in_progress' || t.status === 'review',
          ).length

          return (
            <section key={type} className="flex w-64 shrink-0 flex-col" aria-label={taskTypeLabel(type, mode)}>
              <header className="mb-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold tracking-tight text-ink-1">
                    {taskTypeLabel(type, mode)}
                  </h3>
                  {done > 0 && (
                    <span className="readout text-xs text-flow-500">{done} done</span>
                  )}
                </div>
                <div className="mt-1.5">
                  <WipMeter count={active} limit={WIP_LIMITS[type]} label={taskTypeLabel(type, mode)} />
                </div>
              </header>

              <div className="flex flex-col gap-2">
                {inColumn.length === 0 ? (
                  <p className="rounded-card border border-dashed border-deck-700 px-3 py-6 text-center text-xs text-ink-3">
                    Nothing here
                  </p>
                ) : (
                  inColumn.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      video={videoById.get(task.video_id)}
                      assignee={task.assignee_id ? profileById.get(task.assignee_id) : undefined}
                      mode={mode}
                      today={today}
                    />
                  ))
                )}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
