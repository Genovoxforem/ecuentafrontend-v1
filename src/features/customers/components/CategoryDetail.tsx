import { useDeferredValue, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight, ExternalLink, Info, Link2, Loader2, Network, Pencil, Plus, Unlink } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { ROUTES } from '../../../routes'
import { useProductRows } from '../../products/products.queries'
import { colorOf, fetchCategoryCandidates, fetchCategoryDetail, useCategoryMembership, type CategoryLinkedItem, type CategoryRow, type CategoryType } from '../categories.queries'

const PAGE_SIZE = 10
const inputCls = 'h-8 rounded-md border border-input-border bg-input-bg px-3 text-xs text-text outline-none focus:ring-2 focus:ring-brand/30'
const primaryBtn = 'inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-hover disabled:opacity-60'
const secondaryBtn = 'inline-flex items-center gap-1.5 rounded-md border border-input-border bg-input-bg px-3 py-1.5 text-xs font-medium text-text hover:bg-surface-hover disabled:opacity-50'
const sectionCls = 'flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-text-muted'

export const Dot = ({ color, size = 12 }: { color: string; size?: number }) => <span className="inline-block shrink-0 rounded-full" style={{ width: size, height: size, backgroundColor: color }} />

// "2026-09-21 06:49:08" -> "09/21/2026", the date as the classic panel writes it.
const createdOn = (v: string) => v.slice(0, 10).replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$2/$3/$1')

function Meta({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-0.5 text-sm">
      <dt className="text-text-muted">{label}</dt>
      <dd className="text-right text-text!">{children}</dd>
    </div>
  )
}

// The classic "+ Link" box: the first matches show as soon as it opens, the ones already in the tag are marked "Linked".
function LinkPicker({ type, tagId, noun }: { type: CategoryType; tagId: number; noun: string }) {
  const [term, setTerm] = useState('')
  const [error, setError] = useState('')
  const deferred = useDeferredValue(term.trim())
  const { assign } = useCategoryMembership(type)
  const found = useQuery({ queryKey: ['categories', type, 'candidates', tagId, deferred], queryFn: () => fetchCategoryCandidates(type, tagId, deferred), staleTime: 1000 * 15, retry: false })

  return (
    <div className="rounded-md border border-border p-2">
      <input type="search" autoFocus value={term} onChange={(e) => setTerm(e.target.value)} placeholder={`Search ${noun} to link`} aria-label="Search items to link" className={inputCls + ' mb-2 w-full'} />
      {error && <p role="alert" className="mb-1 text-xs text-danger">{error}</p>}
      <ul className="max-h-60 divide-y divide-border overflow-y-auto text-sm">
        {found.isLoading ? (
          <li className="px-2 py-1.5 text-xs text-text-faint">Searching…</li>
        ) : found.isError ? (
          <li className="px-2 py-1.5 text-xs text-danger">The search failed.</li>
        ) : !found.data?.length ? (
          <li className="px-2 py-1.5 text-xs text-text-faint">No match</li>
        ) : (
          found.data.map((c) => (
            <li key={c.id} className="flex items-center gap-2 px-2 py-1.5">
              <span className="truncate text-text!">
                {c.ref} {c.label && c.label !== c.ref && <span className="text-text-muted">{c.label}</span>}
              </span>
              {c.linked ? (
                <span className="ml-auto rounded bg-success/15 px-2 py-0.5 text-xs text-success">Linked</span>
              ) : (
                <button
                  type="button"
                  disabled={assign.isPending}
                  onClick={() => {
                    setError('')
                    assign.mutate({ tagId, objectId: c.id }, { onError: (e) => setError(e instanceof Error ? e.message : 'Could not link it.') })
                  }}
                  className={primaryBtn + ' ml-auto !py-1'}
                >
                  <Plus size={12} /> Link
                </button>
              )}
            </li>
          ))
        )}
      </ul>
    </div>
  )
}

