import { Fragment, useMemo, useState } from 'react'
import { InBanner } from '../../../shared/components/layout/bannerSlot'
import { Link } from 'react-router-dom'
import { Plus, Search, Pencil, Trash2, Tag } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { ListPagination } from '../../../shared/components/ListPagination'
import { TableExportButtons } from '../../../shared/components/TableExportButtons'
import { Th, TheadRow, useSortableRows } from '../../../shared/components/table/SortableTh'
import {
  ASSIGNED_THIRD_PARTIES_PAGE_SIZE,
  useCustomerGroupsSummary,
  useDeleteCustomerGroup,
  useGroupAssignedThirdParties,
  formatDiscountMethod,
  type CustomerGroupRow,
} from '../customerGroups.queries'

type SortKey = 'label' | 'discountMethod' | 'discountType' | 'description'

const EXPORT_COLUMNS = ['Label', 'Discount Method', 'Discount Type', 'Description']
const PAGE_SIZE_OPTIONS = [15, 25, 50, 100]

function sortValue(g: CustomerGroupRow, key: SortKey): string | number {
  switch (key) {
    case 'label':
      return g.label
    case 'discountMethod':
      return formatDiscountMethod(g)
    case 'discountType':
      return g.discountMethod === 1 ? g.discountType : -1
    case 'description':
      return g.description ?? ''
  }
}

const METHOD_BADGE: Record<number, string> = {
  1: 'bg-warning-bg text-warning-fg',
  2: 'bg-info-bg text-info-fg',
}

const TYPE_LABEL: Record<number, string> = { 0: 'Decrease', 1: 'Increase' }
const TYPE_BADGE: Record<number, string> = { 0: 'bg-success-bg text-success-fg', 1: 'bg-danger-bg text-danger-fg' }

function matchesSearch(group: CustomerGroupRow, query: string) {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return [group.label, formatDiscountMethod(group), group.description ?? ''].some((field) => field.toLowerCase().includes(q))
}

