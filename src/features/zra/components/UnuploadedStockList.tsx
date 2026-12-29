import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, List, Loader2, Upload } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { ROUTES } from '../../../routes'
import { BannerNote, InBanner } from '../../../shared/components/layout/bannerSlot'
import { StatusTabs } from '../../../shared/components/StatusTabs'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import { useWarehousePickerOptions } from '../../warehouses/warehouseExtras.queries'
import {
  downloadMovements,
  EMPTY_MOVEMENT_FILTER,
  MOVEMENT_TYPES,
  uploadOneMovement,
  useZraMovements,
  type MovementFilter,
  type MovementRow,
  type MovementStatus,
} from '../zraMovements.data'
import { ACWS_BTN, ACWS_CONTROL, ACWS_PRIMARY, acwsInt } from '../acwsStyles'
import { AcwsBadge, AcwsKpi } from './AcwsKpi'
import { ZraUploadRunner, type RunnerItem } from './ZraUploadRunner'

// ZRA > Unuploaded Stock List as the live "Stock Movements — ZRA Upload" page (product/stock/js/zra-movement-list.js, newecuenta 29 Dec 2026):
// the one-line description, "All stock movements" in the banner, the Not uploaded / ZRA rejected / Uploaded cards (they open their tab), the
// Not uploaded / ZRA rejected / Uploaded / All tabs (Not uploaded first), warehouse and movement-type selects, 25 a page (15 / 25 / 50 / 100 /
// 200), "Upload selected (N)", CSV / PDF, the search, inventory code, user login and From / To filters, and the rows Movement / Product /
// Warehouse / user / Type / Qty / ZRA status with Upload or Retry. Uploads go one movement at a time (ZraUploadRunner). Data: zraMovements.data.ts.

const TABS: Array<{ key: MovementStatus; label: string }> = [
  { key: 'pending', label: 'Not uploaded' },
  { key: 'failed', label: 'ZRA rejected' },
  { key: 'uploaded', label: 'Uploaded' },
  { key: '', label: 'All' },
]
const PER_PAGE = [15, 25, 50, 100, 200]

function Lines({ main, subs, mono }: { main: React.ReactNode; subs: string[]; mono?: boolean }) {
  return (
    <span className="block">
      {main}
      {subs.map((s, i) => (
        <span key={i} className={`block text-xs text-text-muted ${mono ? 'font-mono' : ''}`}>
          {s}
        </span>
      ))}
    </span>
  )
}

