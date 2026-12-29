import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Clock, Download, ExternalLink, FileText, Loader2, QrCode, RotateCw, Search, X } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { BannerNote, InBanner } from '../../../shared/components/layout/bannerSlot'
import { StatusTabs } from '../../../shared/components/StatusTabs'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import { useCompanyCurrency } from '../../reports/turnoverReports.data'
import { useSyncPendingSalesToZra } from '../zraActions.queries'
import {
  downloadZraSales,
  EMPTY_ZRA_SALES_FILTER,
  useZraReceipt,
  useZraSales,
  ZRA_SALES_TYPES,
  type ZraReceipt,
  type ZraSalesFilter,
  type ZraSalesRow,
  type ZraSalesStatus,
} from '../zraSalesList.data'

// ZRA > Sales > Invoice Details as the live "ZRA Sales List" (custom/zra/saleszralist.php + custom/zra/js/zra-sales-list.js, newecuenta 29 Dec 2026):
// the one-line description, "Pending sales" in the banner, the "Look up a receipt at ZRA by CIS invoice no" card, the four count cards (they open
// their tab), the All / Accepted / Failed / Not sent tabs, the search / customer / type / from / to filters, 25 a page (15 / 25 / 50 / 100), CSV and
// PDF, and the rows Invoice / Customer / Amount / ZRA / Action with Open, ZRA receipt and (failed or not sent) Resubmit. Data: zraSalesList.data.ts.

const TABS: Array<{ key: ZraSalesStatus; label: string }> = [
  { key: '', label: 'All' },
  { key: 'uploaded', label: 'Accepted' },
  { key: 'failed', label: 'Failed' },
  { key: 'pending', label: 'Not sent' },
]
const PER_PAGE = [15, 25, 50, 100]
const CONTROL = 'rounded-md border border-input-border bg-input-bg px-3 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'
const BTN = 'flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover disabled:opacity-60'
const TONE: Record<string, string> = {
  ok: 'bg-success-bg text-success-fg',
  bad: 'bg-danger-bg text-danger-fg',
  warn: 'bg-warning-bg text-warning-fg',
  info: 'bg-info-bg text-info-fg',
}
const int = (n: number) => n.toLocaleString('en-US')

function useDebounced(v: string, ms = 350) {
  const [d, setD] = useState(v)
  useEffect(() => {
    const t = setTimeout(() => setD(v), ms)
    return () => clearTimeout(t)
  }, [v, ms])
  return d
}

function Kpi({ label, value, note, tone, onClick }: { label: string; value: string; note?: string; tone?: 'ok' | 'bad' | 'warn'; onClick: () => void }) {
  const figure = tone === 'ok' ? 'text-success-fg' : tone === 'bad' ? 'text-danger-fg' : tone === 'warn' ? 'text-warning-fg' : 'text-text'
  return (
    <button type="button" onClick={onClick} aria-label={`Show ${label}`} className="rounded-xl border border-border bg-surface-alt px-4 py-3 text-left hover:border-brand/50">
      <span className="block text-xs font-bold uppercase tracking-wide text-text-muted">{label}</span>
      <span className={`mt-1 block text-2xl font-bold ${figure}`}>{value}</span>
      {note && <span className="mt-0.5 block text-xs text-text-muted">{note}</span>}
    </button>
  )
}

