import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Loader2, SearchCheck, X } from 'lucide-react'
import { Card } from '../../../../shared/components/dashboard/DashboardKit'
import { TableExportButtons, type ExportTableData } from '../../../../shared/components/TableExportButtons'
import { LegacyErrorCard } from '../../../products/components/LegacyReportStates'
import { ROUTES } from '../../../../routes'
import { useVatByRate, useVatRateDetail, type VatRateFilters } from '../../vatReportByRate.queries'
import type { VatRateDetailRow, VatRateRow } from '../../vatReportByRate.types'
import { KpiCard } from '../../../reports/components/ReportWidgets'
import { formatMoney } from '../../../../utils/format'
import { BannerNote } from '../../../../shared/components/layout/bannerSlot'
import { liveDate, periodName, rangeOf, VatPeriodBar, VatTabs, type VatPeriodMode, type VatRange } from './VatPeriodBar'

// The live Period detail (compta/tva/quadri_detail.php, theme rates.js + tva-ui.js, read on newecuenta 18 Dec 2026), drawn the same way:
// the period bar (opens on the current month) with "vs previous", the invoice type and the ZRA status (each change reloads at once), four cards,
// "Sales tax by rate" (sorted by rate, an Invoices button per row, CSV / Excel / PDF / Print), "VAT share by rate" and "ZRA totals by tax type".
// The live page reads ws_rates.php, which only answers a signed-in browser session; this page reads report_by_rate.php with the API key. On
// 18 Dec 2026 report_by_rate.php left out one of the two 0% rows of December (11,000.00), so the totals can differ from live until the backend
// fixes it (bug list). Not built: the live "Combine product report" box (a multicompany option that reloads the classic page; no JSON for it).

const th = 'px-3 py-2 text-xs font-semibold uppercase tracking-wide text-text-faint whitespace-nowrap'
const num = 'px-3 py-2 text-right tabular-nums whitespace-nowrap'
const inputCls = 'h-8 rounded-md border border-input-border bg-input-bg px-2 text-sm text-text outline-none focus:ring-2 focus:ring-brand/30'
const PAGE = 50

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const day = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
// "MM/dd/yyyy-MM/dd/yyyy", the period format report_by_rate.php takes
const periodParam = (r: VatRange) => {
  const us = (s: string) => `${s.slice(5, 7)}/${s.slice(8, 10)}/${s.slice(0, 4)}`
  return `${us(r.start)}-${us(r.end)}`
}
// the live previous period: one step of the preset back, a custom range by its own length in days
function previous(mode: VatPeriodMode, r: VatRange): VatRange {
  if (mode === 'custom') {
    const a = day(r.start)
    const b = day(r.end)
    const days = Math.round((b.getTime() - a.getTime()) / 864e5) + 1
    return { start: iso(new Date(a.getFullYear(), a.getMonth(), a.getDate() - days)), end: iso(new Date(b.getFullYear(), b.getMonth(), b.getDate() - days)) }
  }
  const a = day(r.start)
  const step = mode === 'month' ? 1 : mode === 'quarter' ? 3 : 12
  return rangeOf(mode, new Date(a.getFullYear(), a.getMonth() - step, 1))
}

// a card's "▲ 1,234.00 (+5.0%) vs November 2026" line, as tva-ui.js kpis() writes it
function delta(value: number, prev: number | undefined, prevLabel: string, neutral = false): ReactNode {
  if (prev === undefined) return undefined
  const d = value - prev
  const pct = prev ? (d / Math.abs(prev)) * 100 : null
  const tone = neutral || d === 0 ? 'bg-surface-hover text-text-muted' : d > 0 ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
  return (
    <>
      <span className={`rounded px-1.5 py-0.5 font-semibold ${tone}`} title={`Previous: ${formatMoney(prev)}`}>
        {d >= 0 ? '▲ ' : '▼ '}
        {formatMoney(Math.abs(d))}
        {pct !== null && Number.isFinite(pct) ? ` (${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%)` : ''}
      </span>{' '}
      vs {prevLabel}
    </>
  )
}

