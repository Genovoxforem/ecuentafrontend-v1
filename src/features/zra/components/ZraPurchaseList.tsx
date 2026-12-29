import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, FileInput, List, Loader2, RotateCw } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { BannerNote, InBanner } from '../../../shared/components/layout/bannerSlot'
import { StatusTabs } from '../../../shared/components/StatusTabs'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import {
  downloadPurchases,
  EMPTY_PURCHASE_FILTER,
  useResubmitPurchase,
  useZraPurchases,
  type PurchaseFilter,
  type PurchaseRow,
  type PurchaseSource,
  type PurchaseStatus,
} from '../zraPurchases.data'
import { ACWS_BTN, ACWS_CONTROL, ACWS_PRIMARY, acwsInt } from '../acwsStyles'
import { AcwsBadge, AcwsKpi } from './AcwsKpi'

// ZRA > Automatic Purchase ("ZRA Purchases", source=purchase) and ZRA > Create Asycuda Invoice ("ASYCUDA Import Invoices", source=asycuda) as the
// live pages (fourn/facture/js/zra-purchase-list.js, newecuenta 29 Dec 2026): the description, the five count cards (they open their tab), the
// Pending / Accepted (Approved) / Rejected (Cancelled) / ZRA rejected / Invoiced / All tabs, 25 a page (15 / 25 / 50 / 100), CSV / PDF, the
// search, supplier, invoice / declaration no and From / To filters, and the rows with "Create invoice" (the purchase wizard). Not built: the
// ZRA Purchases "Sync Purchases" title button (no fapi, BUG-193). Data: zraPurchases.data.ts.

const PER_PAGE = [15, 25, 50, 100]

function Lines({ main, subs }: { main: React.ReactNode; subs: string[] }) {
  return (
    <span className="block">
      {main}
      {subs.map((s, i) => (
        <span key={i} className="block text-xs text-text-muted">
          {s}
        </span>
      ))}
    </span>
  )
}

