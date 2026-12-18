import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { formatDateTimeAmPm, formatServerDateTime } from '../../utils/format'

// The Job Cards pages (Ticket menu "Intervention", live fichinter/app.php): every job card from fichinter/fapi/list.php. The live app's own
// app/api/app_dashboard.php, app_list.php and app_recurring.php take the browser session only, so figures are worked out from these rows.

export interface JobCardRow {
  id: number
  ref: string
  company: string
  companyId: number | null
  description: string
  allottedTo: string
  allottedToId: number | null
  dateIn: string
  dateOut: string
  createdBy: string
  createdOn: string
  status: string
  // 0 draft, 1 validated, 2 billed, 3 done
  statusBadge: number | null
  vehicle: string
  projectId: number
  contractId: number
  seconds: number
  // local calendar days (YYYY-MM-DD), '' when not set; used by the date filters and the month figures
  createdDay: string
  inDay: string
  outDay: string
}

// fichinter/fapi/list.php: items gain in_datetime/out_datetime/created_by/created_on (AN-165).
// job_alloted_to {id, name} is the user of llx_fichinter.user_input (the classic "Job Alloted To" select; backend fix 30 Nov 2026, it was wrongly read as a contact assignment) and
// vehicle is vehicle_input; both null/empty when none is set.
interface FapiJobCard {
  id?: number
  ref?: string
  party?: { id?: number | null; name?: string } | null
  status?: number
  status_label?: string
  description?: string | null
  date_creation?: string | number
  in_datetime?: string | number | null
  out_datetime?: string | number | null
  job_alloted_to?: { id?: number | null; name?: string | null } | null
  vehicle?: string | null
  created_by?: string
  created_on?: string | number
  project_id?: number | null
  contract_id?: number | null
  duration_seconds?: number | null
}

function formatJobCardDateTime(val: string | number | null | undefined): string {
  if (!val) return ''
  if (typeof val === 'number') {
    const d = new Date(val < 1e11 ? val * 1000 : val)
    return Number.isNaN(d.getTime()) ? '' : formatDateTimeAmPm(d)
  }
  if (/^\d{2}\/\d{2}\/\d{4}/.test(val)) return val
  return formatServerDateTime(val)
}

const pad = (n: number) => String(n).padStart(2, '0')
export const dayOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

// the answer sends times as unix seconds or as "YYYY-MM-DD HH:MM:SS"
function calendarDay(val: string | number | null | undefined): string {
  if (!val) return ''
  if (typeof val === 'number') return dayOf(new Date(val < 1e11 ? val * 1000 : val))
  const us = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(val)
  if (us) return `${us[3]}-${us[1]}-${us[2]}`
  return val.slice(0, 10)
}

async function fetchJobCardsFapi(): Promise<JobCardRow[]> {
  const rows: JobCardRow[] = []
  for (let page = 1; ; page++) {
    const d = await fapiGet<{ items?: FapiJobCard[]; pagination?: { total?: number; pages?: number } }>('/fichinter/fapi/list.php', { page, limit: 100 })
    for (const j of d.items ?? [])
      rows.push({
        id: Number(j.id),
        ref: j.ref ?? '',
        company: j.party?.name ?? '',
        companyId: j.party?.id ?? null,
        description: j.description ?? '',
        allottedTo: j.job_alloted_to?.name ?? '',
        allottedToId: j.job_alloted_to?.id ?? null,
        dateIn: formatJobCardDateTime(j.in_datetime),
        dateOut: formatJobCardDateTime(j.out_datetime),
        createdBy: j.created_by ?? '',
        createdOn: formatJobCardDateTime(j.created_on ?? j.date_creation),
        status: j.status_label ?? '',
        statusBadge: j.status ?? null,
        vehicle: j.vehicle ?? '',
        projectId: Number(j.project_id) || 0,
        contractId: Number(j.contract_id) || 0,
        seconds: Number(j.duration_seconds) || 0,
        createdDay: calendarDay(j.created_on ?? j.date_creation),
        inDay: calendarDay(j.in_datetime),
        outDay: calendarDay(j.out_datetime),
      })
    if (page >= (Number(d.pagination?.pages) || 0)) break
  }
  return rows
}

export function useJobCards() {
  return useQuery({
    queryKey: ['job-cards', 'list'],
    queryFn: fetchJobCardsFapi,
    staleTime: 1000 * 30,
  })
}