type SortDir = 'asc' | 'desc'
function useSort<K extends string>(key: K, dir: SortDir = 'asc') {
  const [s, set] = useState<{ key: K; dir: SortDir }>({ key, dir })
  const toggle = (k: K) => set((c) => (c.key === k ? { key: k, dir: c.dir === 'asc' ? 'desc' : 'asc' } : { key: k, dir: 'asc' }))
  return [s, toggle] as const
}
function sortRows<T>(rows: T[], get: (r: T) => string | number, dir: SortDir) {
  return [...rows].sort((a, b) => {
    const x = get(a)
    const y = get(b)
    // the live table's plain comparison (numbers as numbers, text lower-cased), so "—" sorts after the letters as it does there
    const [a1, b1] = typeof x === 'number' && typeof y === 'number' ? [x, y] : [String(x).toLowerCase(), String(y).toLowerCase()]
    const c = a1 < b1 ? -1 : a1 > b1 ? 1 : 0
    return dir === 'desc' ? -c : c
  })
}
function SortTh({ label, on, dir, onClick, right = false }: { label: string; on: boolean; dir: SortDir; onClick: () => void; right?: boolean }) {
  return (
    <th className={`${th} ${right ? 'text-right' : 'text-left'}`}>
      <button type="button" onClick={onClick} className="inline-flex items-center gap-1 font-semibold uppercase tracking-wide !p-0 !min-h-0 !text-inherit">
        {label}
        {on && (dir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
      </button>
    </th>
  )
}
function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null
  return (
    <div className="flex items-center justify-end gap-1 px-3 py-2 text-sm">
      <button type="button" disabled={page === 0} onClick={() => onPage(page - 1)} className="grid h-7 w-7 place-items-center rounded-md border border-border disabled:opacity-40" aria-label="Previous page">
        <ChevronLeft size={14} />
      </button>
      <span className="px-2 text-text-muted">
        {page + 1} / {pages}
      </span>
      <button type="button" disabled={page >= pages - 1} onClick={() => onPage(page + 1)} className="grid h-7 w-7 place-items-center rounded-md border border-border disabled:opacity-40" aria-label="Next page">
        <ChevronRight size={14} />
      </button>
    </div>
  )
}

const LIVE_FORMATS = ['csv', 'excel', 'pdf', 'print'] as const

// The live "Invoices" dialog (tva-ui.js drill()): the invoice lines behind one rate, sorted by date, with its own exports and a Close button.
type LineKey = 'ref' | 'receipt' | 'party' | 'date' | 'product' | 'excl' | 'vat' | 'incl'
function InvoicesDialog({ row, filters, vendor, sub, onClose }: { row: VatRateRow; filters: VatRateFilters; vendor: boolean; sub: string; onClose: () => void }) {
  const { data, isLoading, isError, error } = useVatRateDetail(row.detailId, filters)
  const [sort, toggle] = useSort<LineKey>('date')
  const [page, setPage] = useState(0)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])
  const title = `VAT rate: ${row.live.rateText}${row.live.code ? ` · code ${row.live.code}` : ''}`
  const party = vendor ? 'Supplier name' : 'Customer name'
  const cols: { k: LineKey; t: string; num?: boolean; get: (r: VatRateDetailRow) => string | number }[] = [
    { k: 'ref', t: 'Ref', get: (r) => r.ref },
    { k: 'receipt', t: 'ZRA receipt no', get: (r) => r.receiptNo },
    { k: 'party', t: party, get: (r) => r.customer },
    { k: 'date', t: 'Invoice date', get: (r) => r.date },
    { k: 'product', t: 'Product / service', get: (r) => r.product },
    { k: 'excl', t: 'Amount (excl. tax)', num: true, get: (r) => Number(r.excl.replace(/[^\d.-]/g, '')) || 0 },
    { k: 'vat', t: 'VAT amount', num: true, get: (r) => Number(r.vat.replace(/[^\d.-]/g, '')) || 0 },
    { k: 'incl', t: 'Amount (inc. tax)', num: true, get: (r) => Number(r.incl.replace(/[^\d.-]/g, '')) || 0 },
  ]
  const col = cols.find((c) => c.k === sort.key) ?? cols[3]
  const rows = data ? sortRows(data.rows, col.get, sort.dir) : []
  const pages = Math.max(1, Math.ceil(rows.length / PAGE))
  const cur = Math.min(page, pages - 1)
  const exportData = (): ExportTableData => ({
    headers: cols.map((c) => c.t),
    rows: rows.map((r) => [r.ref, r.receiptNo, r.customer, liveDate(r.date), r.product, r.excl, r.vat, r.incl]),
  })
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className="flex max-h-[90vh] w-[min(1150px,96vw)] flex-col overflow-hidden rounded-xl border border-border bg-surface-alt shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          <div className="flex-1">
            <p className="font-semibold text-text!">{title}</p>
            <p className="text-xs text-text-muted">{sub}</p>
          </div>
          {data && <TableExportButtons title={`vat_rate_${row.live.rate}`} getExportData={exportData} formats={[...LIVE_FORMATS]} />}
          <button type="button" onClick={onClose} className="rounded-md p-1.5 text-text-muted hover:bg-surface-hover" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">
          {isLoading && (
            <div className="flex items-center gap-2 px-4 py-8 text-sm text-text-muted">
              <Loader2 size={16} className="animate-spin" /> Loading…
            </div>
          )}
          {isError && <p className="px-4 py-6 text-sm text-danger">{error instanceof Error ? error.message : 'Could not load the lines.'}</p>}
          {data && (
            <table data-no-sort className="w-full text-sm">
              <thead className="sticky top-0 bg-surface">
                <tr className="border-b border-border">
                  {cols.map((c) => (
                    <SortTh key={c.k} label={c.t} right={c.num} on={sort.key === c.k} dir={sort.dir} onClick={() => toggle(c.k)} />
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-3 py-5 text-center text-text-faint">
                      No lines
                    </td>
                  </tr>
                )}
                {rows.slice(cur * PAGE, cur * PAGE + PAGE).map((r, i) => (
                  <tr key={`${r.ref}-${i}`} className="border-b border-border last:border-0">
                    <td className="px-3 py-2 whitespace-nowrap text-text!">{r.ref}</td>
                    <td className="px-3 py-2 text-text-muted">{r.receiptNo}</td>
                    <td className="px-3 py-2">
                      {!vendor && r.customerId && r.customerId !== '0' ? (
                        <Link to={ROUTES.customerDetail.replace(':id', r.customerId)} className="text-brand hover:underline">
                          {r.customer}
                        </Link>
                      ) : (
                        r.customer
                      )}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-text-muted">{liveDate(r.date)}</td>
                    <td className="px-3 py-2">
                      {r.productId ? (
                        <Link to={ROUTES.productDetail.replace(':id', r.productId)} className="text-brand hover:underline">
                          {r.product}
                        </Link>
                      ) : (
                        r.product
                      )}
                    </td>
                    <td className={num}>{r.excl}</td>
                    <td className={num}>{r.vat}</td>
                    <td className={num}>{r.incl}</td>
                  </tr>
                ))}
              </tbody>
              {data.totals && rows.length > 0 && (
                <tfoot>
                  <tr className="border-t border-border font-semibold text-text!">
                    <td colSpan={5} />
                    <td className={num}>{data.totals.excl}</td>
                    <td className={num}>{data.totals.vat}</td>
                    <td className={num}>{data.totals.incl}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          )}
          <Pager page={cur} pages={pages} onPage={setPage} />
        </div>
        <div className="flex justify-end border-t border-border px-4 py-3">
          <button type="button" onClick={onClose} className="rounded-md border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover">
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

type RateKey = 'rate' | 'code' | 'excl' | 'vat' | 'incl'
type CodeKey = 'code' | 'n' | 'excl' | 'vat' | 'incl'

export function VatReportByRatePage() {
  const [mode, setMode] = useState<VatPeriodMode>('month')
  const [range, setRange] = useState<VatRange>(() => rangeOf('month', new Date()))
  const [compare, setCompare] = useState(false)
  const [invoiceType, setInvoiceType] = useState<'customer' | 'vendor'>('customer')
  const [status, setStatus] = useState<'' | 'Succeed' | 'Failed'>('')
  const [open, setOpen] = useState<VatRateRow | null>(null)
  const [rateSort, toggleRate] = useSort<RateKey>('rate')
  const [codeSort, toggleCode] = useSort<CodeKey>('code')
  const [page, setPage] = useState(0)

  const filters: VatRateFilters = { period: periodParam(range), invoiceType, status: status || 'All' }
  const prevRange = previous(mode, range)
  const prevMode: VatPeriodMode = mode
  const { data, isLoading, isFetching, isError, error, refetch } = useVatByRate(filters)
  const prev = useVatByRate({ ...filters, period: periodParam(prevRange) }, compare)
  const prevTotals = compare ? prev.data?.totalValues : undefined
  const prevLabel = periodName(prevMode, prevRange)

  const sales = invoiceType === 'customer'
  const typeLabel = sales ? 'Customers invoices' : 'Vendors invoices'
  const rows = useMemo(() => data?.rows ?? [], [data])
  const t = data?.totalValues ?? { excl: 0, vat: 0, incl: 0 }

  const rateGet: Record<RateKey, (r: VatRateRow) => string | number> = { rate: (r) => r.live.rate, code: (r) => r.live.code, excl: (r) => r.live.excl, vat: (r) => r.live.vat, incl: (r) => r.live.incl }
  const sortedRates = sortRows(rows, rateGet[rateSort.key], rateSort.dir)
  const pages = Math.max(1, Math.ceil(sortedRates.length / PAGE))
  const cur = Math.min(page, pages - 1)

  // the live ZRA totals: the rows added up per VAT code (vat_src_code, blank shown as —), with how many rate rows each has
  const codes = useMemo(() => {
    const m = new Map<string, { code: string; n: number; excl: number; vat: number; incl: number }>()
    for (const r of rows) {
      const c = r.live.taxType || '—'
      const g = m.get(c) ?? { code: c, n: 0, excl: 0, vat: 0, incl: 0 }
      g.n += 1
      g.excl += r.live.excl
      g.vat += r.live.vat
      g.incl += r.live.incl
      m.set(c, g)
    }
    return [...m.values()]
  }, [rows])
  const sortedCodes = sortRows(codes, (g) => g[codeSort.key], codeSort.dir)
  const maxVat = rows.reduce((m, r) => Math.max(m, Math.abs(r.live.vat)), 0) || 1

  const exportRates = (): ExportTableData => ({
    headers: ['VAT rate', 'VAT code (ZRA tax type)', 'Amount (excl. tax)', 'VAT amount', 'Amount (inc. tax)'],
    rows: [...sortedRates.map((r) => [r.live.rateText, r.live.code, formatMoney(r.live.excl), formatMoney(r.live.vat), formatMoney(r.live.incl)]), ['TOTAL', '', formatMoney(t.excl), formatMoney(t.vat), formatMoney(t.incl)]],
  })

  return (
    <div className="space-y-3">
      <BannerNote>Sales or purchase tax per rate and code for a period, with the invoices behind each rate.</BannerNote>
      <VatTabs active="Period detail" />
      <VatPeriodBar
        mode={mode}
        range={range}
        onChange={(m, r) => {
          setMode(m)
          setRange(r)
          setPage(0)
        }}
      >
        <label className="flex items-center gap-1.5 text-sm text-text-muted" title="Compare with the previous period">
          <input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} /> vs previous
        </label>
        <select aria-label="Invoices" value={invoiceType} onChange={(e) => setInvoiceType(e.target.value as 'customer' | 'vendor')} className={`${inputCls} w-48`}>
          <option value="customer">Customers invoices</option>
          <option value="vendor">Vendors invoices</option>
        </select>
        <label className="flex items-center gap-1.5 text-sm text-text-muted" title="Fiscal submission status (zra_upload_error = 000 means accepted)">
          ZRA status
          <select value={status} onChange={(e) => setStatus(e.target.value as '' | 'Succeed' | 'Failed')} className={`${inputCls} w-28`}>
            <option value="">All</option>
            <option value="Succeed">Succeed</option>
            <option value="Failed">Failed</option>
          </select>
        </label>
      </VatPeriodBar>

      {isError && <LegacyErrorCard title="Could not load the VAT report" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />}
      {isLoading && (
        <div className="flex items-center gap-2 py-8 text-sm text-text-muted">
          <Loader2 size={16} className="animate-spin" /> Loading…
        </div>
      )}
      {data && (
        <div className={`space-y-3 transition-opacity ${isFetching ? 'opacity-60' : ''}`}>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard label={sales ? 'Taxable sales (excl.)' : 'Taxable purchases (excl.)'} value={`${formatMoney(t.excl)} ZMW`} sub={delta(t.excl, prevTotals?.excl, prevLabel)} tone="blue" />
            <KpiCard label={sales ? 'Output VAT' : 'Input VAT'} value={`${formatMoney(t.vat)} ZMW`} sub={delta(t.vat, prevTotals?.vat, prevLabel, true)} tone="green" />
            <KpiCard label="Amount (inc. tax)" value={`${formatMoney(t.incl)} ZMW`} sub={delta(t.incl, prevTotals?.incl, prevLabel)} tone="amber" />
            <KpiCard
              label="Effective VAT rate"
              value={`${(t.excl ? (t.vat / t.excl) * 100 : 0).toFixed(2)}%`}
              sub={prevTotals ? delta(t.excl ? (t.vat / t.excl) * 100 : 0, prevTotals.excl ? (prevTotals.vat / prevTotals.excl) * 100 : 0, prevLabel, true) : undefined}
              tone="rose"
            />
          </div>

          <Card className="!h-auto !p-0 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
              <p className="text-sm">
                <span className="font-semibold text-text!">{sales ? 'Sales' : 'Purchases'} tax by rate</span>{' '}
                <span className="text-text-muted">validated invoices (status 1, 2), invoice date in period</span>
              </p>
              <TableExportButtons title={`${sales ? 'Sales' : 'Purchases'} VAT by rate`} getExportData={exportRates} formats={[...LIVE_FORMATS]} />
            </div>
            <div className="overflow-x-auto">
              <table data-no-sort className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <SortTh label="VAT rate" right on={rateSort.key === 'rate'} dir={rateSort.dir} onClick={() => toggleRate('rate')} />
                    <SortTh label="VAT code (ZRA tax type)" on={rateSort.key === 'code'} dir={rateSort.dir} onClick={() => toggleRate('code')} />
                    <SortTh label="Amount (excl. tax)" right on={rateSort.key === 'excl'} dir={rateSort.dir} onClick={() => toggleRate('excl')} />
                    <SortTh label="VAT amount" right on={rateSort.key === 'vat'} dir={rateSort.dir} onClick={() => toggleRate('vat')} />
                    <SortTh label="Amount (inc. tax)" right on={rateSort.key === 'incl'} dir={rateSort.dir} onClick={() => toggleRate('incl')} />
                    <th className="w-px" />
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-3 py-6 text-center text-text-faint">
                        No invoice in this period
                      </td>
                    </tr>
                  )}
                  {sortedRates.slice(cur * PAGE, cur * PAGE + PAGE).map((r, i) => (
                    <tr key={`${r.detailId}-${i}`} className="border-b border-border">
                      <td className={`${num} text-text!`}>{r.live.rateText}</td>
                      <td className="px-3 py-2 text-text!">{r.live.code}</td>
                      <td className={num}>{formatMoney(r.live.excl)}</td>
                      <td className={num}>{formatMoney(r.live.vat)}</td>
                      <td className={num}>{formatMoney(r.live.incl)}</td>
                      <td className="px-3 py-1.5 text-right">
                        <button type="button" onClick={() => setOpen(r)} title="Show the invoice lines" className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-border px-2.5 py-1 text-xs font-medium text-text hover:bg-surface-hover">
                          <SearchCheck size={14} /> Invoices
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                {rows.length > 0 && (
                  <tfoot>
                    <tr className="font-semibold text-text!">
                      <td className={num}>TOTAL</td>
                      <td />
                      <td className={num}>{formatMoney(t.excl)}</td>
                      <td className={num}>{formatMoney(t.vat)}</td>
                      <td className={num}>{formatMoney(t.incl)}</td>
                      <td />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
            <Pager page={cur} pages={pages} onPage={setPage} />
          </Card>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <Card className="!h-auto">
              <p className="mb-2.5 text-sm font-semibold text-text!">VAT share by rate</p>
              {rows.length === 0 && <p className="text-sm text-text-muted">No VAT lines.</p>}
              {rows.map((r, i) => (
                <div key={`${r.detailId}-${i}`} className="mb-2.5 last:mb-0">
                  <div className="flex justify-between gap-2 text-sm">
                    <span className="text-text!">
                      {r.live.rateText}
                      {r.live.code && <span className="text-text-muted"> {r.live.code}</span>}
                    </span>
                    <b className="tabular-nums text-text!">{formatMoney(r.live.vat)}</b>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-hover" role="img" aria-label={`${r.live.rateText} ${r.live.code}: ${formatMoney(r.live.vat)}`}>
                    <div className="h-full origin-left rounded-full bg-emerald-500" style={{ transform: `scaleX(${(Math.abs(r.live.vat) / maxVat).toFixed(4)})` }} />
                  </div>
                  <p className="mt-0.5 text-[11px] text-text-muted">
                    Taxable {formatMoney(r.live.excl)}
                    {t.vat ? ` · ${((r.live.vat / t.vat) * 100).toFixed(1)}% of VAT` : ''}
                  </p>
                </div>
              ))}
            </Card>
            <Card className="!h-auto !p-0 overflow-hidden">
              <p className="px-4 pb-1 pt-3 text-sm font-semibold text-text!">ZRA totals by tax type</p>
              <table data-no-sort className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <SortTh label="Tax type" on={codeSort.key === 'code'} dir={codeSort.dir} onClick={() => toggleCode('code')} />
                    <SortTh label="Rates" right on={codeSort.key === 'n'} dir={codeSort.dir} onClick={() => toggleCode('n')} />
                    <SortTh label="Taxable" right on={codeSort.key === 'excl'} dir={codeSort.dir} onClick={() => toggleCode('excl')} />
                    <SortTh label="VAT" right on={codeSort.key === 'vat'} dir={codeSort.dir} onClick={() => toggleCode('vat')} />
                    <SortTh label="Total" right on={codeSort.key === 'incl'} dir={codeSort.dir} onClick={() => toggleCode('incl')} />
                  </tr>
                </thead>
                <tbody>
                  {codes.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-3 py-6 text-center text-text-faint">
                        No invoice in this period
                      </td>
                    </tr>
                  )}
                  {sortedCodes.map((g) => (
                    <tr key={g.code} className="border-b border-border">
                      <td className="px-3 py-2 text-text!">{g.code}</td>
                      <td className={num}>{g.n}</td>
                      <td className={num}>{formatMoney(g.excl)}</td>
                      <td className={num}>{formatMoney(g.vat)}</td>
                      <td className={num}>{formatMoney(g.incl)}</td>
                    </tr>
                  ))}
                </tbody>
                {codes.length > 0 && (
                  <tfoot>
                    <tr className="font-semibold text-text!">
                      <td className="px-3 py-2">Total</td>
                      <td />
                      <td className={num}>{formatMoney(t.excl)}</td>
                      <td className={num}>{formatMoney(t.vat)}</td>
                      <td className={num}>{formatMoney(t.incl)}</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </Card>
          </div>
        </div>
      )}

      {open && <InvoicesDialog row={open} filters={filters} vendor={!sales} sub={`${typeLabel} · ${periodName(mode, range)}`} onClose={() => setOpen(null)} />}
    </div>
  )
}
