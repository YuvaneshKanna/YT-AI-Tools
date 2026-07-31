import { requireProfile } from '@/lib/auth/dal'
import { createClient } from '@/lib/supabase/server'
import { piPosition, sprintDay, sprintProgress, toDateString } from '@/lib/agile/cadence'
import { cadenceReadout, defaultViewMode } from '@/lib/vocab'
import { OnAirStrip } from '@/components/on-air-strip'
import { SignOutButton } from '@/components/sign-out-button'
import type { Sprint } from '@/lib/types'

export default async function HomePage() {
  const profile = await requireProfile()
  const mode = defaultViewMode(profile.role)
  const today = toDateString(new Date())

  // The current sprint, if the cadence has been seeded yet.
  const supabase = await createClient()
  const { data: sprint } = await supabase
    .from('sprints')
    .select('id, objective_id, sprint_number, index_in_pi, starts_on, ends_on')
    .lte('starts_on', today)
    .gte('ends_on', today)
    .maybeSingle<Sprint>()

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
            <span className="hidden text-sm text-ink-2 sm:inline">
              {profile.display_name || profile.email}
              <span className="text-ink-3">
                {' · '}
                {profile.role === 'strategist' ? 'Strategist' : 'Creator'}
              </span>
            </span>
            <SignOutButton />
          </div>
        </div>
      </header>

      {sprint && (
        <OnAirStrip
          readout={cadenceReadout(
            {
              ...piPosition(sprint.sprint_number),
              day: sprintDay(sprint, today),
            },
            mode,
          )}
          progress={sprintProgress(sprint, today)}
        />
      )}

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <h1 className="font-display text-xl font-semibold tracking-tight">
          {mode === 'strategist' ? 'Ops overview' : `Hey ${profile.display_name || 'there'}`}
        </h1>

        {!sprint && (
          <p className="mt-2 max-w-prose text-sm text-ink-2">
            No sprint is running yet. Load{' '}
            <code className="readout text-signal-400">supabase/seed.sql</code> to get a live
            sprint with sample videos and tasks, or create one from the strategist view once
            it&apos;s built.
          </p>
        )}

        <div className="mt-6 rounded-card border border-deck-700 bg-deck-850 p-5">
          <p className="text-sm font-medium text-ink-1">Phase 0 complete</p>
          <p className="mt-1.5 max-w-prose text-sm text-ink-2">
            Sign-in, the role split, the database schema and the design system are in place.
            You&apos;re seeing the{' '}
            <span className="text-ink-1">{mode === 'strategist' ? 'strategist' : 'creator'}</span>{' '}
            view because your profile role is{' '}
            <code className="readout text-signal-400">{profile.role}</code>. The board, task
            taxonomy and both view modes land in Phase 1.
          </p>
        </div>
      </main>
    </div>
  )
}