function AssignedThirdPartiesPanel({ group }: { group: CustomerGroupRow }) {
  const [offset, setOffset] = useState(0)
  const { data, isLoading, isError, error } = useGroupAssignedThirdParties(group.id, offset)
  const rows = data?.rows ?? []
  const limit = data?.limit ?? ASSIGNED_THIRD_PARTIES_PAGE_SIZE

  return (
    <section id={`assigned-third-parties-${group.id}`} aria-labelledby={`assigned-third-parties-title-${group.id}`} className="space-y-3 rounded-lg border border-border bg-surface-alt p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`assigned-third-parties-title-${group.id}`} className="font-semibold text-text!">
          {group.label} — Assigned third parties
        </h3>
        <span className="text-sm text-text-muted" aria-live="polite">
          {data?.total ? `${offset + 1}–${offset + rows.length} / ${data.total}` : '0'}
        </span>
      </div>

      {isLoading ? (
        <p role="status" className="py-2 text-sm text-text-muted">Loading assigned third parties…</p>
      ) : isError ? (
        <p role="alert" className="py-2 text-sm text-danger">
          {error instanceof Error ? error.message : 'Unable to load assigned third parties. Close and reopen this section to retry.'}
        </p>
      ) : rows.length === 0 ? (
        <p className="py-2 text-sm text-text-muted">No assigned third parties.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-text-muted">
                <th scope="col" className="px-3 py-2 font-medium">Third party</th>
                <th scope="col" className="px-3 py-2 font-medium">Customer / Vendor</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={`${row.name}-${index}`} className="border-b border-border last:border-0">
                  <td className="px-3 py-2">{row.name}</td>
                  <td className="px-3 py-2">{row.roles.join(' / ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          disabled={isLoading || offset === 0}
          onClick={() => setOffset((current) => Math.max(0, current - limit))}
          className="rounded-md border border-border px-3 py-1.5 text-sm text-text-muted hover:bg-surface-hover disabled:opacity-50"
        >
          Previous
        </button>
        <button
          type="button"
          disabled={isLoading || !data?.hasMore}
          onClick={() => setOffset((current) => current + limit)}
          className="rounded-md border border-border px-3 py-1.5 text-sm text-text-muted hover:bg-surface-hover disabled:opacity-50"
        >
          Next
        </button>
      </div>
    </section>
  )
}

export function CustomerGroupList() {
  const { data, isLoading, isError, error } = useCustomerGroupsSummary()
  const deleteGroup = useDeleteCustomerGroup()
  const confirm = useConfirm()

  const [page, setPage] = useState(1)
  const [perPage, setPerPage] = useState(15)
  const [search, setSearch] = useState('')
  const [actionMessage, setActionMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [expandedGroupId, setExpandedGroupId] = useState<number | null>(null)

  const groups = data?.groups ?? []
  const filteredGroups = useMemo(() => groups.filter((g) => matchesSearch(g, search)), [groups, search])
  const { sorted: sortedGroups, sort, toggleSort } = useSortableRows<CustomerGroupRow, SortKey>(filteredGroups, sortValue)
  const pageGroups = sortedGroups.slice((page - 1) * perPage, page * perPage)

  function handleSearchChange(value: string) {
    setSearch(value)
    setPage(1)
    setExpandedGroupId(null)
  }

  function handlePerPageChange(value: number) {
    setPerPage(value)
    setPage(1)
    setExpandedGroupId(null)
  }

  async function handleDelete(group: CustomerGroupRow) {
    const confirmed = await confirm({
      title: 'Delete Customer Group?',
      message: (
        <>
          Are you sure you want to delete <strong className="text-text!">{group.label}</strong>?
        </>
      ),
    })
    if (!confirmed) return
    setExpandedGroupId(null)
    setActionMessage(null)
    deleteGroup.mutate(group.id, {
      onSuccess: (res) => setActionMessage({ ok: true, text: res.customersUnassigned > 0 ? `Deleted ${group.label}; ${res.customersUnassigned} customer(s) were unassigned from it.` : `Deleted ${group.label}.` }),
      onError: (e) => setActionMessage({ ok: false, text: e.message }),
    })
  }

  function getExportData() {
    const rows = sortedGroups.map((g) => [g.label, formatDiscountMethod(g), g.discountMethod === 1 ? TYPE_LABEL[g.discountType] : 'N/A', g.description ?? ''])
    return { headers: EXPORT_COLUMNS, rows }
  }

  return (
    // -m-6 + flex-1 flex-col: same pattern as ThirdPartyList.tsx / StickyFormShell.tsx.
    <div className="-m-6 flex-1 flex flex-col min-h-0">
      <InBanner>
        <Link to={ROUTES.customerGroupCreate} className="flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-sm font-medium text-white hover:bg-brand-hover">
          <Plus size={14} /> Customer Group
        </Link>
      </InBanner>

      <div className="flex-1 flex flex-col min-h-0 space-y-4 px-[16px] py-4">
        {isError && <p className="text-sm text-danger">{error instanceof Error ? error.message : 'Could not load the customer groups.'}</p>}
        {actionMessage && <p className={`text-sm ${actionMessage.ok ? 'text-success-fg' : 'text-danger'}`}>{actionMessage.text}</p>}
        <Card className="!p-0 overflow-hidden flex-1 min-h-0">
          <div className="flex flex-wrap items-center gap-3 p-4 border-b border-border">
            <select
              value={perPage}
              onChange={(e) => handlePerPageChange(Number(e.target.value))}
              className="text-sm rounded-md border border-input-border bg-input-bg text-text px-2 py-1.5"
            >
              {PAGE_SIZE_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <div className="relative w-48">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
              <input
                type="text"
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Search"
                className="w-full text-sm rounded-md border border-input-border bg-input-bg text-text pl-8 pr-3 py-1.5"
              />
            </div>
            <TableExportButtons title="Customer Group List" getExportData={getExportData} />
          </div>
          <div className="flex-1 min-h-0 overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10">
                <TheadRow>
                  <Th className="w-14">S.No</Th>
                  <Th sortKey="label" sort={sort} onSort={toggleSort}>Label</Th>
                  <Th sortKey="discountMethod" sort={sort} onSort={toggleSort}>Discount Method</Th>
                  <Th sortKey="discountType" sort={sort} onSort={toggleSort}>Discount Type</Th>
                  <Th sortKey="description" sort={sort} onSort={toggleSort}>Description</Th>
                  <Th className="min-w-[220px]">Action</Th>
                </TheadRow>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr aria-hidden="true">
                    <td className="px-4 py-10 text-center text-text-faint" colSpan={6}>
                      Loading…
                    </td>
                  </tr>
                ) : groups.length === 0 ? (
                  <tr>
                    <td className="px-4 py-10" colSpan={6}>
                      <div className="flex flex-col items-center gap-2 text-center">
                        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand/10 text-brand">
                          <Tag size={18} />
                        </span>
                        <p className="text-text-muted">No customer groups yet.</p>
                        <Link to={ROUTES.customerGroupCreate} className="text-sm text-brand hover:underline">
                          + Add your first customer group
                        </Link>
                      </div>
                    </td>
                  </tr>
                ) : filteredGroups.length === 0 ? (
                  <tr>
                    <td className="px-4 py-4 text-text-faint italic" colSpan={6}>
                      No customer groups match "{search}".
                    </td>
                  </tr>
                ) : (
                  pageGroups.map((g, i) => (
                    <Fragment key={g.id}>
                      <tr className="border-b border-border hover:bg-surface-hover/60">
                        <td className="px-4 py-3 text-text-muted">{(page - 1) * perPage + i + 1}</td>
                        <td className="px-4 py-3">
                          <Link to={ROUTES.customerGroupEdit.replace(':id', String(g.id))} className="font-medium text-brand hover:underline">
                            {g.label}
                          </Link>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${g.discountMethod ? METHOD_BADGE[g.discountMethod] : 'bg-neutral-bg text-neutral-fg'}`}>
                            {formatDiscountMethod(g)}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {g.discountMethod === 1 ? (
                            <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${TYPE_BADGE[g.discountType]}`}>{TYPE_LABEL[g.discountType]}</span>
                          ) : (
                            <span className="text-text-faint">N/A</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-text-muted">{g.description || '—'}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1">
                            <button
                              type="button"
                              aria-expanded={expandedGroupId === g.id}
                              aria-controls={`assigned-third-parties-${g.id}`}
                              onClick={() => setExpandedGroupId((current) => current === g.id ? null : g.id)}
                              className="rounded-md border border-border px-2 py-1 text-xs text-text-muted hover:bg-surface-hover"
                            >
                              Assigned third parties
                            </button>
                            <Link
                              to={ROUTES.customerGroupEdit.replace(':id', String(g.id))}
                              title="Edit"
                              className="p-1.5 rounded-md text-text-faint hover:bg-surface-hover hover:text-brand"
                            >
                              <Pencil size={14} />
                            </Link>
                            <button type="button" title="Delete" onClick={() => handleDelete(g)} className="p-1.5 rounded-md text-text-faint hover:bg-danger-bg hover:text-danger-fg">
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                      {expandedGroupId === g.id && (
                        <tr className="border-b border-border">
                          <td colSpan={6} className="px-4 py-3">
                            <AssignedThirdPartiesPanel group={g} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
      <ListPagination
        page={page}
        perPage={perPage}
        total={filteredGroups.length}
        onPageChange={(nextPage) => {
          setPage(nextPage)
          setExpandedGroupId(null)
        }}
        edgeToEdge
      />
    </div>
  )
}