export function UnuploadedStockList() {
  const queryClient = useQueryClient()
  const warehouses = useWarehousePickerOptions()
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: 25, q: '', sort: 'date', dir: 'desc' })
  const [f, setF] = useState<MovementFilter>(EMPTY_MOVEMENT_FILTER)
  const filter = useMemo<MovementFilter>(() => ({ ...f, q: query.q }), [f, query.q])
  const [seen, setSeen] = useState(filter)
  if (seen !== filter) {
    setSeen(filter)
    if (query.page !== 1) setQuery({ ...query, page: 1 })
  }
  const badRange = !!(f.from && f.to && f.from > f.to)
  const sort = useMemo(() => ({ sort: query.sort, dir: query.dir }), [query.sort, query.dir])
  const list = useZraMovements(filter, query.page, query.per, sort, !badRange)
  const canSend = list.data?.canSend === true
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

  const setStatus = (status: MovementStatus) => setF((x) => ({ ...x, status }))
  const set = (k: 'warehouse' | 'mtype' | 'inventorycode' | 'user' | 'from' | 'to') => (v: string) => setF((x) => ({ ...x, [k]: v }))
  const anyFilter = f.status !== 'pending' || f.warehouse !== '' || f.mtype !== '' || f.inventorycode !== '' || f.user !== '' || f.from !== '' || f.to !== ''
  const rows = useMemo(() => list.data?.rows ?? [], [list.data])
  const label = (r: MovementRow) => `Movement #${r.id}${r.product ? ` · ${r.product}` : ''}`
  const sendable = rows.filter((r) => r.selectable && r.id)
  const allOnPage = sendable.length > 0 && sendable.every((r) => sel[r.id])
  const toggle = (r: MovementRow, on: boolean) =>
    setSel((s) => {
      const n = { ...s }
      if (on) n[r.id] = label(r)
      else delete n[r.id]
      return n
    })
  const count = Object.keys(sel).length
  const send = useCallback((it: RunnerItem) => uploadOneMovement(it.id), [])
  const finish = useCallback(
    (r: { ok: number; failed: number }) => {
      setRun(null)
      setSel({})
      setNotice({ ok: r.failed === 0, text: `${r.ok} uploaded, ${r.failed} failed` })
      void queryClient.invalidateQueries({ queryKey: ['zra'] })
    },
    [queryClient],
  )
  const exportFile = async (format: 'csv' | 'pdf') => {
    setBusy(format)
    try {
      await downloadMovements(format, filter, sort)
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Export failed' })
    } finally {
      setBusy(null)
    }
  }

  const columns = useMemo<DataColumn<MovementRow>[]>(() => {
    const cols: DataColumn<MovementRow>[] = []
    if (canSend)
      cols.push({
        key: 'sel',
        header: (
          <input
            type="checkbox"
            aria-label="Select all movements on this page"
            checked={allOnPage}
            disabled={sendable.length === 0}
            onChange={(e) => {
              const on = e.target.checked
              setSel((s) => {
                const n = { ...s }
                for (const r of sendable) {
                  if (on) n[r.id] = label(r)
                  else delete n[r.id]
                }
                return n
              })
            }}
          />
        ),
        fit: true,
        value: () => '',
        cell: (r) => (r.selectable ? <input type="checkbox" aria-label={`Select movement ${r.id}`} checked={!!sel[r.id]} onChange={(e) => toggle(r, e.target.checked)} /> : null),
      })
    cols.push(
      {
        key: 'ref',
        header: 'Movement',
        sort: 'date',
        value: (r) => r.ref,
        cell: (r) => <Lines main={<b className="font-mono">{r.ref}</b>} subs={r.date ? [r.date] : []} />,
      },
      {
        key: 'product',
        header: 'Product',
        sort: 'product',
        value: (r) => r.product,
        cell: (r) => (
          <Lines
            main={
              r.productId ? (
                <Link to={`${ROUTES.stockMovementsList}?product=${r.productId}`} className="font-semibold text-brand hover:underline">
                  {r.product}
                </Link>
              ) : (
                r.product
              )
            }
            subs={r.productLabel ? [r.productLabel] : []}
          />
        ),
      },
      {
        key: 'warehouse',
        header: 'Warehouse / user',
        sort: 'warehouse',
        value: (r) => r.warehouse,
        cell: (r) => (
          <Lines
            main={
              r.warehouseId ? (
                <Link to={ROUTES.warehouseDetail.replace(':id', r.warehouseId)} className="text-brand hover:underline">
                  {r.warehouse}
                </Link>
              ) : (
                r.warehouse
              )
            }
            subs={r.user ? [r.user] : []}
          />
        ),
      },
      {
        key: 'type',
        header: 'Type',
        sort: 'type',
        value: (r) => r.type,
        cell: (r) => <Lines main={<AcwsBadge tone={r.typeTone}>{r.type}</AcwsBadge>} subs={r.typeSubs} />,
      },
      {
        key: 'qty',
        header: 'Qty',
        sort: 'qty',
        num: true,
        value: (r) => r.qty,
        cell: (r) => (
          <span className="block whitespace-nowrap text-right">
            <b>{r.qty}</b>
            {r.qtySub && <span className="block text-xs text-text-muted">{r.qtySub}</span>}
          </span>
        ),
      },
      {
        key: 'status',
        header: 'ZRA status',
        value: (r) => r.status,
        cell: (r) => <Lines main={<AcwsBadge tone={r.tone}>{r.status}</AcwsBadge>} subs={r.statusSubs} />,
      },
      {
        key: 'actions',
        header: <span className="sr-only">Actions</span>,
        fit: true,
        value: () => '',
        cell: (r) => (
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            {r.sendLabel && canSend ? (
              <button type="button" onClick={() => setRun([{ id: r.id, label: `Movement #${r.id}` }])} aria-label={`${r.sendLabel} movement ${r.id} to ZRA`} className={`${ACWS_PRIMARY} py-1 text-xs`}>
                <Upload size={12} /> {r.sendLabel}
              </button>
            ) : (
              r.blocked && (
                <AcwsBadge tone="neutral" title={r.blockedTitle || undefined}>
                  {r.blocked}
                </AcwsBadge>
              )
            )}
          </span>
        ),
      },
    )
    return cols
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, allOnPage, rows, canSend])

  const t = list.data?.totals
  return (
    <div data-no-stat-shrink className="flex min-h-0 flex-1 flex-col gap-4">
      <BannerNote>Stock movements not yet reported to ZRA. Select them and upload; each one is sent on its own and the ZRA answer is shown.</BannerNote>
      <InBanner>
        <Link to={ROUTES.stockMovementsList} className={ACWS_BTN}>
          <List size={14} /> All stock movements
        </Link>
      </InBanner>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <AcwsKpi label="Not uploaded" value={t ? acwsInt(t.pending) : '–'} note="waiting for ZRA" tone="warn" active={f.status === 'pending'} onClick={() => setStatus('pending')} />
        <AcwsKpi label="ZRA rejected" value={t ? acwsInt(t.failed) : '–'} note="retry after fixing" tone="bad" active={f.status === 'failed'} onClick={() => setStatus('failed')} />
        <AcwsKpi label="Uploaded" value={t ? acwsInt(t.uploaded) : '–'} note="accepted by ZRA" tone="ok" active={f.status === 'uploaded'} onClick={() => setStatus('uploaded')} />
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
        searchPlaceholder="Search product, label, lot, inventory code, movement #…"
        perPageOptions={PER_PAGE}
        canClear={anyFilter}
        onClear={() => setF(EMPTY_MOVEMENT_FILTER)}
        emptyTitle="Nothing here"
        emptyText="No stock movement matches this tab and the filters."
        getRowId={(r, i) => `${r.id}-${i}`}
        leading={<StatusTabs label="ZRA state" tabs={TABS} value={f.status} onChange={(k) => setStatus(k as MovementStatus)} />}
        filters={
          <div className="flex flex-wrap items-end gap-2">
            <select aria-label="All warehouses" value={f.warehouse} onChange={(e) => set('warehouse')(e.target.value)} className={ACWS_CONTROL}>
              <option value="">All warehouses</option>
              {(warehouses.data ?? []).map((w) => (
                <option key={w.id} value={String(w.id)}>
                  {`${w.ref || w.label} — ${w.label || w.ref}`}
                </option>
              ))}
            </select>
            <select aria-label="All movement types" value={f.mtype} onChange={(e) => set('mtype')(e.target.value)} className={ACWS_CONTROL}>
              <option value="">All movement types</option>
              {MOVEMENT_TYPES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            <input type="text" aria-label="Inventory code" placeholder="Inventory code" value={f.inventorycode} onChange={(e) => set('inventorycode')(e.target.value)} className={ACWS_CONTROL} />
            <input type="text" aria-label="User login" placeholder="User login" value={f.user} onChange={(e) => set('user')(e.target.value)} className={ACWS_CONTROL} />
            <input type="date" aria-label="From" value={f.from} onChange={(e) => set('from')(e.target.value)} className={ACWS_CONTROL} />
            <input type="date" aria-label="To" value={f.to} onChange={(e) => set('to')(e.target.value)} className={ACWS_CONTROL} />
          </div>
        }
        actions={
          <>
            {canSend && (
              <button type="button" disabled={count === 0} onClick={() => setRun(Object.entries(sel).map(([id, l]) => ({ id, label: l })))} className={ACWS_PRIMARY}>
                <Upload size={13} /> Upload selected ({count})
              </button>
            )}
            {(['csv', 'pdf'] as const).map((fmt) => (
              <button key={fmt} type="button" onClick={() => void exportFile(fmt)} disabled={busy !== null} className={ACWS_BTN}>
                {busy === fmt ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />} {fmt.toUpperCase()}
              </button>
            ))}
          </>
        }
      />
      {run && <ZraUploadRunner title={`Uploading ${run.length} movement${run.length > 1 ? 's' : ''} to ZRA`} items={run} send={send} onDone={finish} />}
    </div>
  )
}