export function ZraPurchaseList({ source }: { source: PurchaseSource }) {
  const P = source === 'asycuda'
  const tabs: Array<{ key: PurchaseStatus; label: string }> = [
    { key: 'pending', label: 'Pending' },
    { key: 'accepted', label: P ? 'Approved' : 'Accepted' },
    { key: 'rejected', label: P ? 'Cancelled' : 'Rejected' },
    { key: 'zra_rejected', label: 'ZRA rejected' },
    { key: 'invoiced', label: 'Invoiced' },
    { key: '', label: 'All' },
  ]
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: 25, q: '', sort: 'date', dir: 'desc' })
  const [f, setF] = useState<PurchaseFilter>(EMPTY_PURCHASE_FILTER)
  const filter = useMemo<PurchaseFilter>(() => ({ ...f, q: query.q }), [f, query.q])
  const [seen, setSeen] = useState(filter)
  if (seen !== filter) {
    setSeen(filter)
    if (query.page !== 1) setQuery({ ...query, page: 1 })
  }
  const badRange = !!(f.from && f.to && f.from > f.to)
  const sort = useMemo(() => ({ sort: query.sort, dir: query.dir }), [query.sort, query.dir])
  const list = useZraPurchases(source, filter, query.page, query.per, sort, !badRange)
  const resubmit = useResubmitPurchase()
  const [busy, setBusy] = useState<'csv' | 'pdf' | null>(null)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 5000)
    return () => clearTimeout(t)
  }, [notice])

  const setStatus = (status: PurchaseStatus) => setF((x) => ({ ...x, status }))
  const set = (k: 'supplier' | 'decl' | 'from' | 'to') => (v: string) => setF((x) => ({ ...x, [k]: v }))
  const anyFilter = f.status !== 'pending' || f.supplier !== '' || f.decl !== '' || f.from !== '' || f.to !== ''
  const exportFile = async (format: 'csv' | 'pdf') => {
    setBusy(format)
    try {
      await downloadPurchases(source, format, filter, sort)
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Export failed' })
    } finally {
      setBusy(null)
    }
  }

  const columns: DataColumn<PurchaseRow>[] = [
    { key: 'invoice', header: P ? 'Declaration' : 'Supplier invoice', sort: 'invoice', value: (r) => r.invoice, cell: (r) => <Lines main={<b className="font-mono">{r.invoice}</b>} subs={r.invoiceSubs} /> },
    { key: 'supplier', header: 'Supplier', sort: 'supplier', value: (r) => r.supplier, cell: (r) => <Lines main={r.supplier} subs={r.supplierSubs} /> },
    { key: 'receipt', header: P ? 'Items' : 'Receipt', value: (r) => r.receipt, cell: (r) => <Lines main={r.receipt} subs={r.receiptSubs} /> },
    {
      key: 'amount',
      header: 'Amount',
      sort: 'date',
      num: true,
      value: (r) => r.amount,
      cell: (r) => (
        <span className="block whitespace-nowrap text-right">
          <b>{r.amount}</b>
          {r.amountSubs.map((s, i) => (
            <span key={i} className="block text-xs text-text-muted">
              {s}
            </span>
          ))}
        </span>
      ),
    },
    { key: 'status', header: 'Status', sort: 'status', value: (r) => r.status, cell: (r) => <Lines main={<AcwsBadge tone={r.tone}>{r.status}</AcwsBadge>} subs={r.statusSubs} /> },
    {
      key: 'action',
      header: 'Action',
      fit: true,
      value: () => '',
      cell: (r) => (
        <span className="flex flex-wrap items-center gap-1.5 whitespace-nowrap">
          {r.actions.map((a, i) =>
            a.kind === 'wizard' ? (
              <Link key={i} to={`${(a.source || source) === 'asycuda' ? ROUTES.asycudaPurchaseWizard : ROUTES.zraPurchaseWizard}?id=${encodeURIComponent(a.id)}`} className={`${ACWS_PRIMARY} py-1 text-xs`}>
                <FileInput size={12} /> {a.label}
              </Link>
            ) : a.kind === 'invoice' ? (
              <Link key={i} to={ROUTES.vendorInvoiceDetail.replace(':id', a.id)} className="text-sm font-medium text-brand hover:underline">
                {a.label || `Invoice #${a.id}`}
              </Link>
            ) : a.kind === 'resubmit' ? (
              <button
                key={i}
                type="button"
                disabled={resubmit.isPending}
                aria-busy={resubmit.isPending && resubmit.variables?.id === a.id}
                onClick={() =>
                  resubmit.mutate(
                    { source: a.source || source, id: a.id },
                    { onSuccess: (res) => setNotice({ ok: res.ok, text: res.message }) },
                  )
                }
                className={`${ACWS_BTN} py-1 text-xs`}
              >
                {resubmit.isPending && resubmit.variables?.id === a.id ? <Loader2 size={12} className="animate-spin" /> : <RotateCw size={12} />} {a.label}
              </button>
            ) : (
              <span key={i} className="text-xs text-text-muted">
                {a.label}
              </span>
            ),
          )}
        </span>
      ),
    },
  ]

  const t = list.data?.totals
  const v = (n: number | undefined) => (n == null ? '–' : acwsInt(n))
  return (
    <div data-no-stat-shrink className="flex min-h-0 flex-1 flex-col gap-4">
      <BannerNote>
        {P
          ? 'Import declarations fetched from ZRA. Create the supplier invoice of each approved declaration; the stock is received as an import.'
          : 'Supplier sales fetched from the ZRA server. Create the purchase invoice for each one; ZRA is told when it is confirmed.'}
      </BannerNote>
      <InBanner>
        {P ? (
          <Link to={ROUTES.zraImport} className={ACWS_BTN}>
            <List size={14} /> ASYCUDA items
          </Link>
        ) : (
          t && (
            <span title="Pending purchases" className="rounded bg-warning-bg px-2 py-1 text-xs font-semibold text-warning-fg">
              {acwsInt(t.pending)} pending
            </span>
          )
        )}
      </InBanner>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <AcwsKpi label="Pending" value={v(t?.pending)} tone="warn" active={f.status === 'pending'} onClick={() => setStatus('pending')} />
        <AcwsKpi label={P ? 'Approved, not invoiced' : 'Accepted by ZRA'} value={v(t?.accepted)} active={f.status === 'accepted'} onClick={() => setStatus('accepted')} />
        <AcwsKpi label={P ? 'Cancelled' : 'Rejected by ZRA'} value={v(t?.rejected)} tone="bad" active={f.status === 'rejected'} onClick={() => setStatus('rejected')} />
        <AcwsKpi label="ZRA rejected" value={v(t?.zra_rejected)} tone="bad" active={f.status === 'zra_rejected'} onClick={() => setStatus('zra_rejected')} />
        <AcwsKpi label="Invoiced" value={v(t?.invoiced)} tone="ok" active={f.status === 'invoiced'} onClick={() => setStatus('invoiced')} />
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
        searchPlaceholder={P ? 'Search task code, declaration, item, HS code…' : 'Search invoice no, supplier, TPIN, invoice ref…'}
        perPageOptions={PER_PAGE}
        canClear={anyFilter}
        onClear={() => setF(EMPTY_PURCHASE_FILTER)}
        emptyTitle={P ? 'No declarations match' : 'No purchases match'}
        emptyText={P ? 'Fetch imports from ZRA on the ASYCUDA list, or clear the filters.' : 'Click Sync Purchases to fetch the latest supplier sales from ZRA, or clear the filters.'}
        getRowId={(r) => r.key}
        leading={<StatusTabs label="Status" tabs={tabs} value={f.status} onChange={(k) => setStatus(k as PurchaseStatus)} />}
        filters={
          <div className="flex flex-wrap items-end gap-2">
            <input type="text" aria-label={P ? 'Supplier' : 'Supplier name or TPIN'} placeholder={P ? 'Supplier' : 'Supplier name or TPIN'} value={f.supplier} onChange={(e) => set('supplier')(e.target.value)} className={ACWS_CONTROL} />
            <input type="text" aria-label={P ? 'Declaration no' : 'Supplier invoice no'} placeholder={P ? 'Declaration no' : 'Supplier invoice no'} value={f.decl} onChange={(e) => set('decl')(e.target.value)} className={ACWS_CONTROL} />
            <input type="date" aria-label="From" value={f.from} onChange={(e) => set('from')(e.target.value)} className={ACWS_CONTROL} />
            <input type="date" aria-label="To" value={f.to} onChange={(e) => set('to')(e.target.value)} className={ACWS_CONTROL} />
          </div>
        }
        actions={(['csv', 'pdf'] as const).map((fmt) => (
          <button key={fmt} type="button" onClick={() => void exportFile(fmt)} disabled={busy !== null} className={ACWS_BTN}>
            {busy === fmt ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />} {fmt.toUpperCase()}
          </button>
        ))}
      />
    </div>
  )
}
