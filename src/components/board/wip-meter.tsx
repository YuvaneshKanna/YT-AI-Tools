/**
 * WIP meter — segmented VU-style bar in each column header.
 *
 * Load is a status signal, not decoration: mint while there's headroom, amber
 * at the limit, red past it. Overloaded columns almost always slow down before
 * anyone consciously notices, which is the whole point of showing it.
 */
export function WipMeter({
  count,
  limit,
  label,
}: {
  count: number
  limit: number
  label: string
}) {
  const segments = Math.max(limit, 1)
  const over = count > limit
  const atLimit = count === limit && limit > 0

  const fill = over
    ? 'var(--color-live-500)'
    : atLimit
      ? 'var(--color-warn-500)'
      : 'var(--color-flow-500)'

  return (
    <div className="flex items-center gap-2" title={`${count} of ${limit} — ${label}`}>
      <div
        className="flex gap-0.5"
        role="meter"
        aria-valuenow={count}
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-label={`${label}: ${count} of ${limit}`}
      >
        {Array.from({ length: segments }, (_, i) => (
          <span
            key={i}
            aria-hidden
            className="h-2.5 w-1 rounded-[1px]"
            style={{ background: i < count ? fill : 'var(--color-deck-600)' }}
          />
        ))}
      </div>
      <span className={`readout text-xs ${over ? 'text-live-500' : 'text-ink-3'}`}>
        {count}
        <span className="text-ink-3">/{limit}</span>
      </span>
    </div>
  )
}