function ReceiptDialog({ r, onClose }: { r: ZraReceipt; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`ZRA receipt — ${r.title}`} className="max-h-[90vh] w-full max-w-2xl overflow-auto rounded-xl border border-border bg-surface p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-text!">ZRA receipt — {r.title}</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1 text-text-muted hover:bg-surface-hover">
            <X size={16} />
          </button>
        </div>
        {r.zra && (
          <div role="status" className={`mb-3 rounded-lg border px-4 py-2.5 text-sm text-text ${r.zra.ok ? 'border-info/30 bg-info-bg/40' : 'border-warning/40 bg-warning-bg/50'}`}>
            <b>{r.zra.code}</b> {r.zra.message}
          </div>
        )}
        <div className="flex flex-wrap gap-6">
          <dl className="grid min-w-0 flex-1 grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            {r.fields.map((f) => (
              <div key={f.label} className="contents">
                <dt className="text-text-muted">{f.label}</dt>
                <dd className="break-all text-text">{f.value === '' ? <span className="text-text-faint">N/A</span> : f.value}</dd>
              </div>
            ))}
          </dl>
          <div className="text-sm">
            {r.qrUrl ? (
              <a href={r.qrUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand hover:underline">
                Open the ZRA receipt link <ExternalLink size={13} />
              </a>
            ) : (
              <span className="text-text-faint">No QR code URL</span>
            )}
          </div>
        </div>
        {r.invoice && (
          <p className="mt-4">
            <Link to={ROUTES.invoiceDetail.replace(':id', r.invoice.id)} className={`${BTN} inline-flex`} onClick={onClose}>
              Open invoice {r.invoice.ref}
            </Link>
          </p>
        )}
      </div>
    </div>
  )
}

function ConfirmResubmit({ row, busy, onYes, onNo }: { row: ZraSalesRow; busy: boolean; onYes: () => void; onNo: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onNo}>
      <div role="dialog" aria-modal="true" aria-label={`Send ${row.ref} to ZRA?`} className="w-full max-w-md rounded-xl border border-border bg-surface p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-base font-semibold text-text!">Send {row.ref} to ZRA?</h3>
        <p className="mt-2 text-sm text-text-muted">The invoice is sent to ZRA Smart Invoice as it is today. ZRA&apos;s answer is stored on the invoice.</p>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onNo} disabled={busy} className={BTN}>
            Cancel
          </button>
          <button type="button" onClick={onYes} disabled={busy} className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60">
            {busy && <Loader2 size={13} className="animate-spin" />} Send to ZRA
          </button>
        </div>
      </div>
    </div>
  )
}

