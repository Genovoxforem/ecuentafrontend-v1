import type { ReactNode } from 'react'
import { ACWS_TONE } from '../acwsStyles'

// The count card (acws-kpi ok / warn / bad, opens its tab) and status badge (acws-badge) of the live AcwsList ZRA pages (newecuenta 29 Dec 2026).

export function AcwsBadge({ tone, children, title }: { tone: string; children: ReactNode; title?: string }) {
  return (
    <span title={title} className={`inline-block whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium ${ACWS_TONE[tone] ?? 'bg-surface-hover text-text-muted'}`}>
      {children}
    </span>
  )
}

export function AcwsKpi({ label, value, note, tone, active, onClick }: { label: string; value: string; note?: string; tone?: 'ok' | 'bad' | 'warn'; active?: boolean; onClick: () => void }) {
  const figure = tone === 'bad' ? 'text-danger-fg' : tone === 'warn' ? 'text-warning-fg' : tone === 'ok' ? 'text-success-fg' : 'text-text'
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-xl border bg-surface-alt px-4 py-3 text-left hover:border-brand/50 ${active ? 'border-brand/60' : 'border-border'}`}
    >
      <span className="block text-xs font-bold uppercase tracking-wide text-text-muted">{label}</span>
      <span className={`mt-1 block text-2xl font-bold ${figure}`}>{value}</span>
      {note && <span className="mt-0.5 block text-xs text-text-muted">{note}</span>}
    </button>
  )
}
