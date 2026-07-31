import { METRIC_LABELS, label as pick, type ViewMode } from '@/lib/vocab'

/**
 * The four flow metrics that matter for content ops. Deliberately four — the
 * consistent research finding is that dashboards fail from too many metrics,
 * not too few.
 *
 * Creators see the same numbers under plainer names, and never see velocity in
 * points.
 */
export function MetricStrip({
  mode,
  throughput,
  velocity,
  cycleTimeP50,
  wip,
  wipLimit,
}: {
  mode: ViewMode
  throughput: number
  velocity: number
  cycleTimeP50: number | null
  wip: number
  wipLimit: number
}) {
  const cells: { label: string; value: string; unit?: string; tone?: 'live' | 'warn' | 'flow' }[] = [
    {
      label: pick(METRIC_LABELS.throughput, mode),
      value: String(throughput),
      unit: throughput === 1 ? 'task' : 'tasks',
    },
    // Velocity in points is meaningless to a creator, so they get the count of
    // finished work instead of the weighted total.
    mode === 'strategist'
      ? { label: METRIC_LABELS.velocity.strategist, value: String(velocity), unit: 'pts' }
      : { label: METRIC_LABELS.onTime.creator, value: String(throughput), unit: 'shipped' },
    {
      label: pick(METRIC_LABELS.cycleTime, mode),
      value: cycleTimeP50 === null ? '—' : cycleTimeP50.toFixed(1),
      unit: cycleTimeP50 === null ? 'no data yet' : 'days',
    },
    {
      label: pick(METRIC_LABELS.wip, mode),
      value: String(wip),
      unit: `of ${wipLimit}`,
      tone: wip > wipLimit ? 'live' : wip === wipLimit ? 'warn' : undefined,
    },
  ]

  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {cells.map((cell) => (
        <div
          key={cell.label}
          className="rounded-card border border-deck-700 bg-deck-850 px-3.5 py-3"
        >
          <dt className="text-xs text-ink-3">{cell.label}</dt>
          <dd className="mt-1 flex items-baseline gap-1.5">
            <span
              className={`readout text-2xl font-medium ${
                cell.tone === 'live'
                  ? 'text-live-500'
                  : cell.tone === 'warn'
                    ? 'text-warn-500'
                    : 'text-ink-1'
              }`}
            >
              {cell.value}
            </span>
            {cell.unit && <span className="text-xs text-ink-3">{cell.unit}</span>}
          </dd>
        </div>
      ))}
    </dl>
  )
}
