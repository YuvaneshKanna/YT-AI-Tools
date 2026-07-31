import { requireProfile } from '@/lib/auth/dal'
import { getBoardData, getRecentLogs } from '@/lib/data/board'
import { piPosition, sprintDay, sprintProgress } from '@/lib/agile/cadence'
import { capacityReading, committedPoints } from '@/lib/agile/effort'
import { cycleTimeSummary, throughput, velocity } from '@/lib/agile/metrics'
import { cadenceReadout, defaultViewMode, type ViewMode } from '@/lib/vocab'
import { OnAirStrip } from '@/components/on-air-strip'
import { SignOutButton } from '@/components/sign-out-button'
import { ViewModeToggle } from '@/components/view-mode-toggle'
import { MetricStrip } from '@/components/board/metric-strip'
import { StageBoard } from '@/components/board/stage-board'
import { PipelineTracker } from '@/components/board/pipeline-tracker'
import { ProgressRing } from '@/components/creator/progress-ring'
import { CapacityMeter } from '@/components/creator/capacity-meter'
import { TaskCard } from '@/components/board/task-card'

/** Total WIP allowed across the whole board for a 3-person team. */
const TEAM_WIP_LIMIT = 5

export default async function HomePage(props: {
  searchParams: Promise<{ view?: string }>
}) {
  const profile = await requireProfile()
  const { view } = await props.searchParams

  // Only the strategist may preview the creator view; a creator cannot flip the
  // other way, and RLS would return nothing if they tried.
  const mode: ViewMode =
    profile.role === 'strategist' && view === 'creator' ? 'creator' : defaultViewMode(profile.role)

  const { sprint, tasks, videos, profiles, today } = await getBoardData()
  const logs = await getRecentLogs(5)

  const myTasks = tasks.filter((t) => t.assignee_id === profile.id)
  const scoped = mode === 'creator' ? myTasks : tasks

  const wip = scoped.filter((t) => t.status === 'in_progress' || t.status === 'review').length
  const cycle = cycleTimeSummary(scoped)
  const capacity = capacityReading(committedPoints(myTasks), profile.weekly_capacity_points)
  const profileById = new Map(profiles.map((p) => [p.id, p]))
  const videoById = new Map(videos.map((v) => [v.id, v]))

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-deck-700 bg-deck-850/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-live-500 tally-live" />
            <span className="font-display text-base font-semibold tracking-tight">
              Faceless Ops Deck
            </span>
          </div>
          <div className="flex items-center gap-3">
            {profile.role === 'strategist' && <ViewModeToggle mode={mode} />}
            <span className="hidden text-sm text-ink-2 sm:inline">
              {profile.display_name || profile.email}
            </span>
            <SignOutButton />
          </div>
        </div>
      </header>

      {sprint && (
        <OnAirStrip
          readout={cadenceReadout(
            { ...piPosition(sprint.sprint_number), day: sprintDay(sprint, today) },
            mode,
          )}
          progress={sprintProgress(sprint, today)}
        />
      )}

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {!sprint ? (
          <div className="rounded-card border border-deck-700 bg-deck-850 p-5">
            <p className="text-sm font-medium text-ink-1">No sprint is running</p>
            <p className="mt-1.5 max-w-prose text-sm text-ink-2">
              Run <code className="readout text-signal-400">supabase/seed.sql</code> in the
              Supabase SQL editor to load a live sprint with sample videos, tasks and work logs.
            </p>
          </div>
        ) : mode === 'creator' ? (
          /* ---------------- Creator view: no agile vocabulary ---------------- */
          <div className="space-y-6">
            <div className="grid gap-5 rounded-card border border-deck-700 bg-deck-850 p-5 sm:grid-cols-2">
              <ProgressRing
                done={myTasks.filter((t) => t.status === 'done').length}
                total={myTasks.length}
                caption={
                  myTasks.length === 0
                    ? 'Nothing assigned to you this week.'
                    : 'Everything assigned to you for this week.'
                }
              />
              <div className="self-center">
                <CapacityMeter reading={capacity} />
              </div>
            </div>

            <section>
              <h2 className="font-display text-lg font-semibold tracking-tight">Your tasks</h2>
              {myTasks.filter((t) => t.status !== 'done').length === 0 ? (
                <p className="mt-2 text-sm text-ink-3">
                  Nothing outstanding — nice work.
                </p>
              ) : (
                <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {myTasks
                    .filter((t) => t.status !== 'done')
                    .map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        video={videoById.get(task.video_id)}
                        assignee={profile}
                        mode={mode}
                        today={today}
                      />
                    ))}
                </div>
              )}
            </section>

            <section>
              <h2 className="font-display text-lg font-semibold tracking-tight">
                Where everything stands
              </h2>
              <div className="mt-3 rounded-card border border-deck-700 bg-deck-850 p-4">
                <PipelineTracker
                  tasks={tasks}
                  videos={videos}
                  profiles={profiles}
                  mode={mode}
                  today={today}
                />
              </div>
            </section>
          </div>
        ) : (
          /* ---------------- Strategist view ---------------- */
          <div className="space-y-6">
            <MetricStrip
              mode={mode}
              throughput={throughput(tasks)}
              velocity={velocity(tasks)}
              cycleTimeP50={cycle.p50}
              wip={wip}
              wipLimit={TEAM_WIP_LIMIT}
            />

            <section>
              <h2 className="font-display text-lg font-semibold tracking-tight">Board</h2>
              <div className="mt-3">
                <StageBoard
                  tasks={tasks}
                  videos={videos}
                  profiles={profiles}
                  mode={mode}
                  today={today}
                />
              </div>
            </section>

            <section>
              <h2 className="font-display text-lg font-semibold tracking-tight">
                Pipeline tracker
              </h2>
              <div className="mt-3 rounded-card border border-deck-700 bg-deck-850 p-4">
                <PipelineTracker
                  tasks={tasks}
                  videos={videos}
                  profiles={profiles}
                  mode={mode}
                  today={today}
                />
              </div>
            </section>

            {logs.length > 0 && (
              <section>
                <h2 className="font-display text-lg font-semibold tracking-tight">Recent logs</h2>
                <ul className="mt-3 divide-y divide-deck-800 rounded-card border border-deck-700 bg-deck-850">
                  {logs.map((log) => {
                    const author = profileById.get(log.author_id)
                    return (
                      <li key={log.id} className="flex gap-3 px-4 py-3">
                        <span
                          aria-hidden
                          className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[10px] font-semibold text-deck-900"
                          style={{ background: author?.avatar_color ?? 'var(--color-deck-500)' }}
                        >
                          {(author?.display_name || author?.email || '?').charAt(0).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm text-ink-1">{log.note}</p>
                          <p className="readout mt-0.5 text-xs text-ink-3">
                            {author?.display_name || 'Unknown'}
                            {log.minutes ? ` · ${log.minutes} min` : ''}
                          </p>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  )
}
