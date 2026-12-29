import { useDeferredValue, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowDown, ArrowUp, ArrowUpDown, Loader2, Pencil, Plus, SlidersHorizontal, X } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { ListPagination } from '../../../shared/components/ListPagination'
import { ROUTES } from '../../../routes'
import type { VariantAttribute } from '../../../api/products'
import { useAttributeAction, useVariantAttributeList } from '../productTools.queries'
import { LegacyLoadingCard, LegacyErrorCard } from './LegacyReportStates'

// The live list (variants/list.php, rebuilt as a workspace list, script variants/js/variants-ws-v1.js, read 28 Dec 2026): Reference, Label, Position,
// Values, Products using it, then the row actions; sorted by position; 10 / 25 / 50 / 100 per page (25 first); one search box "Search reference or label".
type SortKey = 'ref' | 'label' | 'position' | 'valueCount' | 'productCount'
const COLUMNS: { key: SortKey; label: string; num?: boolean }[] = [
  { key: 'ref', label: 'Reference' },
  { key: 'label', label: 'Label' },
  { key: 'position', label: 'Position', num: true },
  { key: 'valueCount', label: 'Values', num: true },
  { key: 'productCount', label: 'Products using it', num: true },
]
const PER_PAGE = [10, 25, 50, 100]
const inputCls = 'h-9 px-3 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30'

