import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Download, List, Loader2, Pencil, Upload } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { ROUTES } from '../../../routes'
import { BannerNote, InBanner } from '../../../shared/components/layout/bannerSlot'
import { StatusTabs } from '../../../shared/components/StatusTabs'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import { useCategories } from '../../customers/categories.queries'
import {
  downloadUnuploaded,
  EMPTY_UNUPLOADED_FILTER,
  uploadOneProduct,
  useUnuploadedProducts,
  type UnuploadedFilter,
  type UnuploadedRow,
  type UnuploadedStatus,
} from '../unuploadedProducts.data'
import { ACWS_BTN as BTN, ACWS_CONTROL as CONTROL, ACWS_PRIMARY as PRIMARY, acwsInt as int } from '../acwsStyles'
import { AcwsBadge, AcwsKpi as Kpi } from './AcwsKpi'
import { ZraUploadRunner, type RunnerItem } from './ZraUploadRunner'

// ZRA > Un-Upload Products as the live page (product/unuploadedproducts.php + product/js/unuploaded-products.js, newecuenta 29 Dec 2026): the
// one-line description, "All products" in the banner, the four count cards (they open their tab), the All to upload / Not uploaded / ZRA refused /
// Missing data tabs, Products & services and category selects, 25 a page (15 / 25 / 50 / 100 / 200), "Upload selected (N)", CSV / PDF, the search
// and Created from / to filters, and the rows Product / Type / class / Units / origin / Tax codes / Price / Created / ZRA status with Upload or
// Retry and Edit. Uploads go one product at a time (ZraUploadRunner). Data: unuploadedProducts.data.ts.

const TABS: Array<{ key: UnuploadedStatus; label: string }> = [
  { key: '', label: 'All to upload' },
  { key: 'never', label: 'Not uploaded' },
  { key: 'failed', label: 'ZRA refused' },
  { key: 'incomplete', label: 'Missing data' },
]
const PER_PAGE = [15, 25, 50, 100, 200]

