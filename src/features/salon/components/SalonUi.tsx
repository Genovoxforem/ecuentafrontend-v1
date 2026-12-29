import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { LegacyErrorCard } from '../../products/components/LegacyReportStates'

// Shared pieces of the Salon & Spa screens (the classic app's Panel, Grid, Pager, Modal, badges and formatters).

export const STATUS_NAME: Record<string, string> = { booked: 'Booked', confirmed: 'Confirmed', arrived: 'Arrived', in_progress: 'In service', completed: 'Completed', no_show: 'No-show', cancelled: 'Cancelled' }
export const STATUS_COLOR: Record<string, string> = { booked: '#2f6fe4', confirmed: '#6d3beb', arrived: '#b4852f', in_progress: '#e08a1e', completed: '#12835f', no_show: '#d33f4c', cancelled: '#99a0b4' }
export const BOOKING_STATUSES = ['booked', 'confirmed', 'arrived', 'in_progress', 'completed', 'no_show', 'cancelled']
export const PAY_NAME: Record<string, string> = { cash: 'Cash', card: 'Card', airtel: 'Airtel Money', mtn: 'MTN MoMo', mobile: 'Mobile money', lenco: 'Lenco', giftcard: 'Gift card', loyalty: 'Loyalty points', other: 'Other' }

export const money = (n: unknown) => (Number(n) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const qtyFmt = (v: unknown) => {
  const n = Number(v) || 0
  return Number.isInteger(n) ? n.toLocaleString() : n.toLocaleString(undefined, { maximumFractionDigits: 3 })
}
const pad = (n: number) => String(n).padStart(2, '0')
// "2026-11-25 14:30:00" -> "25 Nov 2026 14:30"
export function fmtDT(v: string | null | undefined): string {
  if (!v) return '—'
  const d = new Date(String(v).replace(' ', 'T'))
  return Number.isNaN(d.getTime()) ? String(v) : `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
// "2026-11-25" -> "Wed, 25 Nov 2026"
export const fmtD = (v: string | null | undefined): string => (v ? new Date(`${v}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '—')

export function StatusBadge({ status }: { status: string }) {
  const c = STATUS_COLOR[status] ?? '#99a0b4'
  return (
    <span className="inline-block rounded-full px-2 py-0.5 text-xs font-medium" style={{ background: `${c}22`, color: STATUS_COLOR[status] ?? '#697189' }}>
      {STATUS_NAME[status] ?? status}
    </span>
  )
}

// A list fills the rest of the screen: the card is as tall as the room left under the title, summary and filters, the rows scroll inside it, and the panel title,
// the column headings and the pager stay in view (the CSS is in salon.css, class salon-scroll). The room is measured against the scrolling area of the layout
// (.salon-main) and measured again when the screen above the card changes size or the window is resized. A card with no table keeps its natural height.
function useFillHeight<T extends HTMLElement>(always: boolean, off = false) {
  const ref = useRef<T>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || off) return
    const fit = () => {
      if (!always && !el.querySelector('table')) {
        el.classList.remove('salon-scroll')
        el.style.maxHeight = ''
        return
      }
      const box = el.closest<HTMLElement>('.salon-main')
      if (!box) return
      const top = el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop
      const room = box.clientHeight - top - 24
      el.classList.add('salon-scroll')
      el.style.maxHeight = `${Math.max(260, Math.floor(room))}px`
      // Everything above the table (the card title, then a description / search / filter block) stays in view; the column headings stick right under it.
      // A modal opened from the card (New bank account, ...) is a child too: it is left alone, or it would be pinned as a sticky block and lose its
      // full-screen place (BUG-267: the form's Cancel / Create buttons ended up below the screen).
      const kids = (Array.from(el.children) as HTMLElement[]).filter((k) => k.getAttribute('role') !== 'dialog')
      const ti = kids.findIndex((k) => k.tagName === 'TABLE' || !!k.querySelector('table'))
      let off = 0
      kids.forEach((k, i) => {
        const above = ti > -1 && i < ti
        if (above && k.tagName !== 'HEADER') {
          k.style.position = 'sticky'
          k.style.top = `${off}px`
          k.style.zIndex = '15'
          k.style.background = 'var(--color-surface)'
        } else if (k.tagName !== 'HEADER') {
          k.style.position = ''
          k.style.top = ''
          k.style.zIndex = ''
          k.style.background = ''
        }
        if (above) off += k.offsetHeight
      })
      el.style.setProperty('--salon-head', `${off}px`)
    }
    fit()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit)
    if (el.parentElement) ro?.observe(el.parentElement)
    const box = el.closest('.salon-main')
    if (box) ro?.observe(box)
    window.addEventListener('resize', fit)
    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', fit)
    }
  })
  return ref
}

