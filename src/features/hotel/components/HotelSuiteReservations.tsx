import { useMemo, useState } from 'react'
import { Card, ICON_STYLES } from '../../../shared/components/dashboard/DashboardKit'
import { LegacyLoadingCard, LegacyErrorCard } from '../../products/components/LegacyReportStates'
import { avatarColorFor, initialsFor } from '../../../shared/avatarColor'
import { useHotelBookings, type HotelBookingRow } from '../hotel.queries'

// Status words and colours of the live Suite (app.php STMAP).
const STATUS_TAG: Record<string, string> = {
  confirmed: 'bg-info-bg text-info-fg',
  booked: 'bg-info-bg text-info-fg',
  checkin: 'bg-success-bg text-success-fg',
  checkout: 'bg-neutral-bg text-neutral-fg',
  cancelled: 'bg-warning-bg text-warning-fg',
  provisional: 'bg-info-bg text-info-fg',
}
const STATUS_LABEL: Record<string, string> = {
  confirmed: 'Confirmed',
  booked: 'Confirmed',
  checkin: 'In residence',
  checkout: 'Departed',
  cancelled: 'Cancelled',
  provisional: 'Provisional',
}
const PAGE_SIZE = 20 // live RESVPAGESIZE
const BASE_CURRENCY = 'ZMW'

