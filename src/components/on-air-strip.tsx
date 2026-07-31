/**
 * The on-air sprint strip — the signature element of the console metaphor.
 *
 * Treats the running sprint like a live recording: a pulsing tally light, the
 * cadence readout, and a meter showing how much of the sprint has burned. The
 * wording differs by view mode; the geometry does not.
 */
export function OnAirStrip({
  readout,
  progress,
}: {
  readout: string
  /** 0..1 through the sprint. */
  progress: number
}) {
  const pct = Math.round(Math.min(Math.max(progress, 0), 1) * 100)

  return (
    <div className="border-b border-deck-700 bg-deck-800">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-2">
          <span aria-hidden className="h-2 w-2 rounded-full bg-live-500 tally-live" />
          <span className="readout text-xs uppercase tracking-wider text-live-500">On air</span>
        </div>

        <span className="readout text-sm text-ink-1">{readout}</span>

        <div className="ml-auto flex min-w-[8rem] flex-1 items-center gap-2.5 sm:max-w-xs">
          <div
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Sprint elapsed"
            className="h-1 flex-1 overflow-hidden rounded-full bg-deck-600"
          >
            <div
              className="h-full rounded-full bg-signal-500 transition-[width] duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="readout text-xs text-ink-3">{pct}%</span>
        </div>
      </div>
    </div>
  )
}
