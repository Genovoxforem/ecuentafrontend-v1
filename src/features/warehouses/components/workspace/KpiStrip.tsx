export interface Kpi {
  label: string
  value: string | number
  note?: string
  /** amber figure: something needs attention */
  warn?: boolean
}

// The strip of figures above a Warehouse Workspace tab, as the live page draws it.
export function KpiStrip({ tiles }: { tiles: Kpi[] }) {
  return (
    <div className="flex w-fit max-w-full shrink-0 flex-wrap divide-x divide-border rounded-xl border border-border bg-surface-alt">
      {tiles.map((t) => (
        <div key={t.label} role="group" aria-label={t.label} className="min-w-28 px-4 py-2.5">
          <span className="block text-xs font-semibold uppercase tracking-wide text-text-muted">{t.label}</span>
          <span className={`block text-lg font-bold ${t.warn ? 'text-warning-fg' : 'text-text'}`}>{t.value}</span>
          {t.note && <span className="block text-xs text-text-muted">{t.note}</span>}
        </div>
      ))}
    </div>
  )
}