export function UnuploadProductsList() {
  const queryClient = useQueryClient()
  const categories = useCategories(0)
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: 25, q: '', sort: 'datec', dir: 'desc' })
  const [f, setF] = useState<UnuploadedFilter>(EMPTY_UNUPLOADED_FILTER)
  const filter = useMemo<UnuploadedFilter>(() => ({ ...f, q: query.q }), [f, query.q])
  const [seen, setSeen] = useState(filter)
  if (seen !== filter) {
    setSeen(filter)
    if (query.page !== 1) setQuery({ ...query, page: 1 })
  }
  const badRange = !!(f.from && f.to && f.from > f.to)
  const sort = useMemo(() => ({ sort: query.sort, dir: query.dir }), [query.sort, query.dir])
  const list = useUnuploadedProducts(filter, query.page, query.per, sort, !badRange)
  // selection survives paging until an upload (live: sel)
  const [sel, setSel] = useState<Record<string, string>>({})
  const [run, setRun] = useState<RunnerItem[] | null>(null)
  const [busy, setBusy] = useState<'csv' | 'pdf' | null>(null)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 5000)
    return () => clearTimeout(t)
  }, [notice])

  const setStatus = (status: UnuploadedStatus) => setF((x) => ({ ...x, status }))
  const set = (k: 'ptype' | 'category' | 'from' | 'to') => (v: string) => setF((x) => ({ ...x, [k]: v }))
  const anyFilter = f.status !== '' || f.ptype !== '' || f.category !== '' || f.from !== '' || f.to !== ''
  const rows = useMemo(() => list.data?.rows ?? [], [list.data])
  const sendable = rows.filter((r) => r.id)
  const allOnPage = sendable.length > 0 && sendable.every((r) => sel[r.id])
  const toggle = (r: UnuploadedRow, on: boolean) =>
    setSel((s) => {
      const n = { ...s }
      if (on) n[r.id] = r.ref || `#${r.id}`
      else delete n[r.id]
      return n
    })
  const count = Object.keys(sel).length
  const send = useCallback((it: RunnerItem) => uploadOneProduct(it.id), [])
  const finish = useCallback(
    (r: { ok: number; failed: number }) => {
      setRun(null)
      setSel({})
      setNotice({ ok: r.failed === 0, text: `${r.ok} uploaded, ${r.failed} failed` })
      void queryClient.invalidateQueries({ queryKey: ['zra'] })
      void queryClient.invalidateQueries({ queryKey: ['products'] })
    },
    [queryClient],
  )
  const exportFile = async (format: 'csv' | 'pdf') => {
    setBusy(format)
    try {
      await downloadUnuploaded(format, filter, sort)
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Export failed' })
    } finally {
      setBusy(null)
    }
  }

  const categoryOptions = useMemo(() => [...(categories.data?.items ?? [])].sort((a, b) => a.label.localeCompare(b.label)), [categories.data])

  const columns = useMemo<DataColumn<UnuploadedRow>[]>(
    () => [
      {
        key: 'sel',
        header: (
          <input
            type="checkbox"
            aria-label="Select all products on this page"
            checked={allOnPage}
            onChange={(e) => {
              const on = e.target.checked
              setSel((s) => {
                const n = { ...s }
                for (const r of sendable) {
                  if (on) n[r.id] = r.ref || `#${r.id}`
                  else delete n[r.id]
                }
                return n
              })
            }}
          />
        ),
        fit: true,
        value: () => '',
        cell: (r) => <input type="checkbox" aria-label={`Select ${r.ref}`} checked={!!sel[r.id]} onChange={(e) => toggle(r, e.target.checked)} />,
      },
      {
        key: 'ref',
        header: 'Product',
        sort: 'ref',
        value: (r) => r.ref,
        cell: (r) => (
          <span className="block">
            <Link to={ROUTES.productDetail.replace(':id', r.id)} className="font-semibold text-brand hover:underline">
              {r.ref}
            </Link>
            {r.label && <span className="block text-xs text-text-muted">{r.label}</span>}
          </span>
        ),
      },
      {
        key: 'kind',
        header: 'Type / class',
        value: (r) => `${r.kind} ${r.kindSub}`,
        cell: (r) => (
          <span className="block whitespace-nowrap">
            {r.kind}
            {r.kindSub && <span className="block font-mono text-xs text-text-muted">{r.kindSub}</span>}
          </span>
        ),
      },
      {
        key: 'units',
        header: 'Units / origin',
        value: (r) => `${r.units} ${r.unitsSub}`,
        cell: (r) => (
          <span className="block whitespace-nowrap">
            {r.units}
            {r.unitsSub && <span className="block text-xs text-text-muted">{r.unitsSub}</span>}
          </span>
        ),
      },
      {
        key: 'tax',
        header: 'Tax codes',
        value: (r) => r.tax.join(' '),
        cell: (r) =>
          r.tax.length ? (
            <span className="flex flex-wrap gap-1">
              {r.tax.map((t) => (
                <span key={t} className="rounded bg-info-bg px-1.5 py-0.5 text-xs font-semibold text-info-fg">
                  {t}
                </span>
              ))}
            </span>
          ) : (
            <span className="text-text-faint">—</span>
          ),
      },
      {
        key: 'price',
        header: 'Price',
        sort: 'price',
        num: true,
        value: (r) => r.price,
        cell: (r) => (
          <span className="block whitespace-nowrap text-right">
            {r.price}
            {r.priceSub && <span className="block text-xs text-text-muted">{r.priceSub}</span>}
          </span>
        ),
      },
      { key: 'date', header: 'Created', sort: 'datec', className: 'whitespace-nowrap' },
      {
        key: 'status',
        header: 'ZRA status',
        value: (r) => r.status,
        cell: (r) => (
          <span className="block max-w-sm">
            <AcwsBadge tone={r.tone}>{r.status}</AcwsBadge>
            {r.notes.map((n, i) => (
              <span key={i} className={`mt-0.5 flex items-start gap-1 text-xs ${n.warn ? 'text-danger' : 'text-text-muted'}`}>
                {n.warn && <AlertTriangle size={12} className="mt-0.5 shrink-0" />}
                {n.text}
              </span>
            ))}
          </span>
        ),
      },
      {
        key: 'actions',
        header: <span className="sr-only">Actions</span>,
        fit: true,
        value: () => '',
        cell: (r) => (
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            {r.sendLabel && (
              <button type="button" onClick={() => setRun([{ id: r.id, label: r.ref || `#${r.id}` }])} aria-label={`${r.sendLabel} ${r.ref} to ZRA`} className={`${PRIMARY} py-1 text-xs`}>
                <Upload size={12} /> {r.sendLabel}
              </button>
            )}
            <Link to={ROUTES.productEdit.replace(':id', r.id)} aria-label={`Edit ${r.ref}`} className="rounded-md p-1.5 text-brand hover:bg-surface-hover">
              <Pencil size={13} />
            </Link>
          </span>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sel, allOnPage, rows],
  )

  const t = list.data?.totals
  return (
    <div data-no-stat-shrink className="flex min-h-0 flex-1 flex-col gap-4">
      <BannerNote>Products and services ZRA has not accepted yet. Fix missing data, then upload — each item is sent on its own and the ZRA answer is shown.</BannerNote>
      <InBanner>
        <Link to={ROUTES.productList} className={BTN}>
          <List size={14} /> All products
        </Link>
      </InBanner>
      <div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi label="To upload" value={t ? int(t.all) : '–'} note="not accepted by ZRA" active={f.status === ''} onClick={() => setStatus('')} />
          <Kpi label="Not uploaded" value={t ? int(t.never) : '–'} note="never sent" tone="warn" active={f.status === 'never'} onClick={() => setStatus('never')} />
          <Kpi label="ZRA refused" value={t ? int(t.failed) : '–'} note="fix and retry" tone="bad" active={f.status === 'failed'} onClick={() => setStatus('failed')} />
          <Kpi label="Missing data" value={t ? int(t.incomplete) : '–'} note="class, unit, VAT or country" tone="bad" active={f.status === 'incomplete'} onClick={() => setStatus('incomplete')} />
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
        searchPlaceholder="Search ref, label, barcode, ZRA code, class…"
        perPageOptions={PER_PAGE}
        canClear={anyFilter}
        onClear={() => setF(EMPTY_UNUPLOADED_FILTER)}
        emptyTitle="All products uploaded"
        emptyText="Every product in this view is accepted by ZRA."
        getRowId={(r, i) => `${r.id}-${i}`}
        leading={<StatusTabs label="ZRA state" tabs={TABS} value={f.status} onChange={(k) => setStatus(k as UnuploadedStatus)} />}
        filters={
          <div className="flex flex-wrap items-end gap-2">
            <select aria-label="Products & services" value={f.ptype} onChange={(e) => set('ptype')(e.target.value)} className={CONTROL}>
              <option value="">Products &amp; services</option>
              <option value="0">Products</option>
              <option value="1">Services</option>
            </select>
            <select aria-label="All categories" value={f.category} onChange={(e) => set('category')(e.target.value)} className={CONTROL}>
              <option value="">All categories</option>
              {categoryOptions.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.label}
                </option>
              ))}
            </select>
            <input type="date" aria-label="Created from" value={f.from} onChange={(e) => set('from')(e.target.value)} className={CONTROL} />
            <input type="date" aria-label="Created to" value={f.to} onChange={(e) => set('to')(e.target.value)} className={CONTROL} />
          </div>
        }
        actions={
          <>
            <button type="button" disabled={count === 0} onClick={() => setRun(Object.entries(sel).map(([id, label]) => ({ id, label })))} className={PRIMARY}>
              <Upload size={13} /> Upload selected ({count})
            </button>
            {(['csv', 'pdf'] as const).map((fmt) => (
              <button key={fmt} type="button" onClick={() => void exportFile(fmt)} disabled={busy !== null} className={BTN}>
                {busy === fmt ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />} {fmt.toUpperCase()}
              </button>
            ))}
          </>
        }
      />
      {run && <ZraUploadRunner title={`Uploading ${run.length} product${run.length > 1 ? 's' : ''} to ZRA`} items={run} send={send} onDone={finish} />}
    </div>
  )
}
