import { useMemo, useState } from 'react'
import { Link, useMatch, useNavigate, useParams } from 'react-router-dom'
import { Eye, LoaderCircle, Pencil, Plus, Trash2 } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { BannerNote, InBanner } from '../../../shared/components/layout/bannerSlot'
import { ListKpiCard, ListKpiRow } from '../../../shared/components/ListKpiCard'
import { Tooltip } from '../../../shared/components/Tooltip'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { formatMoney, formatNumber } from '../../../utils/format'
import {
  ASSIGNED_THIRD_PARTIES_PAGE_SIZE,
  groupMethodText,
  useCustomerGroupDetail,
  useCustomerGroupsSummary,
  useDeleteCustomerGroup,
  useGroupAssignedThirdParties,
  type CustomerGroupRow,
} from '../customerGroups.queries'
import { btn, btnPrimary, CustomerGroupWizard, GroupEmpty } from './CustomerGroupCreateForm'

// Customers > Customer groups, drawn as the live workspace (societe/new_card.php, societe/js/customer-groups-ws.js, newecuenta 28 Dec 2026):
// #list (four headline cards and the group table), #group/<id> (the group, its product prices and assigned third parties) and the
// #new / #edit/<id> wizard (CustomerGroupCreateForm.tsx). All on societe/fapi/customer_group.php.

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100]
const SUBTITLE = 'Give a group of customers a percentage change on every price, or their own price per product. Assign the group on the customer card.'

