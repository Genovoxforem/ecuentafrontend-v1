// The status tabs at the top of the classic lists since Dec 2026 (acws-list.js "segs": All, Draft, Validated, …). A tab names the status codes of the
// backend object it shows (Dolibarr's fk_statut / status); "All" (empty key) shows every row. Used by the lists whose rows carry that code.
export interface StatusTab {
  key: string
  label: string
  // the status codes this tab shows; no codes = all rows
  codes?: number[]
}

export function matchesStatus(tabs: StatusTab[], value: string, code: number | null | undefined): boolean {
  if (!value) return true
  const tab = tabs.find((t) => t.key === value)
  if (!tab?.codes) return true
  return code !== null && code !== undefined && tab.codes.includes(code)
}

export function StatusTabs({ tabs, value, onChange, label = 'Status' }: { tabs: StatusTab[]; value: string; onChange: (key: string) => void; label?: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap rounded-lg border border-border bg-surface p-0.5">
      {tabs.map((t) => (
        <button
          key={t.key || 'all'}
          type="button"
          aria-pressed={value === t.key}
          onClick={() => onChange(t.key)}
          className={`rounded-md px-3 py-1 text-sm font-medium ${value === t.key ? 'bg-brand text-white' : 'text-text-muted hover:text-text'}`}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}