export function ZraSalesList() {
  const currency = useCompanyCurrency().data ?? ''
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: 25, q: '', sort: 'date', dir: 'desc' })
  const [f, setF] = useState<ZraSalesFilter>(EMPTY_ZRA_SALES_FILTER)
  const [customerText, setCustomerText] = useState('')
  const customer = useDebounced(customerText)
  const filter = useMemo<ZraSalesFilter>(() => ({ ...f, q: query.q, customer }), [f, query.q, customer])
  // a filter change starts again on page 1 (live: st.page = 1)
  const [seen, setSeen] = useState(filter)
  if (seen !== filter) {
    setSeen(filter)
    if (query.page !== 1) setQuery({ ...query, page: 1 })
  }
  const badRange = !!(f.from && f.to && f.from > f.to)
  const sort = useMemo(() => ({ sort: query.sort, dir: query.dir }), [query.sort, query.dir])
  const list = useZraSales(filter, query.page, query.per, sort, !badRange)
  const receipt = useZraReceipt()
  const resubmit = useSyncPendingSalesToZra()
  const [shown, setShown] = useState<ZraReceipt | null>(null)
  const [asking, setAsking] = useState<ZraSalesRow | null>(null)
  const [cis, setCis] = useState('')
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState<'csv' | 'pdf' | null>(null)
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 5000)
    return () => clearTimeout(t)
  }, [notice])

  const setStatus = (status: ZraSalesStatus) => setF((x) => ({ ...x, status }))
  const set = (k: 'type' | 'from' | 'to') => (v: string) => setF((x) => ({ ...x, [k]: v }))
  const anyFilter = f.type !== '' || f.from !== '' || f.to !== '' || customerText !== '' || f.status !== ''
  const clearAll = () => {
    setF(EMPTY_ZRA_SALES_FILTER)
    setCustomerText('')
  }

  const openReceipt = (body: { id: number } | { cisInvcNo: string }, label: string) => {
    setNotice({ ok: true, text: `Asking ZRA for ${label || 'the receipt'}…` })
    receipt.mutate(
      { body, label },
      {
        onSuccess: (r) => {
          setNotice(null)
          setShown(r)
        },
        onError: (e) => setNotice({ ok: false, text: e instanceof Error ? e.message : 'ZRA did not answer' }),
      },
    )
  }
  const send = (row: ZraSalesRow) =>
    resubmit.mutate([Number(row.id)], {
      onSuccess: (res) => {
        const r0 = res.results[0] as { ok?: boolean; code?: string; msg?: string } | undefined
        const msg = r0 ? (r0.ok ? 'Accepted by ZRA' : `${r0.code ? `${r0.code} — ` : ''}${r0.msg || 'Refused'}`) : res.ok ? 'Done' : 'Failed'
        setNotice({ ok: !!r0?.ok, text: `${row.ref}: ${msg}` })
        setAsking(null)
        void list.refetch()
      },
      onError: (e) => {
        setNotice({ ok: false, text: e instanceof Error ? e.message : 'Failed' })
        setAsking(null)
      },
    })
  const exportFile = async (format: 'csv' | 'pdf') => {
    setBusy(format)
    try {
      await downloadZraSales(format, filter, sort)
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Export failed' })
    } finally {
      setBusy(null)
    }
  }

  const columns = useMemo<DataColumn<ZraSalesRow>[]>(
    () => [
      {
        key: 'ref',
        header: 'Invoice',
        sort: 'ref',
        value: (r) => r.ref,
        cell: (r) => (
          <span className="block whitespace-nowrap">
            {r.id ? (
              <Link to={ROUTES.invoiceDetail.replace(':id', r.id)} className="font-mono font-semibold text-brand hover:underline">
                {r.ref}
              </Link>
            ) : (
              <b className="font-mono">{r.ref}</b>
            )}
            {r.refSub && <span className="block text-xs text-text-muted">{r.refSub}</span>}
          </span>
        ),
      },
      {
        key: 'customer',
        header: 'Customer',
        sort: 'customer',
        value: (r) => r.customer,
        cell: (r) => (
          <span className="block">
            {r.customer}
            {r.customerSub && <span className="block text-xs text-text-muted">{r.customerSub}</span>}
          </span>
        ),
      },
      { key: 'amount', header: 'Amount', sort: 'amount', num: true, cell: (r) => <b>{r.amount}</b> },
      {
        key: 'status',
        header: 'ZRA',
        sort: 'status',
        value: (r) => r.status,
        cell: (r) => (
          <span className="block max-w-md">
            <span className={`inline-block whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium ${TONE[r.tone] ?? 'bg-surface-hover text-text-muted'}`}>{r.status}</span>
            {r.statusSub && <span className="mt-0.5 block text-xs text-text-muted">{r.statusSub}</span>}
          </span>
        ),
      },
      {
        key: 'action',
        header: 'Action',
        fit: true,
        value: () => '',
        cell: (r) => (
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            {r.id && (
              <Link to={ROUTES.invoiceDetail.replace(':id', r.id)} aria-label={`Open invoice ${r.ref}`} className={`${BTN} py-1 text-xs`}>
                <FileText size={12} /> Open
              </Link>
            )}
            {r.canReceipt && (
              <button type="button" onClick={() => openReceipt({ id: Number(r.id) }, r.ref)} disabled={receipt.isPending} aria-label={`ZRA receipt of ${r.ref}`} className={`${BTN} py-1 text-xs`}>
                <QrCode size={12} /> ZRA receipt
              </button>
            )}
            {r.canResubmit && (
              <button type="button" onClick={() => setAsking(r)} aria-label={`Resubmit ${r.ref} to ZRA`} className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-1 text-xs font-medium text-white hover:opacity-90">
                <RotateCw size={12} /> Resubmit
              </button>
            )}
          </span>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [receipt.isPending],
  )

  const t = list.data?.totals
  return (
    <div data-no-stat-shrink className="flex min-h-0 flex-1 flex-col gap-4">
      <BannerNote>Validated sales invoices and whether ZRA Smart Invoice accepted them.</BannerNote>
      <InBanner>
        <Link to={ROUTES.zraPendingSales} className={BTN}>
          <Clock size={14} /> Pending sales
        </Link>
      </InBanner>

      <form
        className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-surface-alt px-4 py-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (cis.trim()) openReceipt({ cisInvcNo: cis.trim() }, cis.trim())
        }}
      >
        <label className="flex min-w-[16rem] flex-1 flex-col gap-1 text-sm font-semibold text-text">
          Look up a receipt at ZRA by CIS invoice no
          <input value={cis} onChange={(e) => setCis(e.target.value)} placeholder="Invoice ref, e.g. IN2612-0042" className={`${CONTROL} font-normal`} />
        </label>
        <button type="submit" disabled={receipt.isPending || !cis.trim()} className="flex items-center gap-1.5 rounded-md bg-brand px-4 py-1.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60">
          {receipt.isPending ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />} Fetch Details
        </button>
        <span className="text-xs text-text-muted">Asks ZRA (/trnsSales/selectInvoice); nothing is changed.</span>
      </form>

      {/* plain wrapper: a coloured first block would be merged into the page banner */}
      <div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi label="Accepted by ZRA" value={t ? int(t.uploaded) : '–'} tone="ok" onClick={() => setStatus('uploaded')} />
          <Kpi label="Failed" value={t ? int(t.failed) : '–'} note="sent, ZRA refused" tone="bad" onClick={() => setStatus('failed')} />
          <Kpi label="Not sent" value={t ? int(t.pending) : '–'} tone="warn" onClick={() => setStatus('pending')} />
          <Kpi label="All invoices" value={t ? int(t.all) : '–'} note={t?.amountFmt ? `Total ${t.amountFmt}${currency ? ` (${currency})` : ''}` : undefined} onClick={() => setStatus('')} />
        </div>
      </div>
      {notice && (
        <p role="status" className={`text-sm ${notice.ok ? 'text-success-fg' : 'text-danger'}`}>
          {notice.text}
        </p>
      )}
      {badRange && <p className="rounded-lg border border-warning/40 bg-warning-bg/50 px-4 py-2.5 text-sm text-text">Date from cannot be later than date to.</p>}

      <DataTable
        mode="server"
        columns={columns}
        rows={badRange ? [] : list.data?.rows}
        query={query}
        onQueryChange={setQuery}
        pageInfo={list.data ? { page: list.data.page, pages: list.data.pages, filtered: list.data.filtered } : undefined}
        loading={list.isLoading}
        fetching={list.isFetching && !list.isLoading}
        error={list.error}
        onRetry={() => void list.refetch()}
        searchPlaceholder="Search invoice ref, customer ref, customer, TPIN…"
        perPageOptions={PER_PAGE}
        canClear={anyFilter}
        onClear={clearAll}
        emptyTitle="No invoices match"
        emptyText="Adjust the filters or the state tab."
        getRowId={(r, i) => `${r.id}-${i}`}
        leading={<StatusTabs label="ZRA state" tabs={TABS} value={f.status} onChange={(k) => setStatus(k as ZraSalesStatus)} />}
        filters={
          <div className="flex flex-wrap items-end gap-2">
            <input aria-label="Customer name or TPIN" placeholder="Customer name or TPIN" value={customerText} onChange={(e) => setCustomerText(e.target.value)} className={`${CONTROL} w-48`} />
            <select aria-label="Type" value={f.type} onChange={(e) => set('type')(e.target.value)} className={CONTROL}>
              <option value="">All types</option>
              {ZRA_SALES_TYPES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            <input type="date" aria-label="From" value={f.from} onChange={(e) => set('from')(e.target.value)} className={CONTROL} />
            <input type="date" aria-label="To" value={f.to} onChange={(e) => set('to')(e.target.value)} className={CONTROL} />
          </div>
        }
        actions={
          <>
            {(['csv', 'pdf'] as const).map((fmt) => (
              <button key={fmt} type="button" onClick={() => void exportFile(fmt)} disabled={busy !== null} className={BTN}>
                {busy === fmt ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />} {fmt.toUpperCase()}
              </button>
            ))}
          </>
        }
      />
      {shown && <ReceiptDialog r={shown} onClose={() => setShown(null)} />}
      {asking && <ConfirmResubmit row={asking} busy={resubmit.isPending} onYes={() => send(asking)} onNo={() => setAsking(null)} />}
    </div>
  )
}
