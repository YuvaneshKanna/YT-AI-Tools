import { TASK_TYPES } from '@/lib/types'
import { taskTypeLabel, taskTypeShort, type ViewMode } from '@/lib/vocab'
import type { Profile, Task, Video } from '@/lib/types'

/**
 * Pipeline tracker — rows are videos, with a horizontal stepper showing how far
 * each has travelled. This is the most consolidated answer to "where is
 * everything right now", which the Kanban can't give you at a glance once work
 * is spread across eight stages.
 */
export function PipelineTracker({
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
  const profileById = new Map(profiles.map((p) => [p.id, p]))

  // Only videos with work in this sprint.
  const rows = videos
    .map((video) => ({ video, tasks: tasks.filter((t) => t.video_id === video.id) }))
    .filter((r) => r.tasks.length > 0)

  if (rows.length === 0) {
    return <p className="text-sm text-ink-3">No videos have work scheduled this sprint.</p>
  }

  return (
    <div className="board-scroll -mx-4 px-4 sm:-mx-6 sm:px-6">
      <table className="w-full min-w-3xl border-collapse text-sm">
        <thead>
          <tr className="border-b border-deck-700 text-left">
            <th scope="col" className="py-2 pr-3 font-medium text-ink-3">Video</th>
            {TASK_TYPES.map((type) => (
              <th
                key={type}
                scope="col"
                className="px-1 py-2 text-center text-xs font-medium text-ink-3"
              >
                {/* Short forms, not truncations — see TASK_TYPE_SHORT. */}
                <span title={taskTypeLabel(type, mode)}>{taskTypeShort(type, mode)}</span>
              </th>
            ))}
            <th scope="col" className="py-2 pl-3 font-medium text-ink-3">Owner</th>
            <th scope="col" className="py-2 pl-3 font-medium text-ink-3">Due</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ video, tasks: videoTasks }) => {
            // The next unfinished task is what the row is actually waiting on.
            const current = videoTasks.find((t) => t.status !== 'done')
            const owner = current?.assignee_id ? profileById.get(current.assignee_id) : undefined
            const overdue =
              current?.due_date != null && current.due_date < today && current.status !== 'done'

            return (
              <tr key={video.id} className="border-b border-deck-800 last:border-0">
                <td className="py-2.5 pr-3">
                  <span className="readout text-xs text-ink-3">{video.code}</span>
                  <span className="ml-2 text-ink-1">{video.title}</span>
                </td>

                {TASK_TYPES.map((type) => {
                  const task = videoTasks.find((t) => t.type === type)
                  const state = !task
                    ? 'none'
                    : task.blocked_reason
                      ? 'blocked'
                      : task.status === 'done'
                        ? 'done'
                        : task.status === 'in_progress' || task.status === 'review'
                          ? 'active'
                          : 'queued'

                  const dotClass = {
                    none: 'bg-deck-700',
                    queued: 'bg-deck-500',
                    active: 'bg-signal-400',
                    blocked: 'bg-live-500',
                    done: 'bg-flow-500',
                  }[state]

                  return (
                    <td key={type} className="px-1 py-2.5 text-center">
                      <span
                        className={`inline-block h-2.5 w-2.5 rounded-full ${dotClass}`}
                        title={`${taskTypeLabel(type, mode)}: ${state}`}
                      />
                      <span className="sr-only">
                        {taskTypeLabel(type, mode)}: {state}
                      </span>
                    </td>
                  )
                })}

                <td className="py-2.5 pl-3 text-ink-2">
                  {owner ? (owner.display_name || owner.email).split(' ')[0] : '—'}
                </td>
                <td
                  className={`readout py-2.5 pl-3 text-xs ${overdue ? 'text-live-500' : 'text-ink-3'}`}
                >
                  {current?.due_date ? current.due_date.slice(5) : '—'}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
