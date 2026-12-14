import { useCallback, useMemo, useState } from 'react'
import { InBanner } from '../../../shared/components/layout/bannerSlot'
import { Link, useMatch, useNavigate, useParams } from 'react-router-dom'
import { Plus, Pencil, Trash2 } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { Tooltip } from '../../../shared/components/Tooltip'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import {
  ASSIGNED_THIRD_PARTIES_PAGE_SIZE,
  useCustomerGroupsSummary,
  useDeleteCustomerGroup,
  useGroupAssignedThirdParties,
  formatDiscountMethod,
  type CustomerGroupRow,
} from '../customerGroups.queries'
import { CustomerGroupFormPanel } from './CustomerGroupCreateForm'

// The server page (societe/new_card.php + societe/assets/js/customer-groups.js) is a DataTable: 25 rows a page (10 / 25 / 50 / 100), a "Search:"
// box on the right, no export buttons, plain-text cells, S.No and Action not sortable.
const PAGE_SIZE_OPTIONS = [10, 25, 50, 100]

const TYPE_LABEL: Record<number, string> = { 0: 'Decrease', 1: 'Increase' }
// customer-groups.js typeLabel(): the type only applies to the Percentage method
const typeLabel = (g: CustomerGroupRow) => (g.discountMethod === 1 ? (TYPE_LABEL[g.discountType] ?? 'N/A') : 'N/A')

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
  // Create and edit open as a panel over this list, as on the live page; their routes render this list with the panel open.
  const { id: editId } = useParams<{ id: string }>()
  const creating = useMatch(ROUTES.customerGroupCreate) !== null
  const navigate = useNavigate()
  const closePanel = useCallback(() => navigate(ROUTES.customerGroupList), [navigate])

  const [actionMessage, setActionMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [expandedGroupId, setExpandedGroupId] = useState<number | null>(null)
  const groups = useMemo(() => data?.groups ?? [], [data])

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

  // Same columns as the server table; S.No and Action do not sort there.
  const columns = useMemo<DataColumn<CustomerGroupRow>[]>(
    () => [
      { key: 'sno', header: 'S.No', fit: true, cell: (_g, i) => i + 1 },
      { key: 'label', header: 'Label', sort: true, value: (g) => g.label },
      { key: 'discountMethod', header: 'Discount Method', sort: true, value: (g) => formatDiscountMethod(g) },
      { key: 'discountType', header: 'Discount Type', sort: true, value: (g) => typeLabel(g) },
      { key: 'description', header: 'Description', sort: true, value: (g) => g.description ?? '' },
      {
        key: 'action',
        header: 'Action',
        fit: true,
        cell: (g) => (
          <div className="flex flex-nowrap items-center gap-1.5">
            <Tooltip content={expandedGroupId === g.id ? 'Hide the third parties in this group' : 'Show the third parties in this group'}>
              <button
                type="button"
                aria-expanded={expandedGroupId === g.id}
                aria-controls={`assigned-third-parties-${g.id}`}
                onClick={() => setExpandedGroupId((current) => (current === g.id ? null : g.id))}
                className="whitespace-nowrap rounded-md border border-border bg-white px-2.5 py-1 text-xs font-medium text-gray-900 hover:bg-gray-100"
              >
                Assigned third parties
              </button>
            </Tooltip>
            <Tooltip content="Edit">
              <Link to={ROUTES.customerGroupEdit.replace(':id', String(g.id))} aria-label="Edit" className="inline-flex h-7 w-8 items-center justify-center rounded-md bg-brand text-white! hover:bg-brand-hover">
                <Pencil size={13} />
              </Link>
            </Tooltip>
            <Tooltip content="Delete">
              <button type="button" aria-label="Delete" onClick={() => handleDelete(g)} className="inline-flex h-7 w-8 items-center justify-center rounded-md !p-0 bg-danger text-white hover:opacity-90">
                <Trash2 size={13} />
              </button>
            </Tooltip>
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [expandedGroupId],
  )

  return (
    // -m-6 + flex-1 flex-col: same pattern as ThirdPartyList.tsx / StickyFormShell.tsx.
    <div className="-m-6 flex-1 flex flex-col min-h-0">
      <InBanner>
        <Tooltip content="Create a customer group">
          <Link to={ROUTES.customerGroupCreate} className="flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-sm font-medium text-white hover:bg-brand-hover">
            <Plus size={14} /> Customer Group
          </Link>
        </Tooltip>
      </InBanner>

      {(creating || editId) && <CustomerGroupFormPanel key={editId ?? 'new'} id={editId} onClose={closePanel} />}

      <div className="flex-1 flex flex-col min-h-0 space-y-4 px-[16px] py-4">
        {actionMessage && <p className={`text-sm ${actionMessage.ok ? 'text-success-fg' : 'text-danger'}`}>{actionMessage.text}</p>}
        <DataTable
          mode="client"
          columns={columns}
          rows={isLoading ? undefined : groups}
          loading={isLoading}
          error={isError ? (error ?? new Error('Could not load the customer groups.')) : undefined}
          initialQuery={{ per: PAGE_SIZE_OPTIONS[1] }}
          perPageOptions={PAGE_SIZE_OPTIONS}
          searchPlaceholder="Search"
          getRowId={(g) => String(g.id)}
          emptyTitle={groups.length === 0 ? 'No customer groups yet. Use the Customer Group button to create one.' : 'No matching records found'}
          exportTitle="Customer Group List"
          exportData={(list) => ({ headers: ['Label', 'Discount Method', 'Discount Type', 'Description'], rows: list.map((g) => [g.label, formatDiscountMethod(g), typeLabel(g), g.description ?? '']) })}
          isExpanded={(g) => expandedGroupId === g.id}
          renderExpanded={(g) => <AssignedThirdPartiesPanel group={g} />}
        />
      </div>
    </div>
  )
}
