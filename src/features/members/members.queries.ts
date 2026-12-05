import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// The members list is adherents/fapi/list.php (fapi only). The classic ajax_adherents_list.php handler and the list.php scrape are no longer read;
// items gain login (AN-164).
export interface MemberRow {
  ref: string
  firstname: string
  lastname: string
  company: string
  login: string
  type: string
  email: string
  endOfSubscription: string
  status: string
  // Physical / Moral, as the list prints the nature of the member.
  nature: string
  // -1 draft, 0 terminated (resiliated), 1 validated; the list filters on it.
  statusCode: number
}
// The status code is read back from the words of the API status label when the row has no numeric status.
function statusCodeOf(label: string): number {
  const s = label.toLowerCase()
  if (s.includes('draft')) return -1
  if (s.includes('resiliat') || s.includes('terminat')) return 0
  return 1
}

// adherents/fapi/list.php: the members as JSON, read page by page. Items carry login (AN-164).
interface FapiMember {
  ref?: string
  firstname?: string
  lastname?: string
  company?: string
  login?: string
  type?: { label?: string } | null
  email?: string
  subscription_end?: string
  status_label?: string
  nature?: string
  status?: number
}

// adherents/fapi/list.php answers status_label "Validated (waiting subscription)" for every validated member, whether or not a subscription was
// paid. The classic list prints "Up to date" for a validated member whose subscription end is still ahead and "Validated" for one with no
// subscription (checked on newecuenta, 6 Nov 2026, with two throwaway members: end 11/05/2027 -> "Up to date", no end date -> "Validated").
// A validated member whose end date has passed was not seen, so that one keeps the API's label.
export function listStatus(m: { status?: number | string; status_label?: string; subscription_end?: string | null }): string {
  const label = m.status_label ?? ''
  if (Number(m.status) !== 1) return label
  if (!m.subscription_end) return 'Validated'
  const end = new Date(m.subscription_end).getTime()
  return !Number.isNaN(end) && end + 86_399_000 >= Date.now() ? 'Up to date' : label
}

async function fetchAllMembersFapi(): Promise<{ rows: MemberRow[]; total: number }> {
  const rows: MemberRow[] = []
  let total = 0
  for (let page = 1; ; page++) {
    const d = await fapiGet<{ items?: FapiMember[]; pagination?: { total?: number; pages?: number } }>('/adherents/fapi/list.php', { page, limit: 100 })
    for (const m of d.items ?? [])
      rows.push({
        ref: m.ref ?? '',
        firstname: m.firstname ?? '',
        lastname: m.lastname ?? '',
        company: m.company ?? '',
        login: m.login ?? '',
        type: m.type?.label ?? '',
        email: m.email ?? '',
        endOfSubscription: m.subscription_end ?? '',
        status: listStatus(m),
        nature: m.nature === 'phy' ? 'Physical' : m.nature === 'mor' ? 'Moral' : (m.nature ?? ''),
        statusCode: typeof m.status === 'number' ? m.status : statusCodeOf(m.status_label ?? ''),
      })
    total = Number(d.pagination?.total) || rows.length
    if (page >= (Number(d.pagination?.pages) || 0)) break
  }
  return { rows, total }
}

export function useAllMembers() {
  return useQuery({ queryKey: ['members', 'all'], queryFn: fetchAllMembersFapi })
}

export function useMembersList(page: number, length: number) {
  const query = useAllMembers()
  const data = query.data
    ? { rows: query.data.rows.slice(page * length, (page + 1) * length), total: query.data.total, filtered: query.data.total }
    : undefined
  return { ...query, data }
}
