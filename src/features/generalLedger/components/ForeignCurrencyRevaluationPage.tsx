import { useDeferredValue, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, ArrowLeftRight, ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { SearchableSelect } from '../../../shared/components/forms/SearchableSelect'
import { TableExportButtons } from '../../../shared/components/TableExportButtons'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { ROUTES } from '../../../routes'
import { formatMoney } from '../../../utils/format'
import { LegacyLoadingCard, LegacyErrorCard } from '../../products/components/LegacyReportStates'
import { KpiCard } from '../../reports/components/ReportWidgets'
import { useExchangeList, type ExchangeFilters, type ExchangeRequest } from '../exchangeList.queries'
import type { ExchangeRow } from '../exchangeList.types'

const inputCls = 'h-9 w-full rounded-md border border-input-border bg-input-bg px-2 text-sm text-text outline-none focus:ring-2 focus:ring-brand/30'
const selectCls = 'h-9 px-2 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30'
const th = 'px-3 py-2.5 text-xs font-semibold text-text whitespace-nowrap'
const label = 'flex flex-col gap-1 text-xs font-medium text-text-faint'
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const longDate = (iso: string) => {
  const [y, m, d] = iso.split('-')
  return y && m && d ? `${MON[Number(m) - 1]} ${d}, ${y}` : iso
}

// The live page (16 Dec 2026) opens on the current year with "Foreign currencies only" ticked.
function thisYear(): ExchangeFilters {
  const y = new Date().getFullYear()
  return { currency: '', dateStart: `${y}-01-01`, dateEnd: `${y}-12-31`, account: '', foreignOnly: true, exportState: '' }
}

const GAIN_COLOR = { up: 'text-success', down: 'text-danger', none: 'text-warning' } as const

// One amount over the amount in the other currency, as the page prints it.
function Amount({ main, note, prefix }: { main: string; note: string; prefix: string }) {
  if (!main) return null
  return (
    <>
      {main}
      {note && (
        <span className="block text-xs italic text-text-faint">
          {prefix}
          {note}
        </span>
      )}
    </>
  )
}

const exportRow = (r: ExchangeRow): string[] => [
  r.journal ? `${r.pieceNum}-${r.journal}` : r.pieceNum,
  r.date,
  r.docRef,
  r.account,
  r.currency,
  r.rate,
  r.debit ? `${r.debit} (Conversion Amt : ${r.debitConverted})` : '',
  r.credit ? `${r.credit} (Conversion Amt : ${r.creditConverted})` : '',
  `${r.newAmount} (Exchange rate at revaluation : ${r.revaluationRate})`,
  r.gainLoss,
]

// The live "Foreign currency revaluation" (accountancy/bookkeeping/exchange_list.php, 16 Dec 2026), from accountancy/fapi/fx_reval.php: cards, the
// period line, Search / Currency / Doc date from-to / Revaluation date / Account / Foreign currencies only, the revalued lines. The revaluation date is
// always today on the endpoint (no parameter changes it) and the Export state select sends export_state (unexported / exported; both narrow the rows since 18 Dec 2026).
export function ForeignCurrencyRevaluationPage() {
  const [request, setRequest] = useState<ExchangeRequest>(() => ({ filters: thisYear(), limit: null, page: 0 }))
  const [currency, setCurrency] = useState('')
  const [search, setSearch] = useState('')
  const deferredCurrency = useDeferredValue(currency)
  const req = useMemo(() => ({ ...request, filters: { ...request.filters, currency: deferredCurrency.length === 0 || deferredCurrency.length === 3 ? deferredCurrency : request.filters.currency } }), [request, deferredCurrency])
  const { data, isLoading, isFetching, isError, error, refetch } = useExchangeList(req)
  const set = (patch: Partial<ExchangeFilters>) => setRequest((r) => ({ ...r, filters: { ...r.filters, ...patch }, page: 0 }))
  const q = search.trim().toLowerCase()
  const rows = (data?.rows ?? []).filter((r) => !q || [r.pieceNum, r.docRef, r.account, r.currency].some((v) => v.toLowerCase().includes(q)))
  const onePage = data ? data.count <= data.rows.length : true

  return (
    <div className="space-y-4">
      <BannerNote>General-ledger lines revalued at a chosen date, with the unrealized gain or loss.</BannerNote>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
          <ArrowLeftRight size={20} className="text-brand" /> Foreign currency revaluation
        </h2>
        <Link to={ROUTES.ledgerByAccount} className="inline-flex items-center gap-1 rounded-md border border-border px-3 py-1 text-sm text-brand hover:bg-surface-hover">
          General ledger <ExternalLink size={12} />
        </Link>
      </div>

      {data && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <KpiCard label="Ledger lines" value={String(data.count)} tone="blue" />
          <KpiCard label="Debit" value={formatMoney(data.sums.debit)} tone="green" />
          <KpiCard label="Credit" value={formatMoney(data.sums.credit)} tone="amber" />
          <KpiCard label="Unrealized gain" value={onePage ? formatMoney(data.sums.gains) : '—'} sub={onePage ? undefined : 'lines on several pages'} tone="green" />
          <KpiCard label="Unrealized loss" value={onePage ? formatMoney(data.sums.losses) : '—'} sub={onePage ? undefined : 'lines on several pages'} tone="rose" />
          <KpiCard label="Net revaluation" value={formatMoney(data.sums.gainLoss)} tone="blue" />
        </div>
      )}

      <Card className="!h-auto space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-text-muted">
            Docs {longDate(request.filters.dateStart)} → {longDate(request.filters.dateEnd)}
            {data?.revaluationDate && ` · revalued at ${longDate(data.revaluationDate)}`}
          </p>
          {data && <TableExportButtons title="Foreign currency revaluation" getExportData={() => ({ headers: data.headers, rows: rows.map(exportRow) })} />}
        </div>
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search ref, account, label..." aria-label="Search" className={inputCls} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[8rem_10rem_10rem_10rem_10rem_minmax(14rem,1fr)_auto_auto] lg:items-end">
          <label className={label} title="Three-letter currency code; empty = all currencies">
            Currency
            <input value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} maxLength={3} placeholder="All currencies" className={inputCls} />
          </label>
          <label className={label}>
            Doc date from
            <input type="date" value={request.filters.dateStart} onChange={(e) => e.target.value && set({ dateStart: e.target.value })} className={inputCls} />
          </label>
          <label className={label}>
            Doc date to
            <input type="date" value={request.filters.dateEnd} onChange={(e) => e.target.value && set({ dateEnd: e.target.value })} className={inputCls} />
          </label>
          <label className={label} title="The endpoint always revalues at today's exchange rate">
            Revaluation date
            <input type="date" value={data?.revaluationDate ?? ''} readOnly disabled className={`${inputCls} cursor-not-allowed opacity-70`} />
          </label>
          <label className={label}>
            Export state
            <select value={request.filters.exportState} onChange={(e) => set({ exportState: e.target.value as ExchangeFilters['exportState'] })} className={inputCls}>
              <option value="">All</option>
              <option value="unexported">Not exported</option>
              <option value="exported">Exported</option>
            </select>
          </label>
          <div className={label} title="The lines of this account and of every account before it">
            Account
            <SearchableSelect value={request.filters.account} onChange={(account) => set({ account })} options={[{ value: '', label: 'Account no. or name...' }, ...(data?.accountOptions ?? [])]} placeholder="Account no. or name..." />
          </div>
          <label className="flex h-9 items-center gap-2 text-sm text-text">
            <input type="checkbox" checked={request.filters.foreignOnly} onChange={(e) => set({ foreignOnly: e.target.checked })} />
            Foreign currencies only
          </label>
          <button
            type="button"
            className="h-9 text-sm font-medium text-text hover:underline"
            onClick={() => {
              setCurrency('')
              setSearch('')
              setRequest((r) => ({ ...r, filters: thisYear(), page: 0 }))
            }}
          >
            Clear filters
          </button>
        </div>
      </Card>

      {isLoading && <LegacyLoadingCard label="Loading the revaluation report…" />}
      {isError && <LegacyErrorCard title="Couldn't load the revaluation report" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />}
      {data && (
        <Card className={`!h-auto !p-0 overflow-hidden transition-opacity ${isFetching ? 'opacity-60' : ''}`}>
          {rows.length === 0 ? (
            <div className="py-10 text-center">
              <ArrowLeftRight size={28} className="mx-auto text-text-faint" />
              <p className="mt-2 font-semibold text-text!">No matching ledger lines</p>
              <p className="text-sm text-text-muted">Widen the period or disable the foreign-currencies filter.</p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-surface">
                    <tr className="border-b border-border">
                      {data.headers.map((h, i) => (
                        <th key={h} className={`${th} ${i >= 6 ? 'text-right' : i === 1 || i === 4 || i === 5 ? 'text-center' : 'text-left'}`}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={`${r.pieceNum}-${i}`} className="border-b border-border align-top">
                        <td className="whitespace-nowrap px-3 py-2.5 text-text!">
                          {r.pieceNum ? (
                            <Link to={ROUTES.ledgerPieceDetail.replace(':pieceNum', r.pieceNum)} className="text-brand hover:underline">
                              {r.pieceNum}
                            </Link>
                          ) : null}
                          {r.journal && `-${r.journal}`}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-center text-text-muted">{r.date}</td>
                        <td className="min-w-44 px-3 py-2.5 text-text!">{r.docRef}</td>
                        <td className="min-w-56 px-3 py-2.5 text-text-muted">{r.account}</td>
                        <td className="px-3 py-2.5 text-center text-text-muted">{r.currency}</td>
                        <td className="px-3 py-2.5 text-center tabular-nums text-text-muted">{r.rate}</td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-text!">
                          <Amount main={r.debit} note={r.debitConverted} prefix="Conversion Amt : " />
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-text!">
                          <Amount main={r.credit} note={r.creditConverted} prefix="Conversion Amt : " />
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-text!">
                          <Amount main={r.newAmount} note={r.revaluationRate} prefix="Exchange rate at revaluation : " />
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-text!">
                          <span className="inline-flex items-center gap-1">
                            {r.gainLoss}
                            {r.trend === 'up' ? <ArrowUp size={13} className={GAIN_COLOR.up} aria-label="Gain" /> : <ArrowDown size={13} className={GAIN_COLOR[r.trend]} aria-label={r.trend === 'down' ? 'Loss' : 'No change'} />}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-4 py-2">
                <select value={data.limit} onChange={(e) => setRequest({ ...request, limit: Number(e.target.value), page: 0 })} className={selectCls} aria-label="Rows per page">
                  {data.limitOptions.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
                <button type="button" disabled={!data.hasPrev} onClick={() => setRequest({ ...request, page: request.page - 1 })} aria-label="Previous page" className="grid h-9 w-9 place-items-center rounded-md border border-border disabled:opacity-40">
                  <ChevronLeft size={16} />
                </button>
                <span className="grid h-9 min-w-9 place-items-center rounded-md bg-brand px-2 text-sm text-white">{data.page + 1}</span>
                <button type="button" disabled={!data.hasNext} onClick={() => setRequest({ ...request, page: request.page + 1 })} aria-label="Next page" className="grid h-9 w-9 place-items-center rounded-md border border-border disabled:opacity-40">
                  <ChevronRight size={16} />
                </button>
              </div>
            </>
          )}
        </Card>
      )}
    </div>
  )
}
