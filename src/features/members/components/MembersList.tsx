import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { useAllMembers, type MemberRow } from '../members.queries'
import { LegacyLoadingCard, LegacyErrorCard } from '../../products/components/LegacyReportStates'

const PAGE_SIZES = [10, 25, 50, 100]

// "End Subscription" is a date the list prints as the backend formats it; a member is up to date when it is still ahead.
function endTime(m: MemberRow): number | null {
  const t = new Date(m.endOfSubscription).getTime()
  return Number.isNaN(t) ? null : t
}

const COLUMNS: DataColumn<MemberRow>[] = [
  { key: 'ref', header: 'Ref.', sort: true, value: (m) => m.ref, cell: (m) => <span className="text-text!">{m.ref}</span> },
  { key: 'firstname', header: 'First Name', sort: true, value: (m) => m.firstname },
  { key: 'lastname', header: 'Last Name', sort: true, value: (m) => m.lastname },
  { key: 'company', header: 'Company', sort: true, value: (m) => m.company },
  { key: 'login', header: 'Login', sort: true, value: (m) => m.login },
  { key: 'nature', header: 'Nature Of Member', sort: true, value: (m) => m.nature },
  { key: 'type', header: 'Type', sort: true, value: (m) => m.type },
  { key: 'email', header: 'Email', sort: true, value: (m) => m.email },
  { key: 'endOfSubscription', header: 'End Subscription', sort: true, value: (m) => m.endOfSubscription, cell: (m) => <span className="whitespace-nowrap">{m.endOfSubscription}</span> },
  { key: 'status', header: 'Status', sort: true, fit: true, value: (m) => m.status, cell: (m) => <span className="inline-block px-2 py-0.5 rounded text-xs font-medium bg-neutral-bg text-neutral-fg">{m.status}</span> },
]

// The classic list is adherents/list.php; its status and "filter" query words (statut=-1|0|1, filter=uptodate|outofdate) are the ones the
// Members area tiles link with, so the same links work here: ?status=-1 draft, ?status=1 validated, ?status=0 terminated, plus
// &filter=uptodate or &filter=outofdate on the validated ones. The table is the shared DataTable (browser mode).
export function MembersList() {
  const [params] = useSearchParams()
  const status = params.get('status')
  const validity = params.get('filter')
  const { data, isLoading, isError, error, refetch } = useAllMembers()

  // the address's status / validity words narrow the rows before the table's own search, sort and paging
  const rows = useMemo(() => {
    const now = Date.now()
    return (data?.rows ?? []).filter((m) => {
      // one status (-1, 1, 0) or several (the classic "New subscription" entry asks for -1,1)
      if (status !== null && !status.split(',').includes(String(m.statusCode))) return false
      if (validity === 'uptodate' || validity === 'outofdate') {
        const end = endTime(m)
        const upToDate = end !== null && end + 86_399_000 >= now
        if (m.statusCode !== 1 || (validity === 'uptodate') !== upToDate) return false
      }
      return true
    })
  }, [data, status, validity])

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
      {isLoading && <LegacyLoadingCard label="Loading members…" />}
      {isError && <LegacyErrorCard title="Couldn't load members" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />}

      {data && (
        <DataTable
          mode="client"
          columns={COLUMNS}
          rows={rows}
          initialQuery={{ per: PAGE_SIZES[1] }}
          perPageOptions={PAGE_SIZES}
          searchPlaceholder="Search"
          searchMatch={(m, q) => {
            const needle = q.trim().toLowerCase()
            return !needle || [m.ref, m.firstname, m.lastname, m.company, m.login, m.nature, m.type, m.email, m.status].some((v) => v.toLowerCase().includes(needle))
          }}
          getRowId={(m, i) => `${m.ref}-${i}`}
          emptyTitle="No Data Available In Table"
          exportTitle="Members"
          exportData={(matching) => ({
            headers: ['Ref', 'First Name', 'Last Name', 'Company', 'Login', 'Nature Of Member', 'Type', 'Email', 'End Subscription', 'Status'],
            rows: matching.map((m) => [m.ref, m.firstname, m.lastname, m.company, m.login, m.nature, m.type, m.email, m.endOfSubscription, m.status]),
          })}
        />
      )}
    </div>
  )
}
