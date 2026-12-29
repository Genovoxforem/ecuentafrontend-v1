import type { ComponentType, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ROUTES } from '../../../routes'
import { inputClasses } from '../../../shared/components/forms/FormField'
import { LegacyErrorCard, LegacyLoadingCard } from '../../products/components/LegacyReportStates'
import { Badge, PageHeading } from '../../fixedAsset/components/AssetUi'
import { STATUS_LABEL, STATUS_TONE } from '../installmentHelpers'

// Building blocks shared by the Installment Sales pages: the in-page tab strip of the classic pages, status badges, the progress meter and
// the loading / error cards. KPI tiles, banners, the segmented filter and the form dialog are the Fixed Asset ones (same classic look).

export type InstallmentNavKey = 'dashboard' | 'list' | 'new' | 'existing' | 'payments' | 'receipts' | 'reports' | 'settings'

const TABS: Array<[InstallmentNavKey, string, string]> = [
  ['dashboard', 'Dashboard', ROUTES.installmentDashboard],
  ['list', 'Laybys', ROUTES.installmentList],
  ['new', '+ Create', ROUTES.installmentNew],
  ['existing', 'Existing invoice', ROUTES.installmentExisting],
  ['payments', 'Payments', ROUTES.installmentPayments],
  ['reports', 'Reports', ROUTES.installmentReports],
  ['settings', 'Settings', ROUTES.installmentSettings],
]

// Page heading of every Installment Sales page: the title row as before, but the one-line description goes into the banner (BannerNote).
export function InstallmentHeading({ icon, title, action, children }: { icon: ComponentType<{ size?: number; className?: string }>; title: string; action?: ReactNode; children?: ReactNode }) {
  return (
    <PageHeading icon={icon} title={title} action={action} inBanner>
      {children}
    </PageHeading>
  )
}

// The tab strip stays at the top while the page scrolls (sticky -top-6 cancels the scroll container's own p-6, like the other sticky headers).
// A page that pins more under it (the dashboard's filters and figures) renders the strip with `bare` inside its own sticky block.
export function InstallmentSubNav({ active, bare = false }: { active?: InstallmentNavKey; bare?: boolean }) {
  const nav = (
    <nav aria-label="Layby" className="flex flex-wrap items-center gap-1 rounded-xl border border-border bg-surface-alt p-1.5">
      <span className="px-2 text-[11px] font-bold uppercase tracking-wider text-text-muted">Layby</span>
      {TABS.map(([key, text, to]) => (
        <Link key={key} to={to} data-keep-visible aria-current={active === key ? 'page' : undefined} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${active === key ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`}>
          {text}
        </Link>
      ))}
    </nav>
  )
  if (bare) return nav
  return <div className="sticky -top-6 z-20 -mx-6 border-b border-border bg-white px-6 py-2 dark:bg-gray-950">{nav}</div>
}

export function StatusBadge({ status, extra }: { status: string; extra?: string }) {
  return (
    <Badge tone={STATUS_TONE[status] ?? 'neutral'}>
      {STATUS_LABEL[status] ?? status}
      {extra ? ` ${extra}` : ''}
    </Badge>
  )
}

export function Meter({ pct }: { pct: number }) {
  const p = Math.max(0, Math.min(100, Number(pct) || 0))
  return (
    <div className="min-w-[88px]" title={`${p}% paid`}>
      <div className="h-1.5 overflow-hidden rounded-full bg-surface-hover">
        <div className="h-full rounded-full bg-success" style={{ width: `${p}%` }} />
      </div>
      <div className="mt-0.5 text-[11px] text-text-muted">{p}%</div>
    </div>
  )
}

// ZRA answer of an invoice, as the live ip-ui.js zraBadge draws it: Succeeded (ok) / Error (error) with ZRA's message as the tooltip and a QR link; nothing otherwise.
export function ZraBadge({ state, label, qr }: { state?: string; label?: string; qr?: string }) {
  const qrLink = qr ? (
    <a href={qr} target="_blank" rel="noopener noreferrer" title="ZRA QR code" className="ml-1 text-brand hover:underline">
      QR
    </a>
  ) : null
  if (state === 'ok') return <><Badge tone="ok" title={label}>Succeeded</Badge>{qrLink}</>
  if (state === 'error') return <><Badge tone="warn" title={label}>Error</Badge>{qrLink}</>
  return <span className="text-text-muted">—</span>
}

export const FILTER_INPUT = `${inputClasses} !w-auto`

export function FilterField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-0.5 text-[11px] font-medium text-text-faint">
      {label}
      {children}
    </label>
  )
}

export function QueryStates({ loading, error, onRetry, what }: { loading: boolean; error: unknown; onRetry: () => void; what: string }) {
  if (loading) return <LegacyLoadingCard label={`Loading ${what}…`} />
  if (error) return <LegacyErrorCard title={`Couldn't load ${what}`} message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={onRetry} />
  return null
}
