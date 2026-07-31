import Link from 'next/link'
import type { ViewMode } from '@/lib/vocab'

/**
 * Strategist-only. Lets you see exactly what your team sees before you ask
 * them anything — the fastest way to catch agile jargon leaking into the
 * creator view.
 */
export function ViewModeToggle({ mode }: { mode: ViewMode }) {
  return (
    <div
      className="flex rounded-card border border-deck-600 p-0.5 text-xs"
      role="group"
      aria-label="View mode"
    >
      <Link
        href="/"
        aria-current={mode === 'strategist' ? 'true' : undefined}
        className={`rounded-[0.4rem] px-2.5 py-1 transition-colors ${
          mode === 'strategist'
            ? 'bg-signal-500 font-semibold text-deck-900'
            : 'text-ink-2 hover:text-ink-1'
        }`}
      >
        Strategist
      </Link>
      <Link
        href="/?view=creator"
        aria-current={mode === 'creator' ? 'true' : undefined}
        className={`rounded-[0.4rem] px-2.5 py-1 transition-colors ${
          mode === 'creator'
            ? 'bg-signal-500 font-semibold text-deck-900'
            : 'text-ink-2 hover:text-ink-1'
        }`}
      >
        Creator
      </Link>
    </div>
  )
}
