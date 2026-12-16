import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { mapClassicExpenseItem, type ExpenseReportRow, type FapiClassicExpenseItem } from '../expenseReports/expenseReportsList.queries'

// The four boxes of the classic HRM area (hrm/index.php, read on newecuenta with a classic session on 3 Dec 2026):
//   "Leave" + "Latest N modified leave requests"  -> GET holiday/fapi/list.php?mode=box (API #494, 4 Dec 2026): the box rows (last modified first,
//               3 rows), its title and the page's "Leave balance is N days." block. Two classic defects are not copied (backend's note): the
//               classic Ref column prints the row id and its Type column is blank (types filtered by the company country).
//   "Latest N modified expense reports"           -> expensereport/fapi/list.php, 3 rows (the classic shortlist size). Not verified: the order
//               (the classic takes the latest MODIFIED reports; list.php answers any sort value the same way and no report exists on newecuenta).
//   "Latest N modified candidatures"              -> GET recruitment/fapi/candidatures.php (mode=box, API #495): the classic SQL, 3 rows.
// newecuenta holds no leave request and no candidature (4 Dec 2026): the row cells follow the documented items, not seen on live data.

export const HRM_SHORTLIST = 3

// "2026-12-08" -> "12/08/2026" (the instance's date format).
export function boxDate(v: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v ?? '')
  return m ? `${m[2]}/${m[3]}/${m[1]}` : (v ?? '')
}

export interface HrmLeaveRow {
  id: number
  ref: string
  employee: string
  type: string
  from: string
  to: string
  modified: string
  status: string
}

export interface HrmLeaveBox {
  title: string
  balanceDays: string
  rows: HrmLeaveRow[]
}

interface FapiLeaveBoxItem {
  id: number
  ref?: string | null
  employee?: string | null
  type_label?: string | null
  date_debut?: string | null
  date_fin?: string | null
  start_half_label?: string | null
  end_half_label?: string | null
  date_modified?: string | null
  status_label_short?: string | null
  status_label?: string | null
}

interface FapiLeaveBox {
  title?: string
  items?: FapiLeaveBoxItem[]
  balance?: { total?: number | string | null } | null
}

const withHalf = (date: string | null | undefined, half: string | null | undefined) => [boxDate(date), half ?? ''].filter(Boolean).join(' ')

export function mapLeaveBox(d: FapiLeaveBox): HrmLeaveBox {
  const rows = (d.items ?? []).map((i) => ({
    id: i.id,
    ref: i.ref ?? String(i.id),
    employee: i.employee ?? '',
    type: i.type_label ?? '',
    from: withHalf(i.date_debut, i.start_half_label),
    to: withHalf(i.date_fin, i.end_half_label),
    modified: boxDate(i.date_modified),
    status: i.status_label_short ?? i.status_label ?? '',
  }))
  const total = Number(d.balance?.total) || 0
  return { title: d.title ?? `Latest ${rows.length} modified leave requests`, balanceDays: String(Math.round(total * 1e5) / 1e5), rows }
}

export function useHrmLeaveBox() {
  return useQuery({
    queryKey: ['users', 'hrmArea', 'leaveBox'],
    queryFn: async ({ signal }) => mapLeaveBox(await fapiGet<FapiLeaveBox>('/holiday/fapi/list.php', { mode: 'box' }, signal)),
    staleTime: 1000 * 60,
  })
}

export interface HrmCandidatureRow {
  id: number
  ref: string
  name: string
  modified: string
  status: string
}

interface FapiCandidatureItem {
  id: number
  ref?: string | null
  name?: string | null
  date_modified?: string | null
  status_label_short?: string | null
  status_label?: string | null
}

export function mapCandidatureBox(d: { title?: string; items?: FapiCandidatureItem[] }): { title: string; rows: HrmCandidatureRow[] } {
  const rows = (d.items ?? []).map((i) => ({
    id: i.id,
    ref: i.ref ?? String(i.id),
    name: i.name ?? '',
    modified: boxDate(i.date_modified),
    status: i.status_label_short ?? i.status_label ?? '',
  }))
  return { title: d.title ?? `Latest ${HRM_SHORTLIST} modified candidatures`, rows }
}

export function useHrmCandidatureBox() {
  return useQuery({
    queryKey: ['users', 'hrmArea', 'candidatureBox'],
    queryFn: async ({ signal }) => mapCandidatureBox(await fapiGet('/recruitment/fapi/candidatures.php', { mode: 'box' }, signal)),
    staleTime: 1000 * 60,
  })
}

export function useLatestExpenseReports() {
  return useQuery({
    queryKey: ['users', 'hrmArea', 'latestExpenseReports'],
    queryFn: async (): Promise<ExpenseReportRow[]> =>
      (await fapiGet<{ items: FapiClassicExpenseItem[] }>('/expensereport/fapi/list.php', { limit: HRM_SHORTLIST, sort: 'tms', direction: 'desc' })).items.slice(0, HRM_SHORTLIST).map(mapClassicExpenseItem),
    staleTime: 1000 * 60,
  })
}
