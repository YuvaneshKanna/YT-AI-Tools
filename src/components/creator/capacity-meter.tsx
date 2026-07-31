import type { CapacityReading } from '@/lib/agile/effort'

/**
 * "You're at 6 of 8 this week."
 *
 * Same idea as a WIP limit, framed as a friendly heads-up so members don't
 * over-promise when they set their own due dates. Amber at 80% arrives before
 * they're actually over, which is the only point at which the warning is
 * still useful.
 */
export function CapacityMeter({ reading }: { reading: CapacityReading }) {
  const pct = Math.min(reading.ratio, 1) * 100

  const barColor = {
    ok: 'var(--color-flow-500)',
    near: 'var(--color-warn-500)',
    over: 'var(--color-live-500)',
  }[reading.state]

  const message = {
    ok: 'Room for more if you want it.',
    near: 'Close to full — think twice before taking on more.',
    over: "More than a normal week. Worth moving something to next week.",
  }[reading.state]

  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm text-ink-2">Your week</span>
        <span className="readout text-sm text-ink-1">
          {reading.committed}
          <span className="text-ink-3"> of {reading.capacity}</span>
        </span>
      </div>

      <div
        role="meter"
        aria-valuenow={reading.committed}
        aria-valuemin={0}
        aria-valuemax={reading.capacity}
        aria-label="Work committed this week"
        className="mt-2 h-2 overflow-hidden rounded-full bg-deck-600"
      >
        <div
          className="h-full rounded-full transition-[width] duration-500"
          style={{ width: `${pct}%`, background: barColor }}
        />
      </div>

      <p className="mt-2 text-xs text-ink-3">{message}</p>
    </div>
  )
}