// "Oct 12, 2026" as the live list prints the Updated date (the server's own date, not shifted to the browser's time zone)
function updatedDate(tms: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(tms)
  if (!m) return tms
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function MethodBadge({ method }: { method: number }) {
  const pct = method === 1
  return (
    <span className={`rounded px-1.5 py-0.5 text-[11.5px] font-medium ${pct ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400' : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'}`}>
      {pct ? 'Percentage' : 'Product price'}
    </span>
  )
}

// remove(): the live delete dialog and its toast.
function useDeleteGroup(onDone: (text: string, ok: boolean) => void) {
  const confirm = useConfirm()
  const deleteGroup = useDeleteCustomerGroup()
  return async (g: { id: number; label: string; customersAssigned: number }) => {
    const n = g.customersAssigned
    const ok = await confirm({
      title: `Delete "${g.label}"?`,
      message: `The group and its product prices are deleted.${n ? ` ${n} customer(s) lose this group and go back to normal prices.` : ''} This cannot be undone.`,
      warningTitle: '',
      confirmLabel: 'Delete group',
    })
    if (!ok) return false
    try {
      const res = await deleteGroup.mutateAsync(g.id)
      onDone(`Group deleted${res.customersUnassigned ? ` — ${res.customersUnassigned} customer(s) unassigned` : ''}`, true)
      return true
    } catch (e) {
      onDone(e instanceof Error ? e.message : 'Failed to delete customer group.', false)
      return false
    }
  }
}

export function CustomerGroupList() {
  const { id } = useParams<{ id: string }>()
  const creating = useMatch(ROUTES.customerGroupCreate) !== null
  const editing = useMatch(ROUTES.customerGroupEdit) !== null
  if (creating || editing) return <CustomerGroupWizard id={editing ? id : undefined} />
  if (id) return <CustomerGroupView key={id} id={id} />
  return <GroupListView />
}

function GroupListView() {
  const { data, isLoading, isError, error } = useCustomerGroupsSummary()
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const remove = useDeleteGroup((text, ok) => setMessage({ ok, text }))
  const groups = useMemo(() => data?.groups ?? [], [data])
  const pct = groups.filter((g) => g.discountMethod === 1).length
  const assigned = groups.reduce((a, g) => a + g.customersAssigned, 0)

  const columns = useMemo<DataColumn<CustomerGroupRow>[]>(
    () => [
      {
        key: 'label',
        header: 'Group',
        sort: true,
        value: (g) => g.label,
        cell: (g) => (
          <Link to={ROUTES.customerGroupDetail.replace(':id', String(g.id))} className="font-bold text-brand hover:underline">
            {g.label}
          </Link>
        ),
      },
      {
        key: 'pricing',
        header: 'Pricing',
        sort: true,
        value: (g) => groupMethodText(g),
        cell: (g) => (
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <MethodBadge method={g.discountMethod} /> <span className="text-text-muted">{groupMethodText(g)}</span>
          </span>
        ),
      },
      { key: 'description', header: 'Description', sort: true, value: (g) => g.description ?? '' },
      { key: 'pricesCount', header: 'Product prices', num: true, sort: true, value: (g) => (g.discountMethod === 2 ? g.pricesCount : -1), cell: (g) => (g.discountMethod === 2 ? formatNumber(g.pricesCount) : '—') },
      { key: 'customersAssigned', header: 'Customers', num: true, sort: true, value: (g) => g.customersAssigned, cell: (g) => formatNumber(g.customersAssigned) },
      { key: 'updatedAt', header: 'Updated', sort: true, value: (g) => g.updatedAt, cell: (g) => (g.updatedAt ? updatedDate(g.updatedAt) : '') },
      {
        key: 'actions',
        header: <span className="sr-only">Actions</span>,
        fit: true,
        cell: (g) => (
          <div className="flex items-center justify-end gap-1.5">
            <Tooltip content="View">
              <Link to={ROUTES.customerGroupDetail.replace(':id', String(g.id))} aria-label={`View ${g.label}`} className="inline-flex h-7 w-8 items-center justify-center rounded-md border border-border text-brand hover:bg-surface-hover">
                <Eye size={14} />
              </Link>
            </Tooltip>
            <Tooltip content="Edit">
              <Link to={ROUTES.customerGroupEdit.replace(':id', String(g.id))} aria-label={`Edit ${g.label}`} className="inline-flex h-7 w-8 items-center justify-center rounded-md border border-border text-brand hover:bg-surface-hover">
                <Pencil size={14} />
              </Link>
            </Tooltip>
            <Tooltip content="Delete">
              <button type="button" aria-label={`Delete ${g.label}`} onClick={() => void remove(g)} className="inline-flex h-7 w-8 items-center justify-center rounded-md border border-border !p-0 text-danger hover:bg-surface-hover">
                <Trash2 size={14} />
              </button>
            </Tooltip>
          </div>
        ),
      },
    ],
    [remove],
  )

  return (
    // -m-6 + flex-1 flex-col: same pattern as ThirdPartyList.tsx / StickyFormShell.tsx.
    <div className="-m-6 flex-1 flex flex-col min-h-0">
      <BannerNote>{SUBTITLE}</BannerNote>
      <InBanner>
        <Link to={ROUTES.customerGroupCreate} className="flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-sm font-medium text-white hover:bg-brand-hover">
          <Plus size={14} /> New customer group
        </Link>
      </InBanner>

      <div className="flex-1 flex flex-col min-h-0 space-y-4 px-[16px] py-4">
        <ListKpiRow count={4}>
          <ListKpiCard label="Groups" value={isLoading ? '…' : formatNumber(groups.length)} caption="" />
          <ListKpiCard label="Percentage groups" value={isLoading ? '…' : formatNumber(pct)} caption="" />
          <ListKpiCard label="Product price groups" value={isLoading ? '…' : formatNumber(groups.length - pct)} caption="" />
          <ListKpiCard label="Customers assigned" value={isLoading ? '…' : formatNumber(assigned)} caption="" />
        </ListKpiRow>
        {message && (
          <p role={message.ok ? 'status' : 'alert'} className={`text-sm ${message.ok ? 'text-success-fg' : 'text-danger'}`}>
            {message.text}
          </p>
        )}
        <DataTable
          mode="client"
          columns={columns}
          rows={isLoading ? undefined : groups}
          loading={isLoading}
          error={isError ? (error ?? new Error('Could not load customer groups')) : undefined}
          initialQuery={{ per: 50 }}
          perPageOptions={PAGE_SIZE_OPTIONS}
          searchPlaceholder="Search groups…"
          getRowId={(g) => String(g.id)}
          emptyTitle={groups.length === 0 ? 'No customer groups yet' : 'No group matches'}
          exportTitle="Customer groups"
          exportData={(list) => ({
            headers: ['Group', 'Pricing', 'Description', 'Product prices', 'Customers', 'Updated'],
            rows: list.map((g) => [g.label, groupMethodText(g), g.description ?? '', g.discountMethod === 2 ? String(g.pricesCount) : '—', String(g.customersAssigned), g.updatedAt ? updatedDate(g.updatedAt) : '']),
          })}
        />
      </div>
    </div>
  )
}

// detail(): the live #group/<id> view.
function CustomerGroupView({ id }: { id: string }) {
  const navigate = useNavigate()
  const { data: g, isLoading, isError, error } = useCustomerGroupDetail(id)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const remove = useDeleteGroup((text, ok) => (ok ? navigate(ROUTES.customerGroupList) : setMessage({ ok, text })))

  const allGroups = (
    <Link to={ROUTES.customerGroupList} className={btn}>
      ← All groups
    </Link>
  )
  if (isLoading)
    return (
      <div role="status" aria-busy="true" className="flex items-center gap-2 px-[16px] py-6 text-sm text-text-muted">
        <BannerNote>{SUBTITLE}</BannerNote>
        <LoaderCircle size={16} className="animate-spin" /> Loading…
      </div>
    )
  if (isError || !g)
    return (
      <div className="px-[16px] py-4 text-center">
        <BannerNote>{SUBTITLE}</BannerNote>
        <GroupEmpty title={/not found/i.test(error?.message ?? '') ? 'Group not found' : 'Could not load the group'}>{error?.message}</GroupEmpty>
        {allGroups}
      </div>
    )
  const isPrice = g.discountMethod === 2
  return (
    <div className="flex flex-col gap-3 px-[16px] py-4">
      <BannerNote>{SUBTITLE}</BannerNote>
      <div className="flex flex-wrap gap-2">
        {allGroups}
        <span className="flex-1" />
        <Link to={ROUTES.customerGroupEdit.replace(':id', String(g.id))} className={btnPrimary}>
          <Pencil size={14} /> Edit
        </Link>
        <button type="button" className={`${btn} text-danger!`} onClick={() => void remove(g)}>
          <Trash2 size={14} /> Delete
        </button>
      </div>
      {message && (
        <p role="alert" className="text-sm text-danger">
          {message.text}
        </p>
      )}
      <ListKpiRow count={isPrice ? 4 : 3}>
        <ListKpiCard label="Group" value={g.label} caption={g.description || 'No description'} />
        <ListKpiCard label="Pricing" value={isPrice ? 'Product price' : 'Percentage'} caption={groupMethodText(g)} />
        <ListKpiCard label="Customers assigned" value={formatNumber(g.customersAssigned)} caption="" />
        {isPrice && <ListKpiCard label="Product prices" value={formatNumber(g.prices.length)} caption="" />}
      </ListKpiRow>
      {isPrice && (
        <Card className="!h-auto">
          <h3 className="mb-2 text-[15px] font-semibold text-text!">Product prices</h3>
          {g.prices.length ? (
            <div className="max-h-[420px] overflow-auto">
              <table data-no-autopage data-no-sort className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs font-semibold uppercase tracking-wide text-text-faint">
                    <th scope="col" className="px-3 py-2">
                      Ref
                    </th>
                    <th scope="col" className="px-3 py-2">
                      Product
                    </th>
                    <th scope="col" className="px-3 py-2 text-right">
                      VAT %
                    </th>
                    <th scope="col" className="px-3 py-2 text-right">
                      Group price
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {g.prices.map((p) => (
                    <tr key={p.productId} className="border-b border-border/60">
                      <td className="px-3 py-2 text-text">{p.ref || `#${p.productId}`}</td>
                      <td className="px-3 py-2 text-text">{p.label}</td>
                      <td className="px-3 py-2 text-right text-text">{formatNumber(p.taxRate)}</td>
                      <td className="px-3 py-2 text-right font-bold text-text!">{formatMoney(p.price)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <GroupEmpty title="No product prices">Customers of this group pay normal prices until you set some.</GroupEmpty>
          )}
        </Card>
      )}
      <AssignedCard groupId={g.id} />
    </div>
  )
}

// assigned(): 25 a page, "1–25 of N", ‹ Prev / Next ›.
function AssignedCard({ groupId }: { groupId: number }) {
  const [offset, setOffset] = useState(0)
  const { data, isLoading, isError, error } = useGroupAssignedThirdParties(groupId, offset)
  const rows = data?.rows ?? []
  const limit = data?.limit ?? ASSIGNED_THIRD_PARTIES_PAGE_SIZE
  const sm = 'inline-flex h-7 items-center rounded-md border border-border bg-surface px-2.5 text-xs font-medium text-text hover:bg-surface-hover disabled:opacity-50'
  return (
    <Card className="!h-auto">
      <h3 className="mb-2 text-[15px] font-semibold text-text!">Assigned third parties</h3>
      {isLoading ? (
        <p role="status" aria-busy="true" className="flex items-center gap-2 text-sm text-text-muted">
          <LoaderCircle size={14} className="animate-spin" /> Loading…
        </p>
      ) : isError ? (
        <p role="alert" className="text-sm text-text-muted">
          {error instanceof Error ? error.message : 'Could not load assigned third parties.'}
        </p>
      ) : rows.length === 0 ? (
        <p className="m-0 text-sm text-text-muted">No third party uses this group yet. Assign it on the customer card (Edit → Customer group).</p>
      ) : (
        <>
          <table data-no-autopage data-no-sort className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs font-semibold uppercase tracking-wide text-text-faint">
                <th scope="col" className="px-3 py-2">
                  Third party
                </th>
                <th scope="col" className="px-3 py-2">
                  Role
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s, i) => (
                <tr key={`${s.id ?? s.name}-${i}`} className="border-b border-border/60">
                  <td className="px-3 py-2">
                    {s.id ? (
                      <Link to={ROUTES.customerDetail.replace(':id', String(s.id))} className="text-brand hover:underline">
                        {s.name}
                      </Link>
                    ) : (
                      s.name
                    )}
                  </td>
                  <td className="px-3 py-2 text-text">{s.roles.join(' / ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-2 flex items-center justify-end gap-1.5">
            <span className="text-sm text-text-muted">
              {offset + 1}–{offset + rows.length} of {data?.total ?? rows.length}
            </span>
            <button type="button" className={sm} disabled={!offset} onClick={() => setOffset(Math.max(0, offset - limit))}>
              ‹ Prev
            </button>
            <button type="button" className={sm} disabled={!data?.hasMore} onClick={() => setOffset(offset + limit)}>
              Next ›
            </button>
          </div>
        </>
      )}
    </Card>
  )
}
