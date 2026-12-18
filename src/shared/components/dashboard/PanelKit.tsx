import type { ReactNode } from 'react'
import { Card } from './DashboardKit'

export function Box({ title, action, children, className = '' }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card className={`!h-auto ${className}`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <p data-banner-keep className="font-semibold text-text!">
          {title}
        </p>
        {action}
      </div>
      {children}
    </Card>
  )
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="text-sm text-text-muted">{children}</p>

/** The live apps' plain horizontal bars: label, bar, figure. */
export function Bars({ rows }: { rows: Array<{ label: string; count: number }> }) {
  const max = Math.max(1, ...rows.map((r) => r.count))
  return (
    <div className="divide-y divide-border">
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-3 py-1.5 text-sm">
          <span className="w-32 shrink-0 truncate text-text">{r.label}</span>
          <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-alt">
            <span className="block h-full rounded-full bg-brand" style={{ width: `${(r.count / max) * 100}%` }} />
          </span>
          <span className="w-8 shrink-0 text-right tabular-nums text-text">{r.count}</span>
        </div>
      ))}
    </div>
  )
}
