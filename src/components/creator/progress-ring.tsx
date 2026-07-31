/**
 * "Shipped 3 of 4 this week" ring — the creator view's headline.
 *
 * Framed as progress against their own week, never as a comparison with the
 * other creator. Metrics misused become micromanagement, and a live
 * who's-faster scoreboard on a 3-person team is exactly that.
 */
export function ProgressRing({
  done,
  total,
  caption,
}: {
  done: number
  total: number
  caption: string
}) {
  const safeTotal = Math.max(total, 1)
  const ratio = Math.min(done / safeTotal, 1)

  const radius = 46
  const circumference = 2 * Math.PI * radius
  const offset = circumference * (1 - ratio)

  return (
    <div className="flex items-center gap-4">
      <div className="relative h-28 w-28 shrink-0">
        <svg viewBox="0 0 110 110" className="h-full w-full -rotate-90" aria-hidden>
          <circle
            cx="55"
            cy="55"
            r={radius}
            fill="none"
            stroke="var(--color-deck-600)"
            strokeWidth="8"
          />
          <circle
            cx="55"
            cy="55"
            r={radius}
            fill="none"
            stroke={ratio >= 1 ? 'var(--color-flow-500)' : 'var(--color-signal-400)'}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
          />
        </svg>
        <div className="absolute inset-0 grid place-items-center">
          <span className="readout text-2xl font-medium text-ink-1">
            {done}
            <span className="text-base text-ink-3">/{total}</span>
          </span>
        </div>
      </div>

      <div>
        <p className="font-display text-base font-semibold tracking-tight text-ink-1">
          {ratio >= 1 ? 'All done this week' : `${total - done} left this week`}
        </p>
        <p className="mt-1 text-sm text-ink-2">{caption}</p>
      </div>
    </div>
  )
}
