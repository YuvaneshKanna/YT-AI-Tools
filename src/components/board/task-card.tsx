import { SIZE_LABELS } from '@/lib/agile/effort'
import { taskTypeLabel, type ViewMode } from '@/lib/vocab'
import type { Profile, Task, Video } from '@/lib/types'

/** One accent per pipeline stage, so a card's type is readable at a glance. */
const STAGE_COLOR: Record<Task['type'], string> = {
  research: 'var(--color-stage-research)',
  script: 'var(--color-stage-script)',
  voiceover: 'var(--color-stage-voiceover)',
  edit: 'var(--color-stage-edit)',
  thumbnail: 'var(--color-stage-thumbnail)',
  seo: 'var(--color-stage-seo)',
  publish: 'var(--color-stage-publish)',
  analytics_review: 'var(--color-stage-analytics)',
}

export function TaskCard({
  task,
  video,
  assignee,
  mode,
  today,
}: {
  task: Task
  video?: Video
  assignee?: Profile
  mode: ViewMode
  today: string
}) {
  const blocked = task.blocked_reason !== null
  const overdue = !blocked && task.status !== 'done' && task.due_date !== null && task.due_date < today
  const dueToday = task.due_date === today && task.status !== 'done'

  return (
    <article
      className="group rounded-card border border-deck-600 bg-deck-800 p-3 transition-colors hover:border-deck-500"
      // The stage accent is a left rule rather than a full border, so status
      // colour stays the only thing that reads as an alert.
      style={{ borderLeft: `2px solid ${STAGE_COLOR[task.type]}` }}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium" style={{ color: STAGE_COLOR[task.type] }}>
          {taskTypeLabel(task.type, mode)}
        </span>
        {video && <span className="readout text-xs text-ink-3">{video.code}</span>}
      </div>

      {video && <p className="mt-1.5 text-sm leading-snug text-ink-1">{video.title}</p>}

      {blocked && (
        <p className="mt-2 flex items-start gap-1.5 text-xs text-live-500">
          <span aria-hidden className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-live-500" />
          <span>{task.blocked_reason}</span>
        </p>
      )}

      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        {assignee && (
          <span className="flex items-center gap-1.5" title={assignee.display_name || assignee.email}>
            <span
              aria-hidden
              className="grid h-5 w-5 place-items-center rounded-full text-[10px] font-semibold text-deck-900"
              style={{ background: assignee.avatar_color }}
            >
              {(assignee.display_name || assignee.email).charAt(0).toUpperCase()}
            </span>
            <span className="text-xs text-ink-2">
              {(assignee.display_name || assignee.email).split(' ')[0]}
            </span>
          </span>
        )}

        {task.size && (
          <span className="readout text-xs text-ink-3">
            {mode === 'creator' ? SIZE_LABELS[task.size] : task.size}
          </span>
        )}

        {task.due_date && (
          <span
            className={`readout ml-auto text-xs ${
              overdue ? 'text-live-500' : dueToday ? 'text-warn-500' : 'text-ink-3'
            }`}
          >
            {overdue ? 'Overdue' : dueToday ? 'Due today' : `Due ${task.due_date.slice(5)}`}
          </span>
        )}
      </div>
    </article>
  )
}
