import { notFound } from 'next/navigation'
import { piPosition, sprintDay, sprintProgress } from '@/lib/agile/cadence'
import { capacityReading, committedPoints } from '@/lib/agile/effort'
import { cycleTimeSummary, throughput, velocity } from '@/lib/agile/metrics'
import { cadenceReadout, type ViewMode } from '@/lib/vocab'
import { OnAirStrip } from '@/components/on-air-strip'
import { MetricStrip } from '@/components/board/metric-strip'
import { StageBoard } from '@/components/board/stage-board'
import { PipelineTracker } from '@/components/board/pipeline-tracker'
import { ProgressRing } from '@/components/creator/progress-ring'
import { CapacityMeter } from '@/components/creator/capacity-meter'
import { TaskCard } from '@/components/board/task-card'
import {
  fixtureLogs,
  fixtureProfiles,
  fixtureSprint,
  fixtureTasks,
  fixtureToday,
  fixtureVideos,
} from '@/lib/fixtures'

/**
 * Design preview with fixture data and no auth, so the board can be reviewed
 * before Supabase is connected. Development only — returns 404 in production
 * so it can never leak onto the deployed site.
 */
export default async function PreviewPage(props: {
  searchParams: Promise<{ view?: string }>
}) {
  if (process.env.NODE_ENV === 'production') notFound()

  const { view } = await props.searchParams
  const mode: ViewMode = view === 'creator' ? 'creator' : 'strategist'

  const tasks = fixtureTasks
  const today = fixtureToday
  const me = fixtureProfiles[1] // preview the creator view as Ravi
  const myTasks = tasks.filter((t) => t.assignee_id === me.id)
  const scoped = mode === 'creator' ? myTasks : tasks

  const wip = scoped.filter((t) => t.status === 'in_progress' || t.status === 'review').length
  const cycle = cycleTimeSummary(scoped)
  const capacity = capacityReading(committedPoints(myTasks), me.weekly_capacity_points)
  const videoById = new Map(fixtureVideos.map((v) => [v.id, v]))
  const profileById = new Map(fixtureProfiles.map((p) => [p.id, p]))

  return (
    <div className="flex min-h-dvh flex-col">
      <div className="bg-warn-500/15 px-4 py-1.5 text-center text-xs text-warn-500">
        Preview · sample data, not connected to a database
      </div>

      <header className="border-b border-deck-700 bg-deck-850/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-live-500 tally-live" />
            <span className="font-display text-base font-semibold tracking-tight">
              Faceless Ops Deck
            </span>
          </div>
          <div className="flex rounded-card border border-deck-600 p-0.5 text-xs">
            <a
              href="/preview"
              className={`rounded-[0.4rem] px-2.5 py-1 ${mode === 'strategist' ? 'bg-signal-500 font-semibold text-deck-900' : 'text-ink-2'}`}
            >
              Strategist
            </a>
            <a
              href="/preview?view=creator"
              className={`rounded-[0.4rem] px-2.5 py-1 ${mode === 'creator' ? 'bg-signal-500 font-semibold text-deck-900' : 'text-ink-2'}`}
            >
              Creator
            </a>
          </div>
        </div>
      </header>

      <OnAirStrip
        readout={cadenceReadout(
          { ...piPosition(fixtureSprint.sprint_number), day: sprintDay(fixtureSprint, today) },
          mode,
        )}
        progress={sprintProgress(fixtureSprint, today)}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {mode === 'creator' ? (
          <div className="space-y-6">
            <div className="grid gap-5 rounded-card border border-deck-700 bg-deck-850 p-5 sm:grid-cols-2">
              <ProgressRing
                done={myTasks.filter((t) => t.status === 'done').length}
                total={myTasks.length}
                caption="Everything assigned to you for this week."
              />
              <div className="self-center">
                <CapacityMeter reading={capacity} />
              </div>
            </div>

            <section>
              <h2 className="font-display text-lg font-semibold tracking-tight">Your tasks</h2>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {myTasks
                  .filter((t) => t.status !== 'done')
                  .map((t) => (
                    <TaskCard
                      key={t.id}
                      task={t}
                      video={videoById.get(t.video_id)}
                      assignee={me}
                      mode={mode}
                      today={today}
                    />
                  ))}
              </div>
            </section>

            <section>
              <h2 className="font-display text-lg font-semibold tracking-tight">
                Where everything stands
              </h2>
              <div className="mt-3 rounded-card border border-deck-700 bg-deck-850 p-4">
                <PipelineTracker
                  tasks={tasks}
                  videos={fixtureVideos}
                  profiles={fixtureProfiles}
                  mode={mode}
                  today={today}
                />
              </div>
            </section>
          </div>
        ) : (
          <div className="space-y-6">
            <MetricStrip
              mode={mode}
              throughput={throughput(tasks)}
              velocity={velocity(tasks)}
              cycleTimeP50={cycle.p50}
              wip={wip}
              wipLimit={5}
            />

            <section>
              <h2 className="font-display text-lg font-semibold tracking-tight">Board</h2>
              <div className="mt-3">
                <StageBoard
                  tasks={tasks}
                  videos={fixtureVideos}
                  profiles={fixtureProfiles}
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
                  videos={fixtureVideos}
                  profiles={fixtureProfiles}
                  mode={mode}
                  today={today}
                />
              </div>
            </section>

            <section>
              <h2 className="font-display text-lg font-semibold tracking-tight">Recent logs</h2>
              <ul className="mt-3 divide-y divide-deck-800 rounded-card border border-deck-700 bg-deck-850">
                {fixtureLogs.map((log) => {
                  const author = profileById.get(log.author_id)
                  return (
                    <li key={log.id} className="flex gap-3 px-4 py-3">
                      <span
                        aria-hidden
                        className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[10px] font-semibold text-deck-900"
                        style={{ background: author?.avatar_color }}
                      >
                        {(author?.display_name ?? '?').charAt(0)}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm text-ink-1">{log.note}</p>
                        <p className="readout mt-0.5 text-xs text-ink-3">
                          {author?.display_name} · {log.minutes} min
                        </p>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          </div>
        )}
      </main>
    </div>
  )
}