// Variant attributes — variants/fapi/attributes.php (list, create, move up/down;
// the card and its values are VariantAttributeDetailPage). An older backend
// falls back to scraping variants/list.php, read-only.
export function VariantAttributesPage() {
  const navigate = useNavigate()
  const { data, isLoading, isError, error, refetch } = useVariantAttributeList()
  const action = useAttributeAction()
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ ref: '', label: '' })
  const [formError, setFormError] = useState('')
  const [moving, setMoving] = useState<string | null>(null)
  const [listError, setListError] = useState('')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<{ key: SortKey; asc: boolean }>({ key: 'position', asc: true })
  const [page, setPage] = useState(1)
  const [perPage, setPerPage] = useState(25)
  const q = useDeferredValue(search.trim().toLowerCase())
  const all = useMemo(() => data?.rows ?? [], [data])
  const live = data?.source === 'api'
  const rows = useMemo(() => {
    const list = all.filter((r) => !q || r.ref.toLowerCase().includes(q) || r.label.toLowerCase().includes(q))
    const val = (r: (typeof all)[number]) => (sort.key === 'position' ? (r.position ?? 0) : r[sort.key])
    return [...list].sort((a, b) => {
      const x = val(a)
      const y = val(b)
      const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))
      return sort.asc ? c : -c
    })
  }, [all, q, sort])
  const pageRows = rows.slice((page - 1) * perPage, page * perPage)
  const sortBy = (key: SortKey) => {
    setSort((s) => ({ key, asc: s.key === key ? !s.asc : true }))
    setPage(1)
  }

  function create() {
    if (!form.ref.trim() || !form.label.trim()) {
      setFormError('Ref and label are required.')
      return
    }
    setFormError('')
    action.mutate(
      { action: 'create', ref: form.ref.trim(), label: form.label.trim() },
      {
        onSuccess: (created) => {
          const id = (created as VariantAttribute | undefined)?.id
          setForm({ ref: '', label: '' })
          setShowForm(false)
          if (id) navigate(ROUTES.productVariantAttributeDetail.replace(':id', String(id)))
        },
        onError: (e) => setFormError(e instanceof Error ? e.message : 'Could not create the attribute.'),
      },
    )
  }

  function move(id: string, direction: 'up' | 'down') {
    setListError('')
    setMoving(`${id}-${direction}`)
    action.mutate(
      { action: 'move', id: Number(id), direction },
      {
        onError: (e) => setListError(e instanceof Error ? e.message : 'Could not move the attribute.'),
        onSettled: () => setMoving(null),
      },
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
            <SlidersHorizontal size={20} className="text-brand" /> Variant attributes for products
          </h2>
          <p className="mt-0.5 text-sm text-text-muted">Attributes such as Color or Size and their values, used to build product variants.</p>
        </div>
        {data?.canCreate && (
          <button type="button" onClick={() => setShowForm((v) => !v)} className="inline-flex items-center gap-1.5 rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover">
            {showForm ? <X size={14} /> : <Plus size={14} />} {showForm ? 'Close' : 'New attribute'}
          </button>
        )}
      </div>

      {showForm && (
        <Card className="!h-auto">
          {formError && <p className="mb-3 text-sm font-medium text-danger">{formError}</p>}
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-xs text-text-faint mb-1">
                Ref <span className="text-danger">*</span>
              </label>
              <input value={form.ref} onChange={(e) => setForm({ ...form, ref: e.target.value })} className={inputCls} placeholder="e.g. SIZE" />
            </div>
            <div>
              <label className="block text-xs text-text-faint mb-1">
                Label <span className="text-danger">*</span>
              </label>
              <input value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} className={inputCls} placeholder="e.g. Size" />
            </div>
            <button type="button" onClick={create} disabled={action.isPending} className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60">
              Save
            </button>
          </div>
          <p className="mt-2 text-xs text-text-faint">The ref is stored upper-cased, with characters that cannot go in a file name replaced.</p>
        </Card>
      )}

      {listError && <p className="text-sm font-medium text-danger">{listError}</p>}
      {isError && <LegacyErrorCard title="Couldn't load variant attributes" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />}
      {isLoading && <LegacyLoadingCard label="Loading variant attributes…" />}

      {data && (
        <Card className="!p-0 !h-auto overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Search reference or label"
              aria-label="Search reference or label"
              className={`${inputCls} min-w-64 flex-1`}
            />
            <button
              type="button"
              onClick={() => {
                setSearch('')
                setPage(1)
              }}
              className="inline-flex h-9 items-center gap-1 rounded-md border border-border px-3 text-sm text-text hover:bg-surface-hover"
            >
              <X size={14} /> Clear
            </button>
            <select
              value={perPage}
              onChange={(e) => {
                setPerPage(Number(e.target.value))
                setPage(1)
              }}
              aria-label="Rows per page"
              className={`${inputCls} ml-auto`}
            >
              {PER_PAGE.map((n) => (
                <option key={n} value={n}>
                  {n} / page
                </option>
              ))}
            </select>
          </div>
          {rows.length === 0 ? (
            <div className="px-3 py-10 text-center">
              <div className="text-2xl" aria-hidden>
                🎨
              </div>
              <p className="mt-1 font-semibold text-text!">No product attributes</p>
              <p className="text-sm text-text-muted">{data.canCreate ? 'Clear the search, or create one (e.g. Color, Size) with “New attribute”.' : 'Clear the search to see all attributes.'}</p>
            </div>
          ) : (
            <div className="overflow-auto max-h-[70vh]">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10">
                  <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border bg-surface">
                    {COLUMNS.map((col) => (
                      <th key={col.key} className={`font-medium px-3 py-2.5 whitespace-nowrap ${col.num ? 'text-right' : ''}`}>
                        <button type="button" aria-label={`Sort by ${col.label}`} onClick={() => sortBy(col.key)} className={`inline-flex items-center gap-1 uppercase hover:text-text ${col.num ? 'flex-row-reverse' : ''}`}>
                          {col.label}
                          {sort.key === col.key ? sort.asc ? <ArrowUp size={12} /> : <ArrowDown size={12} /> : <ArrowUpDown size={12} className="opacity-50" />}
                        </button>
                      </th>
                    ))}
                    <th className="px-3 py-2.5">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((row) => {
                    const i = all.indexOf(row)
                    return (
                      <tr key={row.id ?? row.ref} className="border-b border-border hover:bg-surface-hover">
                        <td className="px-3 py-2.5">
                          {row.id ? (
                            <Link to={ROUTES.productVariantAttributeDetail.replace(':id', row.id)} className="text-brand hover:underline font-semibold">
                              {row.ref}
                            </Link>
                          ) : (
                            row.ref
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-text!">{row.label}</td>
                        <td className="px-3 py-2.5 text-text-muted text-right tabular-nums">{row.position ?? ''}</td>
                        <td className="px-3 py-2.5 text-text-muted text-right tabular-nums">{row.valueCount}</td>
                        <td className="px-3 py-2.5 text-text-muted text-right tabular-nums">{row.productCount}</td>
                        <td className="px-3 py-2.5">
                          <span className="flex justify-end gap-1">
                            {row.id && (
                              <Link to={ROUTES.productVariantAttributeDetail.replace(':id', row.id)} aria-label={`${data.canCreate ? 'Edit' : 'View'} ${row.label || row.ref}`} className="flex h-6 w-6 items-center justify-center rounded text-text-muted hover:bg-surface-hover hover:text-brand">
                                <Pencil size={13} />
                              </Link>
                            )}
                            {live &&
                              row.id &&
                              (['up', 'down'] as const).map((dir) => {
                                const Icon = dir === 'up' ? ArrowUp : ArrowDown
                                const edge = dir === 'up' ? i === 0 : i === all.length - 1
                                return (
                                  <button
                                    key={dir}
                                    type="button"
                                    onClick={() => move(row.id!, dir)}
                                    disabled={edge || moving !== null}
                                    aria-label={`Move ${row.label || row.ref} ${dir}`}
                                    className="flex h-6 w-6 items-center justify-center rounded text-text-muted hover:bg-surface-hover hover:text-brand disabled:opacity-30"
                                  >
                                    {moving === `${row.id}-${dir}` ? <Loader2 size={13} className="animate-spin" /> : <Icon size={13} />}
                                  </button>
                                )
                              })}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          {rows.length > 0 && <ListPagination page={page} perPage={perPage} total={rows.length} onPageChange={setPage} nested />}
        </Card>
      )}
    </div>
  )
}