// The right-hand card of the classic tags page: parent path, sub-categories and the linked records.
export function CategoryDetail({
  type,
  noun,
  row,
  ancestors,
  subs,
  descendants,
  totalLinked,
  childCount,
  onSelect,
  onAddSub,
  onModify,
}: {
  type: CategoryType
  /** "products", "customers"… */
  noun: string
  row: CategoryRow
  ancestors: CategoryRow[]
  subs: CategoryRow[]
  descendants: number
  /** linked records of this tag and every tag under it */
  totalLinked: number
  childCount: (id: number) => number
  onSelect: (id: number) => void
  onAddSub: (parentId: number) => void
  onModify: (row: CategoryRow) => void
}) {
  const confirm = useConfirm()
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(0)
  const [picking, setPicking] = useState(false)
  const [removing, setRemoving] = useState(0)
  const [error, setError] = useState('')
  const { unassign } = useCategoryMembership(type)
  const detail = useQuery({ queryKey: ['categories', type, 'objects', row.id], queryFn: () => fetchCategoryDetail(type, row.id), retry: false })
  const products = useProductRows(type === 0 && !!detail.data?.objects.length)
  const prices = new Map((products.data?.rows ?? []).map((p) => [p.id, p.priceInclTax]))

  const objects = detail.data?.objects ?? []
  const canWrite = !!detail.data?.canWrite
  const needle = filter.trim().toLowerCase()
  const matches = needle ? objects.filter((o) => `${o.ref} ${o.label}`.toLowerCase().includes(needle)) : objects
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE))
  const current = Math.min(page, pages - 1)
  const slice = matches.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE)
  const parent = ancestors[ancestors.length - 1]

  async function remove(item: CategoryLinkedItem) {
    const name = item.ref || item.label
    const ok = await confirm({ title: 'Remove from category', message: `Remove "${name}" from "${row.label}"?`, confirmLabel: 'Remove' })
    if (!ok) return
    setError('')
    setRemoving(item.id)
    unassign.mutate({ tagId: row.id, objectId: item.id }, { onError: (e) => setError(e instanceof Error ? e.message : 'Could not remove it from this tag.'), onSettled: () => setRemoving(0) })
  }

  return (
    <Card className="!h-auto !p-0 overflow-hidden">
      <div className="space-y-2 border-b border-border px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <Dot color={colorOf(row)} size={16} />
          <h3 className="truncate text-lg font-semibold text-text!">{row.label}</h3>
          {!row.visible && <span className="rounded bg-surface-hover px-2 py-0.5 text-xs text-text-muted">Hidden</span>}
          <div className="ml-auto flex flex-wrap gap-2">
            {canWrite && (
              <button type="button" onClick={() => onAddSub(row.id)} className={primaryBtn}>
                <Plus size={13} /> Sub-category
              </button>
            )}
            {type === 0 ? (
              <Link to={ROUTES.productTagDetail.replace(':id', String(row.id))} className={secondaryBtn}>
                <ExternalLink size={13} /> Open
              </Link>
            ) : (
              <button type="button" onClick={() => onModify(row)} className={secondaryBtn}>
                <Pencil size={13} /> Modify
              </button>
            )}
          </div>
        </div>
        <nav aria-label="Category path" className="flex flex-wrap items-center gap-2 text-xs">
          <button type="button" onClick={() => onSelect(0)} className="text-brand hover:underline">
            All
          </button>
          {ancestors.map((a) => (
            <span key={a.id} className="flex items-center gap-2">
              <ChevronRight size={11} className="text-text-faint" />
              <button type="button" onClick={() => onSelect(a.id)} className="text-brand hover:underline">
                {a.label}
              </button>
            </span>
          ))}
          <ChevronRight size={11} className="text-text-faint" />
          <span aria-current="page" className="font-semibold text-text!">
            {row.label}
          </span>
        </nav>
      </div>

      <div className="space-y-4 p-4">
        <dl>
          <Meta label="Parent">
            {parent ? (
              <button type="button" onClick={() => onSelect(parent.id)} className="inline-flex items-center gap-1.5 text-brand hover:underline">
                <Dot color={colorOf(parent)} size={10} /> {parent.label}
              </button>
            ) : (
              <span className="text-text-muted">Top level</span>
            )}
          </Meta>
          <Meta label="Sub-categories">
            {subs.length}
            {descendants > subs.length && <span className="text-xs text-text-muted"> ({descendants} in total)</span>}
          </Meta>
          <Meta label={`Linked ${noun}`}>
            {row.itemCount}
            {totalLinked > row.itemCount && <span className="text-xs text-text-muted"> ({totalLinked} incl. sub-categories)</span>}
          </Meta>
          {row.created && <Meta label="Created">{createdOn(row.created)}</Meta>}
        </dl>
        {row.description && <p className="text-sm text-text-muted">{row.description.replace(/<[^>]+>/g, ' ')}</p>}

        <div className="space-y-2">
          <h4 className={sectionCls}>
            <Network size={13} /> Sub-categories ({subs.length})
          </h4>
          {subs.length ? (
            <ul className="divide-y divide-border rounded-md border border-border">
              {subs.map((k) => (
                <li key={k.id}>
                  <button type="button" onClick={() => onSelect(k.id)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-text hover:bg-surface-hover">
                    <Dot color={colorOf(k)} />
                    <span className="truncate">{k.label}</span>
                    <span className="ml-auto flex items-center gap-1">
                      {childCount(k.id) > 0 && (
                        <span title="Sub-categories" className="inline-flex items-center gap-1 rounded bg-surface-hover px-1.5 text-xs text-text-muted">
                          <Network size={10} /> {childCount(k.id)}
                        </span>
                      )}
                      <span title="Linked" className="rounded bg-brand px-1.5 text-xs font-bold text-white">
                        {k.itemCount}
                      </span>
                    </span>
                    <ChevronRight size={13} className="text-text-faint" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex items-center gap-2 rounded-md border border-border p-3 text-xs text-text-muted">
              <Info size={13} /> No sub-categories.
              {canWrite && (
                <button type="button" onClick={() => onAddSub(row.id)} className={secondaryBtn + ' ml-auto'}>
                  <Plus size={12} /> Add one
                </button>
              )}
            </div>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className={sectionCls + ' mr-auto'}>
              <Link2 size={13} /> Linked {noun} ({matches.length === objects.length ? objects.length : `${matches.length} / ${objects.length}`})
            </h4>
            <input
              type="search"
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value)
                setPage(0)
              }}
              placeholder={`Filter linked ${noun}`}
              aria-label="Filter linked items"
              className={inputCls + ' w-52'}
            />
            {canWrite && (
              <button type="button" aria-expanded={picking} onClick={() => setPicking(!picking)} className={primaryBtn}>
                <Plus size={13} /> Link
              </button>
            )}
          </div>
          {picking && <LinkPicker type={type} tagId={row.id} noun={noun} />}
          {error && <p role="alert" className="text-xs text-danger">{error}</p>}

          {detail.isLoading ? (
            <p className="text-xs italic text-text-faint">Loading…</p>
          ) : detail.isError ? (
            <p className="text-xs text-danger">{detail.error instanceof Error ? detail.error.message : 'Could not load the linked items.'}</p>
          ) : !objects.length ? (
            <div className="flex items-center gap-2 rounded-md border border-border p-3 text-xs text-text-muted">
              <Info size={13} /> Nothing linked to this category yet.
            </div>
          ) : !matches.length ? (
            <div className="rounded-md border border-border p-3 text-xs text-text-muted">No match</div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs text-text-faint">
                      <th className="px-2 py-1.5 font-medium">Item</th>
                      {type === 0 && <th className="px-2 py-1.5 text-right font-medium">Price (incl.)</th>}
                      {canWrite && (
                        <th className="w-px px-2 py-1.5">
                          <span className="sr-only">Actions</span>
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {slice.map((o) => {
                      const text = [o.ref, o.label].filter(Boolean).join(' — ') || `#${o.id}`
                      const price = prices.get(String(o.id))
                      return (
                        <tr key={o.id} className="border-b border-border last:border-0 hover:bg-surface-hover">
                          <td className="px-2 py-1.5">
                            {o.to ? (
                              <Link to={o.to} className="text-brand hover:underline">
                                {text}
                              </Link>
                            ) : (
                              <span className="text-text!">{text}</span>
                            )}
                          </td>
                          {type === 0 && <td className="px-2 py-1.5 text-right tabular-nums text-text!">{price == null ? '' : price.toFixed(2)}</td>}
                          {canWrite && (
                            <td className="px-2 py-1.5 text-right">
                              <button
                                type="button"
                                onClick={() => void remove(o)}
                                disabled={removing === o.id}
                                title="Remove from category"
                                aria-label={`Remove ${o.ref || o.label} from category`}
                                className="rounded p-1 text-danger hover:bg-danger/10 disabled:opacity-50"
                              >
                                {removing === o.id ? <Loader2 size={14} className="animate-spin" /> : <Unlink size={14} />}
                              </button>
                            </td>
                          )}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              {pages > 1 && (
                <div className="flex items-center justify-between text-xs text-text-muted">
                  <span>
                    {current * PAGE_SIZE + 1}–{Math.min(matches.length, (current + 1) * PAGE_SIZE)} of {matches.length}
                  </span>
                  <span className="flex gap-1">
                    <button type="button" aria-label="Previous page" disabled={current <= 0} onClick={() => setPage(current - 1)} className={secondaryBtn + ' !px-2'}>
                      <ChevronLeft size={13} />
                    </button>
                    <button type="button" aria-label="Next page" disabled={current >= pages - 1} onClick={() => setPage(current + 1)} className={secondaryBtn + ' !px-2'}>
                      <ChevronRight size={13} />
                    </button>
                  </span>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </Card>
  )
}
