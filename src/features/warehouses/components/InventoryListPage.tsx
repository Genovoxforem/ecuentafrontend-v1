import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ClipboardCheck, Copy, FileSpreadsheet, FileText, Plus, Printer, Trash2 } from 'lucide-react'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import { DateRangeFilter, NO_DATE_RANGE, rangeBounds, type DateRangeValue } from '../../../shared/components/table/DateRangeFilter'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { ROUTES } from '../../../routes'
import {
  downloadInventories,
  shortDay,
  useInventories,
  useInventoryRowAction,
  useInventoryWarehouses,
  type InventoryProductOption,
  type InventoryRow,
} from '../inventoryList.data'
import { InventoryProductPicker } from './InventoryProductPicker'
import { InventoryPrintDialog } from './InventoryPrintDialog'

const CONTROL = 'h-9 rounded-md border border-input-border bg-input-bg px-3 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'
const BTN = 'inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 text-sm text-text hover:bg-surface-hover disabled:opacity-60'
const PRIMARY = 'inline-flex h-8 items-center gap-1.5 rounded-md bg-brand px-3 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60'
const PER_PAGE = [25, 50, 100]
// live app.js STATUS_TILES: status, by_status key, label, caption, tone
const TILES = [
  { status: '0', key: 'draft', label: 'Draft', note: 'not started yet', tone: 'text-text' },
  { status: '1', key: 'validated', label: 'Counting', note: 'started, not recorded', tone: 'text-warning-fg' },
  { status: '2', key: 'recorded', label: 'Recorded', note: 'stock corrected', tone: 'text-success-fg' },
  { status: '9', key: 'cancelled', label: 'Cancelled', note: '', tone: 'text-text' },
] as const
// live statusBadge: 0 secondary, 1 warning, 2 success, 9 danger
const STATUS_TONE: Record<number, string> = {
  0: 'bg-neutral-bg text-neutral-fg',
  1: 'bg-warning-bg text-warning-fg',
  2: 'bg-success-bg text-success-fg',
  9: 'bg-danger-bg text-danger-fg',
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const num = (n: number, digits?: number) => n.toLocaleString('en-US', digits === undefined ? undefined : { minimumFractionDigits: digits, maximumFractionDigits: digits })
const money = (n: number) => num(n, 2)
const signed = (n: number, text: string) => (n > 0 ? '+' : '') + text
// The live Inventories list (product/inventory/list.php#/list, product/inventory/js/app.js, newecuenta 29 Dec 2026): the
// four status tiles (a click filters), the "Inventories" card with Excel / PDF / New inventory, the filters Search /
// Warehouse / Product / Value date with Apply and Reset, and the columns Ref, Warehouse, Products, Value date, Status,
// Counted, Difference, Actions. Everything comes from product/inventory/fapi/list.php and options.php; the row actions
// (Start, Clone, Delete) post card.php as live does and were not run on the live server.
export function InventoryListPage() {
  const navigate = useNavigate()
  const confirm = useConfirm()
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: 25, q: '', sort: 't.date_creation', dir: 'desc' })
  const [search, setSearch] = useState('')
  const [applied, setApplied] = useState({ search: '', status: '', warehouse: '', product: null as InventoryProductOption | null, range: NO_DATE_RANGE as DateRangeValue })
  const [picked, setPicked] = useState<number[]>([])
  const [printing, setPrinting] = useState<InventoryRow | null>(null)
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState('')
  const action = useInventoryRowAction()
  const bounds = rangeBounds(applied.range)
  const params: Record<string, string | number> = {
    page: query.page,
    limit: query.per,
    sortfield: query.sort || 't.date_creation',
    sortorder: query.dir === 'asc' ? 'ASC' : 'DESC',
  }
  const filterParams = {
    search_all: applied.search.trim(),
    status: applied.status,
    warehouse: applied.warehouse,
    product: applied.product ? String(applied.product.id) : '',
    date_inventory_start: bounds ? iso(bounds.from) : '',
    date_inventory_end: bounds ? iso(bounds.to) : '',
  }
  for (const [k, v] of Object.entries(filterParams)) if (v !== '') params[k] = v
  const { data, isLoading, isFetching, error, refetch } = useInventories({
    page: query.page,
    limit: query.per,
    sortfield: String(params.sortfield),
    sortorder: params.sortorder as 'ASC' | 'DESC',
    ...filterParams,
  })
  const { data: warehouses = [] } = useInventoryWarehouses()
  const apply = (next: Partial<typeof applied>) => {
    setApplied((a) => ({ ...a, ...next }))
    setQuery((q) => ({ ...q, page: 1 }))
    setPicked([])
  }
  const canAdd = data?.canAdd !== false
  const canStock = data?.canStock !== false
  const canDelete = data?.canDelete !== false
  const currency = data?.currency ?? ''

  const run = async (act: 'start' | 'clone' | 'delete', r: InventoryRow) => {
    const ask = {
      start: ['Start inventory', `Start ${r.ref}? Its lines are generated from the current stock.`, 'Start', 'default'],
      clone: ['Clone inventory', `Make a new draft with the same warehouse and products as ${r.ref}?`, 'Clone', 'default'],
      delete: ['Delete inventory', `Delete the draft ${r.ref}?`, 'Delete', 'danger'],
    }[act] as [string, string, string, 'default' | 'danger']
    if (!(await confirm({ title: ask[0], message: ask[1], confirmLabel: ask[2], variant: ask[3] }))) return
    setNotice('')
    action.mutate(
      { action: act === 'start' ? 'validate' : act, id: r.id },
      {
        onSuccess: (res) => {
          if (act === 'start') navigate(`${ROUTES.inventoryDetail.replace(':id', String(r.id))}?tab=inventory`)
          else setNotice(act === 'clone' ? `Created ${res.ref}` : `${r.ref} deleted`)
        },
        onError: (e) => setNotice(e instanceof Error ? e.message : 'The action failed.'),
      },
    )
  }
  // One after the other, as live: each start reads the stock and writes many lines.
  const bulk = async (act: 'validate' | 'delete') => {
    const rows = (data?.rows ?? []).filter((r) => picked.includes(r.id))
    const verb = act === 'delete' ? 'Delete' : 'Start'
    if (!(await confirm({ title: `${verb} inventories`, message: `${verb} ${rows.length} draft(s): ${rows.map((r) => r.ref).join(', ')}?`, confirmLabel: verb, variant: act === 'delete' ? 'danger' : 'default' }))) return
    setBusy(act)
    let done = 0
    const failed: string[] = []
    for (const r of rows) {
      try {
        await action.mutateAsync({ action: act, id: r.id })
        done++
      } catch (e) {
        failed.push(`${r.ref}: ${e instanceof Error ? e.message : 'failed'}`)
      }
    }
    setBusy('')
    setPicked([])
    setNotice([done ? `${done} ${act === 'delete' ? 'deleted' : 'started'}` : '', failed.join(' · ')].filter(Boolean).join(' · '))
  }
  const exportFile = async (format: 'xlsx' | 'pdf') => {
    setBusy(format)
    try {
      await downloadInventories(params, format)
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'The file could not be made.')
    } finally {
      setBusy('')
    }
  }

  const columns = useMemo<DataColumn<InventoryRow>[]>(
    () => [
      {
        key: 'pick',
        header: <span className="sr-only">Select</span>,
        fit: true,
        cell: (r) =>
          r.status === 0 ? (
            <input
              type="checkbox"
              aria-label={`Select ${r.ref}`}
              checked={picked.includes(r.id)}
              onChange={(e) => setPicked((p) => (e.target.checked ? [...p, r.id] : p.filter((x) => x !== r.id)))}
            />
          ) : null,
      },
      {
        key: 'ref',
        header: 'Ref',
        sort: 't.ref',
        cell: (r) => (
          <div>
            <Link to={ROUTES.inventoryDetail.replace(':id', String(r.id))} className="font-semibold text-brand hover:underline">
              {r.ref}
            </Link>
            {r.title && <div className="text-xs text-text-muted">{r.title}</div>}
          </div>
        ),
      },
      {
        key: 'warehouse',
        header: 'Warehouse',
        sort: 't.fk_warehouse',
        cell: (r) =>
          r.warehouse ? (
            <Link to={ROUTES.warehouseDetail.replace(':id', String(r.warehouse.id))} className="text-brand hover:underline">
              {r.warehouse.ref}
              {r.warehouse.label ? ` · ${r.warehouse.label}` : ''}
            </Link>
          ) : (
            <span className="text-text-muted">All warehouses</span>
          ),
      },
      {
        key: 'product',
        header: 'Products',
        sort: 't.fk_product',
        cell: (r) =>
          r.product ? (
            <>
              <Link to={ROUTES.productDetail.replace(':id', String(r.product.id))} className="text-brand hover:underline">
                {r.product.ref}
              </Link>
              {r.product.label ? ` - ${r.product.label}` : ''}
            </>
          ) : r.categories.length ? (
            <span className="flex flex-wrap gap-1">
              {r.categories.map((c) => (
                <span key={c.id} className="rounded-full bg-neutral-bg px-2 py-0.5 text-xs text-neutral-fg">{c.label}</span>
              ))}
            </span>
          ) : (
            <span className="text-text-muted">All products</span>
          ),
      },
      {
        key: 'dateInventory',
        header: 'Value date',
        sort: 't.date_inventory',
        cell: (r) => (
          <div className="whitespace-nowrap">
            {shortDay(r.dateInventory)}
            {r.author && <div className="text-xs text-text-muted">{r.author}</div>}
          </div>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        sort: 't.status',
        fit: true,
        cell: (r) => <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_TONE[r.status] ?? STATUS_TONE[0]}`}>{r.statusLabel}</span>,
      },
      {
        key: 'counted',
        header: 'Counted',
        cell: (r) => {
          if (!r.lineCount) return <span className="text-text-muted">—</span>
          const p = Math.floor((r.countedCount / r.lineCount) * 100)
          return (
            <div className="min-w-24">
              <div className="whitespace-nowrap text-xs">{`${num(r.countedCount, 0)} / ${num(r.lineCount, 0)}`}</div>
              <div role="progressbar" aria-label={`Counted lines of ${r.ref}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={p} className="mt-1 h-1.5 rounded-full bg-surface-alt">
                <span className="block h-full rounded-full bg-brand" style={{ width: `${p}%` }} />
              </div>
              {r.lotCount > 0 && <div className="text-xs text-text-muted">{`${num(r.lotCount, 0)} ${r.lotCount === 1 ? 'lot' : 'lots'}`}</div>}
            </div>
          )
        },
      },
      {
        key: 'difference',
        header: 'Difference',
        num: true,
        cell: (r) => {
          if (!r.countedCount) return <span className="text-text-muted">—</span>
          if (!r.difference.lines) return <span className="text-text-muted">None</span>
          return (
            <div>
              <div>{signed(r.difference.units, num(r.difference.units))}</div>
              <div className="text-xs text-text-muted">{`${signed(r.difference.value, money(r.difference.value))} ${currency}`}</div>
            </div>
          )
        },
      },
      {
        key: 'actions',
        header: 'Actions',
        num: true,
        cell: (r) => (
          <div className="flex justify-end gap-1 whitespace-nowrap">
            {r.status === 1 && canStock && (
              <Link to={`${ROUTES.inventoryDetail.replace(':id', String(r.id))}?tab=inventory`} aria-label={`Count ${r.ref}`} className={PRIMARY}>
                Count
              </Link>
            )}
            {r.status === 0 && canStock && (
              <button type="button" aria-label={`Start ${r.ref}`} onClick={() => void run('start', r)} className={BTN}>
                Start
              </button>
            )}
            {r.lineCount > 0 && (
              <button type="button" aria-label={`Print count sheet of ${r.ref}`} onClick={() => setPrinting(r)} className={BTN}>
                <Printer size={14} />
              </button>
            )}
            {canAdd && (
              <button type="button" aria-label={`Clone ${r.ref}`} onClick={() => void run('clone', r)} className={BTN}>
                <Copy size={14} />
              </button>
            )}
            {canDelete && r.status === 0 && (
              <button type="button" aria-label={`Delete ${r.ref}`} onClick={() => void run('delete', r)} className="inline-flex h-8 items-center rounded-md border border-danger/40 px-3 text-danger hover:bg-danger/10">
                <Trash2 size={14} />
              </button>
            )}
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [picked, canAdd, canStock, canDelete, currency],
  )

  const by = data?.byStatus
  const newBtn = canAdd ? (
    <Link to={ROUTES.inventoryCreate} className={PRIMARY}>
      <Plus size={14} /> New inventory
    </Link>
  ) : null

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <p className="text-sm text-text-muted">Stock counts, adjustments and validation.</p>
      <div role="group" aria-label="Filter by status" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {TILES.map((t) => {
          const on = applied.status === t.status
          return (
            <button
              key={t.status}
              type="button"
              aria-pressed={on}
              onClick={() => apply({ status: on ? '' : t.status })}
              className={`rounded-lg border bg-surface p-3 text-left hover:bg-surface-hover ${on ? 'border-brand ring-2 ring-brand' : 'border-border'}`}
            >
              <span className="block text-xs font-medium uppercase tracking-wide text-text-muted">{t.label}</span>
              <span className={`block text-xl font-semibold ${t.tone}`}>{num(by ? by[t.key] : 0, 0)}</span>
              {t.note && <span className="block text-xs text-text-muted">{t.note}</span>}
            </button>
          )
        })}
      </div>

      <section className="flex min-h-0 flex-1 flex-col rounded-lg border border-border bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <h2 className="text-base font-semibold text-text!">Inventories</h2>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy === 'xlsx'} onClick={() => void exportFile('xlsx')} className={BTN}>
              <FileSpreadsheet size={14} /> Excel
            </button>
            <button type="button" disabled={busy === 'pdf'} onClick={() => void exportFile('pdf')} className={BTN}>
              <FileText size={14} /> PDF
            </button>
            {newBtn}
          </div>
        </div>
        <form
          role="search"
          className="flex flex-wrap items-end gap-3 bg-surface-alt px-4 py-3"
          onSubmit={(e) => {
            e.preventDefault()
            apply({ search })
          }}
        >
          <label className="flex w-64 flex-col gap-1 text-sm text-text-muted">
            Search
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Reference, label…" className={CONTROL} />
          </label>
          <label className="flex w-56 flex-col gap-1 text-sm text-text-muted">
            Warehouse
            <select value={applied.warehouse} onChange={(e) => apply({ search, warehouse: e.target.value })} className={CONTROL}>
              <option value="">All</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.ref}
                  {w.label ? ` · ${w.label}` : ''}
                </option>
              ))}
            </select>
          </label>
          <div className="flex w-72 flex-col gap-1 text-sm text-text-muted">
            <label htmlFor="fProd">Product</label>
            <InventoryProductPicker id="fProd" value={applied.product} onChange={(p) => apply({ search, product: p })} placeholder="Any product" />
          </div>
          <div className="flex flex-col gap-1 text-sm text-text-muted [&_button]:!h-9 [&_button]:!min-h-9 [&_button]:!text-sm">
            <span>Value date</span>
            <DateRangeFilter value={applied.range} onChange={(range) => apply({ search, range })} placeholder="Any date" hint="Filter on the inventory value date" />
          </div>
          <div className="flex gap-2">
            <button type="submit" className={PRIMARY}>Apply</button>
            <button
              type="button"
              onClick={() => {
                setSearch('')
                apply({ search: '', status: '', warehouse: '', product: null, range: NO_DATE_RANGE })
              }}
              className={BTN}
            >
              Reset
            </button>
          </div>
        </form>
        {notice && <p role="status" className="px-4 pt-3 text-sm text-text">{notice}</p>}
        {picked.length > 0 && (
          <div className="flex items-center gap-2 px-4 pt-3">
            <strong className="text-sm text-text">{`${picked.length} selected`}</strong>
            {canStock && (
              <button type="button" disabled={!!busy} onClick={() => void bulk('validate')} className={BTN}>
                Start selected
              </button>
            )}
            {canDelete && (
              <button type="button" disabled={!!busy} onClick={() => void bulk('delete')} className="inline-flex h-8 items-center rounded-md border border-danger/40 px-3 text-sm text-danger hover:bg-danger/10">
                Delete selected
              </button>
            )}
          </div>
        )}
        <DataTable
          mode="server"
          columns={columns}
          rows={isLoading ? undefined : data?.rows}
          loading={isLoading}
          fetching={isFetching}
          error={error}
          onRetry={() => void refetch()}
          query={query}
          onQueryChange={setQuery}
          pageInfo={data ? { page: data.page, pages: data.pages, filtered: data.total } : undefined}
          perPageOptions={PER_PAGE}
          emptyView={
            <div className="flex flex-col items-center gap-2 py-10 text-center">
              <ClipboardCheck size={32} className="text-text-muted" aria-hidden="true" />
              <p className="text-base font-medium text-text">No inventories found.</p>
              {canAdd && (
                <Link to={ROUTES.inventoryCreate} data-keep-visible className={PRIMARY}>
                  <Plus size={14} /> New inventory
                </Link>
              )}
            </div>
          }
        />
      </section>
      {printing && <InventoryPrintDialog id={printing.id} refText={printing.ref} title={printing.title} onClose={() => setPrinting(null)} />}
    </div>
  )
}