const fmt = (n: unknown) => (Number(n) || 0).toLocaleString()
const suitesOf = (r: HotelBookingRow) =>
  String(r.rooms || '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)

// Live resvFillRoomFilter: every suite of the loaded rows, numeric suites first in numeric order.
function suiteOptions(rows: HotelBookingRow[]): string[] {
  const list = [...new Set(rows.flatMap(suitesOf))]
  return list.sort((a, b) => {
    const na = /^\d+$/.test(a)
    const nb = /^\d+$/.test(b)
    if (na && nb) return parseInt(a, 10) - parseInt(b, 10)
    if (na !== nb) return na ? -1 : 1
    return a.localeCompare(b)
  })
}

// Live resvSuiteGuests: one line per suite from rguests ("101|Guest;102|"); an empty guest names the booking holder.
function SuiteGuests({ row }: { row: HotelBookingRow }) {
  const lines = String(row.rguests || '').split(';').filter(Boolean)
  if (!lines.length) return <>{row.rooms || '—'}</>
  return (
    <>
      {lines.map((x, i) => {
        const at = x.indexOf('|')
        const no = at >= 0 ? x.slice(0, at) : x
        const name = at >= 0 ? x.slice(at + 1) : ''
        return (
          <div key={`${no}-${i}`} className="whitespace-nowrap">
            <b className="text-text!">{no}</b> <span className="text-text-muted">· {name || row.guest || 'Guest'}</span>
          </div>
        )
      })}
    </>
  )
}

// Live outDisp: a booking in another currency shows its outstanding in that currency (base amount / fx_rate).
function outstandingText(r: HotelBookingRow): string {
  const base = r.outstanding ?? r.bal ?? 0
  const rate = Number(r.fx_rate)
  if (r.currency_code && r.currency_code !== BASE_CURRENCY && rate > 0) return `${r.currency_code} ${fmt((Number(base) || 0) / rate)}`
  return `K${fmt(base)}`
}

// Real Suite "Reservations" tab (custom/hotel/app.php#resv, r=bookings): search box, type / status / suite filters, "N shown",
// Booking / Guest / Type / Suite · Guest / Stay / Status / Outstanding, 20 rows a page with Prev / Next (compared with live 28 Dec 2026).
// Live opens a printable confirmation from the booking number; that view is not built here.
export function HotelSuiteReservations() {
  const { data: bookings, isLoading, isError, error, refetch } = useHotelBookings()
  const [search, setSearch] = useState('')
  const [type, setType] = useState('')
  const [status, setStatus] = useState('')
  const [suite, setSuite] = useState('')
  const [page, setPage] = useState(1)

  const rows = useMemo(() => bookings ?? [], [bookings])
  const suites = useMemo(() => suiteOptions(rows), [rows])
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows
      .filter((r) => !type || (r.rtype || 'ROOM') === type)
      .filter((r) => !status || (r.status || '').toLowerCase() === status)
      .filter((r) => !suite || suitesOf(r).includes(suite))
      .filter((r) => !q || (r.num || '').toLowerCase().includes(q) || (r.guest || '').toLowerCase().includes(q) || (r.rooms || '').toLowerCase().includes(q))
  }, [rows, type, status, suite, search])
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const current = Math.min(Math.max(page, 1), totalPages)
  const shown = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v)
    setPage(1)
  }
  const fieldCls = 'rounded-lg border border-border bg-surface px-2 py-1 text-xs text-text'

  return (
    <div className="space-y-4">
      {isLoading && <LegacyLoadingCard label="Loading reservations…" />}
      {isError && <LegacyErrorCard title="Couldn't load reservations" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />}

      {bookings && (
        <Card className="!p-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 border-b border-border">
            <h3 className="font-semibold text-text!">Reservations</h3>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={search}
                onChange={(e) => reset(setSearch)(e.target.value)}
                placeholder="Search booking #, guest or suite"
                aria-label="Search booking #, guest or suite"
                className={`${fieldCls} min-w-[170px]`}
              />
              <select value={type} onChange={(e) => reset(setType)(e.target.value)} aria-label="Type" className={fieldCls}>
                <option value="">All types</option>
                <option value="ROOM">Room</option>
                <option value="SERVICE_ONLY">Service Only</option>
              </select>
              <select value={status} onChange={(e) => reset(setStatus)(e.target.value)} aria-label="Status" className={fieldCls}>
                <option value="">All statuses</option>
                <option value="booked">Confirmed</option>
                <option value="checkin">In residence</option>
                <option value="checkout">Departed</option>
                <option value="cancelled">Cancelled</option>
              </select>
              <select value={suite} onChange={(e) => reset(setSuite)(e.target.value)} aria-label="Suite" title="Show only stays holding this suite" className={fieldCls}>
                <option value="">All suites</option>
                {suites.map((s) => (
                  <option key={s} value={s}>
                    Suite {s}
                  </option>
                ))}
              </select>
              <span className="text-xs text-text-faint uppercase tracking-wide">{filtered.length} shown</span>
            </div>
          </div>

          <div className="overflow-auto no-scrollbar">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border bg-surface">
                  <th className="font-medium px-3 py-2">Booking</th>
                  <th className="font-medium px-3 py-2">Guest</th>
                  <th className="font-medium px-3 py-2">Type</th>
                  <th className="font-medium px-3 py-2">Suite · Guest</th>
                  <th className="font-medium px-3 py-2">Stay</th>
                  <th className="font-medium px-3 py-2">Status</th>
                  <th className="font-medium px-3 py-2 text-right">Outstanding</th>
                </tr>
              </thead>
              <tbody>
                {shown.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-sm text-text-faint italic py-6 text-center">
                      No reservations.
                    </td>
                  </tr>
                ) : (
                  shown.map((b) => {
                    const statusKey = (b.status || '').toLowerCase()
                    const isService = b.rtype === 'SERVICE_ONLY'
                    return (
                      <tr key={b.num} className="border-b border-border last:border-0 align-top">
                        <td className="px-3 py-2.5 text-brand font-semibold">{b.num}</td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <span className={`shrink-0 w-6 h-6 rounded-full grid place-items-center text-xs font-bold ${ICON_STYLES[avatarColorFor(b.guest || '?')]}`}>
                              {initialsFor(b.guest || 'Guest')}
                            </span>
                            <span className="text-text!">{b.guest || 'Guest'}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-text-muted">
                          {isService ? (
                            <>
                              <span className="inline-block rounded-full bg-[#8a5a2e] px-2 py-0.5 text-[11px] text-white">Service Only</span>
                              {b.stype && <div className="text-xs">{b.stype}</div>}
                            </>
                          ) : (
                            b.btype || b.src || ''
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-text-muted">{isService ? b.rooms || '—' : <SuiteGuests row={b} />}</td>
                        <td className="px-3 py-2.5 text-text-muted whitespace-nowrap">
                          {b.ci} → {b.co}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className={`text-xs px-2 py-0.5 rounded-full ${STATUS_TAG[statusKey] ?? 'bg-neutral-bg text-neutral-fg'}`}>{STATUS_LABEL[statusKey] ?? b.status}</span>
                        </td>
                        <td className="px-3 py-2.5 text-right text-text!">{outstandingText(b)}</td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          {filtered.length > 0 && (
            <div className="flex items-center justify-end gap-2 px-3 py-2 text-xs">
              <span className="text-text-faint">
                Page {current} of {totalPages}
              </span>
              <button type="button" disabled={current <= 1} onClick={() => setPage(current - 1)} className="rounded border border-border px-2 py-0.5 disabled:opacity-40">
                « Prev
              </button>
              <button type="button" disabled={current >= totalPages} onClick={() => setPage(current + 1)} className="rounded border border-border px-2 py-0.5 disabled:opacity-40">
                Next »
              </button>
            </div>
          )}
        </Card>
      )}
    </div>
  )
}
