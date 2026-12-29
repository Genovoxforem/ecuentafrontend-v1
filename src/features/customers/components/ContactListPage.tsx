import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { fetchContacts, type ContactRow, type ContactType } from '../../../api/contacts'
import { ROUTES } from '../../../routes'
import { StatusTabs, type StatusTab } from '../../../shared/components/StatusTabs'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import type { ContactKind } from '../contacts.queries'

// contact/index.php, the page both "List of contacts" menu entries open since the Dec 2026 server update (contact/assets/js/contact_app.js): the
// type pills, a server-paged list of 25 rows sorted by first name, and these columns. Both menu entries open it on "All" (ContactState.type "all",
// checked on newecuenta 10 Dec 2026). The page's "Webportal" button next to the company opens a backend page, so it is not repeated here.
// newecuenta had no contacts on 10 Dec 2026, so the cells could not be compared with real classic rows.
const TYPE_TABS: StatusTab[] = [
  { key: 'all', label: 'All' },
  { key: 'customer', label: 'Customers' },
  { key: 'prospect', label: 'Prospects' },
  { key: 'vendor', label: 'Vendors' },
  { key: 'other', label: 'Others' },
]

export function ContactListPage({ kind = 'customer' }: { kind?: ContactKind }) {
  const [type, setType] = useState<ContactType>('all')
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: 25, q: '', sort: 'firstname', dir: 'asc' })
  const detailRoute = kind === 'vendor' ? ROUTES.vendorContactDetail : ROUTES.contactDetail

  const list = useQuery({
    queryKey: ['contacts', 'list', type, query],
    queryFn: () => fetchContacts({ type, search: query.q || undefined, page: query.page, limit: query.per, sort: query.sort, direction: query.dir }),
    placeholderData: (prev) => prev,
  })

  const columns = useMemo<DataColumn<ContactRow>[]>(
    () => [
      {
        key: 'firstname',
        header: 'First name',
        sort: true,
        cell: (r) => (
          <Link to={detailRoute.replace(':id', String(r.id))} className="font-semibold text-brand hover:underline">
            {r.firstname}
          </Link>
        ),
      },
      { key: 'lastname', header: 'Last name', sort: true, cell: (r) => <span className="font-semibold">{r.lastname}</span> },
      { key: 'poste', header: 'Job position', sort: true },
      { key: 'third_party', header: 'Company', sort: true, cell: (r) => r.third_party_name ?? '' },
      { key: 'email', header: 'Email', sort: true, cell: (r) => (r.email ? <a href={`mailto:${r.email}`} className="text-brand hover:underline">{r.email}</a> : '') },
      { key: 'phone', header: 'Phone', sort: true, cell: (r) => r.phone_pro || r.phone_mobile || '' },
      { key: 'town', header: 'City', sort: true },
      {
        key: 'status',
        header: 'Status',
        sort: true,
        fit: true,
        cell: (r) => (
          <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${r.status === 1 ? 'bg-success-bg text-success-fg' : 'bg-neutral-bg text-neutral-fg'}`}>
            {r.status === 1 ? 'Enabled' : 'Disabled'}
          </span>
        ),
      },
    ],
    [detailRoute],
  )

  return (
    <div className="-m-6 flex-1 flex flex-col min-h-0">
      <div className="flex-1 flex flex-col min-h-0 space-y-4 px-[16px] py-4">
        <DataTable
          mode="server"
          columns={columns}
          rows={list.data?.items}
          loading={list.isLoading}
          fetching={list.isFetching}
          error={list.error}
          onRetry={() => void list.refetch()}
          query={query}
          onQueryChange={setQuery}
          pageInfo={list.data ? { page: list.data.pagination.page, pages: list.data.pagination.pages, filtered: list.data.pagination.total } : undefined}
          // contact/fapi/list.php answers at most 100 rows a page (limit=500 returns limit 100), so 250 / All (live) cannot be offered
          perPageOptions={[10, 15, 25, 50, 100]}
          searchPlaceholder="Search…"
          getRowId={(r) => String(r.id)}
          emptyTitle="Nothing here yet"
          emptyText="Records will appear here once they are added."
          leading={
            <StatusTabs
              tabs={TYPE_TABS}
              value={type}
              onChange={(key) => {
                setType(key as ContactType)
                setQuery((prev) => ({ ...prev, page: 1 }))
              }}
            />
          }
          exportTitle="Contacts/Addresses"
          exportData={(rows) => ({
            headers: ['First name', 'Last name', 'Job position', 'Company', 'Email', 'Phone', 'City', 'Status'],
            rows: rows.map((r) => [r.firstname, r.lastname, r.poste, r.third_party_name ?? '', r.email, r.phone_pro || r.phone_mobile || '', r.town, r.status === 1 ? 'Enabled' : 'Disabled']),
          })}
        />
      </div>
    </div>
  )
}