// flat: the card keeps its natural height (a form card inside a screen that scrolls as a whole).
// `overflowVisible`: a panel holding a search dropdown lets the list show past its bottom edge (BUG-266: the client list of
// "Client message consent" was cut off by the card, so no client could be picked).
export function Panel({ title, action, children, flat, icon, subtitle, overflowVisible }: { title?: string; action?: ReactNode; children?: ReactNode; flat?: boolean; icon?: ReactNode; subtitle?: ReactNode; overflowVisible?: boolean }) {
  const ref = useFillHeight<HTMLElement>(false, flat)
  return (
    <section ref={ref} className={`rounded-2xl border border-border bg-surface ${overflowVisible ? 'overflow-visible' : 'overflow-clip'}`}>
      {title && (
        <header className={`flex items-center justify-between gap-3 border-b border-border bg-surface-alt px-4 py-3 ${overflowVisible ? 'rounded-t-2xl' : ''}`}>
          <div className="flex min-w-0 items-center gap-3">
            {icon}
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-text!">{title}</h3>
              {subtitle && <p className="text-xs text-text-muted">{subtitle}</p>}
            </div>
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  )
}

// A stack of cards that scrolls as one (the Services menu: a card per category).
export function FillScroll({ children }: { children: ReactNode }) {
  const ref = useFillHeight<HTMLDivElement>(true)
  return (
    <div ref={ref} className="space-y-4">
      {children}
    </div>
  )
}

// The classic app's small status pill ("tag", "tag-ok", "tag-warn", "tag-bad", "tag-info").
export type TagTone = 'ok' | 'warn' | 'bad' | 'info' | 'muted'
const TAG_CLS: Record<TagTone, string> = {
  ok: 'bg-success-bg text-success-fg',
  warn: 'bg-warning-bg text-warning-fg',
  bad: 'bg-danger-bg text-danger-fg',
  info: 'bg-brand/10 text-brand',
  muted: 'bg-surface-hover text-text-muted',
}
export function Tag({ tone = 'muted', title, children }: { tone?: TagTone; title?: string; children: ReactNode }) {
  return (
    <span title={title} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${TAG_CLS[tone]}`}>
      {children}
    </span>
  )
}

// A K-prefixed amount, the way the Expenses screens write it (−K12.00 for a negative one).
export const kMoney = (v: unknown) => `${Number(v) < 0 ? '−' : ''}K${money(Math.abs(Number(v) || 0))}`

export const Empty = ({ big, text }: { big: string; text?: string }) => (
  <div className="px-4 py-10 text-center">
    <p className="text-sm font-semibold text-text!">{big}</p>
    {text && <p className="mt-1 text-sm text-text-muted">{text}</p>}
  </div>
)

export const SALON_BTN = 'inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium text-text hover:bg-surface-hover disabled:opacity-50'
export const SALON_BTN_PRIMARY = 'inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50'
export const SALON_INPUT = 'h-9 rounded-lg border border-input-border bg-input-bg px-3 text-sm text-text outline-none focus:border-brand'
export const TH = 'px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-text-muted whitespace-nowrap'
export const THR = `${TH} text-right`
export const TD = 'px-3 py-2.5 align-top text-sm text-text'
export const TDR = `${TD} text-right tabular-nums`

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-xs font-semibold text-text-muted">
      {label}
      {children}
    </label>
  )
}

export function ScreenHead({ title, sub, actions }: { title?: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        {title && <h2 className="text-xl font-bold text-text!">{title}</h2>}
        {sub != null && <p className="text-sm text-text-muted">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

// The bar under the screen (SalonLayout): every pager of a screen is drawn into it, so the page buttons stay in view while the table above scrolls.
// Without the layout (a test, a modal) the pager stays where it is written, at the end of its card.
export const SalonFooterSlot = createContext<HTMLElement | null>(null)

// Rows-per-page + range + page buttons, as the classic pager ("1–20 of 63", "Page 1 of 4").
export function SalonPager(props: PagerProps) {
  const slot = useContext(SalonFooterSlot)
  const bar = <PagerBar {...props} />
  return slot ? createPortal(bar, slot) : bar
}
interface PagerProps {
  page: number
  pages: number
  limit: number
  total: number
  onPage: (p: number) => void
  onLimit?: (n: number) => void
  sizes?: number[]
}
function PagerBar({ page, pages, limit, total, onPage, onLimit, sizes = [10, 20, 50, 100] }: PagerProps) {
  const btn = 'grid h-8 w-8 place-items-center rounded-lg text-text-muted hover:bg-surface-hover disabled:opacity-40'
  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-2 text-sm text-text-muted">
      <span>{total ? `${(page - 1) * limit + 1}–${Math.min(page * limit, total)} of ${total.toLocaleString()}` : '0 results'}</span>
      <div className="flex items-center gap-2">
        {onLimit && (
          <label className="flex items-center gap-1.5 text-xs">
            Rows
            <select value={limit} onChange={(e) => onLimit(Number(e.target.value))} className="rounded-md border border-input-border bg-input-bg px-1.5 py-1 text-text">
              {sizes.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        )}
        <button type="button" className={btn} disabled={page <= 1} onClick={() => onPage(1)} aria-label="First page">
          «
        </button>
        <button type="button" className={btn} disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
          <ChevronLeft size={15} />
        </button>
        <span className="px-1 text-xs">
          Page {page} of {pages}
        </span>
        <button type="button" className={btn} disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page">
          <ChevronRight size={15} />
        </button>
        <button type="button" className={btn} disabled={page >= pages} onClick={() => onPage(pages)} aria-label="Last page">
          »
        </button>
      </div>
    </nav>
  )
}

export function SalonModal({ title, onClose, wide, children, footer }: { title: string; onClose: () => void; wide?: boolean; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()} role="dialog" aria-modal="true" aria-label={title}>
      <div className={`flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-xl ${wide ? 'max-w-4xl' : 'max-w-lg'}`}>
        <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
          <h3 className="text-base font-bold text-text!">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-lg text-text-muted hover:bg-surface-hover">
            <X size={16} />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
        {footer && <footer className="flex justify-end gap-2 border-t border-border px-5 py-3">{footer}</footer>}
      </div>
    </div>
  )
}

// live waPrompt: the "Send WhatsApp" box - the WhatsApp app on a computer (no new browser tab), WhatsApp Web as a backup; a phone opens the link itself.
// `sub` replaces the default line (e.g. no phone number saved: choose the chat in WhatsApp).
export function WaPrompt({ url, title, sub, onClose }: { url: string; title: string; sub?: string; onClose: () => void }) {
  const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
  const q = url.split('?')[1] || ''
  const line = sub
    ? `${sub}${mobile ? '' : ' No WhatsApp app on this computer? Use WhatsApp Web.'}`
    : mobile
      ? 'Opens WhatsApp with the message ready. Press send there.'
      : 'Opens the WhatsApp app on this computer with the message ready (no new browser tab). No app installed? Use WhatsApp Web.'
  return (
    <SalonModal title={title} onClose={onClose}>
      <div className="space-y-4 text-center">
        <p className="text-sm text-text-muted">{line}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <a className={SALON_BTN_PRIMARY} href={mobile ? url : `whatsapp://send?${q}`} target={mobile ? '_blank' : undefined} rel="noopener" onClick={() => setTimeout(onClose, 300)}>
            Send WhatsApp
          </a>
          {!mobile && (
            <a className={SALON_BTN} href={`https://web.whatsapp.com/send?${q}`} target="_blank" rel="noopener" onClick={() => setTimeout(onClose, 300)}>
              WhatsApp Web
            </a>
          )}
          <button type="button" className={SALON_BTN} onClick={onClose}>
            Skip
          </button>
        </div>
      </div>
    </SalonModal>
  )
}

// A query's loading / error states in one place; renders children once there is data.
// What a screen shows while its first answer is on the way: grey bars in the shape of a card. It fades in after a moment, so a quick answer shows no flash at all.
export function SalonSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="salon-skeleton rounded-2xl border border-border bg-surface p-4">
      <span className="sr-only">{label}</span>
      <div className="mb-4 h-4 w-40 animate-pulse rounded bg-surface-hover" />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="flex items-center gap-4 border-t border-border py-3">
          <div className="h-3 w-1/4 animate-pulse rounded bg-surface-hover" />
          <div className="h-3 w-1/3 animate-pulse rounded bg-surface-hover" />
          <div className="h-3 w-1/6 animate-pulse rounded bg-surface-hover" />
        </div>
      ))}
    </div>
  )
}

export function QueryGate({ q, label, children }: { q: { isLoading: boolean; isError: boolean; error: unknown; refetch: () => unknown }; label: string; children: ReactNode }) {
  if (q.isLoading) return <SalonSkeleton label={label} />
  if (q.isError) return <LegacyErrorCard title="Couldn't load this page" message={q.error instanceof Error ? q.error.message : 'Unknown error.'} onRetry={() => q.refetch()} />
  return <>{children}</>
}

export function KeyValue({ rows }: { rows: Array<[string, ReactNode]> }) {
  return (
    <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1.5 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-text-muted">{k}</dt>
          <dd className="text-text!">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

// A debounced copy of a value (the classic search boxes wait 350 ms).
export function useDebounced<T>(value: T, ms = 350): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

// Client-side CSV download of the rows on screen ("Export page" of the classic app).
export function downloadCsv(name: string, head: string[], rows: Array<Array<string | number | null | undefined>>) {
  const q = (v: string | number | null | undefined) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const blob = new Blob([[head, ...rows].map((r) => r.map(q).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  URL.revokeObjectURL(a.href)
}
