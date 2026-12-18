import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'

// "Financial Closing" (classic accountancy/closure/financialvalidate.php?year=YYYY), on accountancy/fapi/financial_closure.php since 3 Dec 2026 (GL-2):
//   GET ?year=  -> {fiscal_year_ending (the closing of the year, or null), months [12 x {month, label, movements, unvalidated, closed, tickable,
//                  pending [{group, group_label, label, count, target}]}], form {date_start, author_id, validator_id, note_public, status},
//                  options.users {author, validator}, actions {create, update, approve, approve_blocked_reason, buttons}}
//                  (equal to the classic page for 2026 and for 2025 without a closing: backend check)
//   POST action=create | update {year, date_start, author, validator, months[], monthyear[], note_public}; approve {year, approvedby}
// The classic page is no longer read or posted to. newecuenta already has the 2026 closing (id 1, created by an empty POST on 12 Nov 2026):
// no write is tested on it without the owner's approval.

// One line of a month's "pending" dialog, e.g. "Customer Invoice Binding" (2) or "Sales Journal" (0).
export interface FinancialClosurePendingItem {
  label: string
  count: number
}

export interface FinancialClosurePendingGroup {
  title: string // "Binding (Pending)" / "Journal (Pending)"
  items: FinancialClosurePendingItem[]
}

export interface FinancialClosureMonth {
  value: string // "1".."12"
  label: string // "Jan-2026"
  movements: string
  unvalidated: string // the number the classic page prints in red brackets
  // Ticked: a month already part of this year's closing.
  checked: boolean
  pending: FinancialClosurePendingGroup[]
  // How many documents / lines the pending groups still hold, and the month's first day.
  pendingTotal?: number
  from?: string
}

// A year-end closing already recorded for the year (the page then offers Update / Approve).
export interface FinancialClosureExisting {
  id: string
  approval: string // "Approved" / "Pending Approval"
  workStatus: string // "Started" / "Pending" / "Completed"
}

export type FinancialClosureAction = 'validate' | 'update' | 'approve'

export interface FinancialClosureForm {
  token: string
  year: string
  hidden: Record<string, string>
  months: FinancialClosureMonth[]
  monthYears: string[]
  startDate: string // mm/dd/yyyy, may be empty
  authors: { value: string; label: string }[]
  author: string
  validators: { value: string; label: string }[]
  validator: string
  note: string
  existing: FinancialClosureExisting | null
  // "Create Year Ending" (validate) while there is no closing, "Update Year Ending" and "Approve" once there is.
  actions: { action: FinancialClosureAction; label: string }[]
  // why Approve is refused (e.g. "Some of the Month are Pending For Binding In 2026"), '' when it is allowed
  approveBlockedReason: string
  // The year's ledger per journal, and who started the closing.
  journals?: { code: string; documents: number; debit: number; credit: number }[]
  startedBy?: string
  startedOn?: string
}

/* eslint-disable @typescript-eslint/no-explicit-any */
const usDate = (iso: string | null | undefined) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '')
  return m ? `${m[2]}/${m[3]}/${m[1]}` : ''
}
const isoDate = (us: string) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(us)
  return m ? `${m[3]}-${m[1]}-${m[2]}` : us
}
const users = (u: any) => ((u?.items ?? []) as any[]).filter((i) => !i.empty && Number(i.id) > 0).map((i) => ({ value: String(i.id), label: String(i.label) }))

export function mapFinancialClosure(d: any, year: string): FinancialClosureForm {
  const months: FinancialClosureMonth[] = (d.months ?? []).map((m: any) => {
    const groups: FinancialClosurePendingGroup[] = []
    for (const p of m.pending ?? []) {
      let g = groups.find((x) => x.title === p.group_label)
      if (!g) groups.push((g = { title: p.group_label, items: [] }))
      g.items.push({ label: p.label, count: Number(p.count) || 0 })
    }
    const pendingTotal = groups.reduce((sum, g) => sum + g.items.reduce((s, i) => s + i.count, 0), 0)
    return { value: String(m.month), label: m.label, movements: String(m.movements ?? 0), unvalidated: String(m.unvalidated ?? 0), checked: !!m.closed, pending: groups, pendingTotal, from: m.period?.from ?? '' }
  })
  const fye = d.fiscal_year_ending
  const status = d.form?.status ?? {}
  const buttons: Array<{ action: string; label: string }> = d.actions?.buttons ?? []
  return {
    token: '',
    year,
    hidden: {},
    months,
    monthYears: months.map(() => year),
    startDate: usDate(d.form?.date_start),
    authors: users(d.options?.users?.author),
    author: d.form?.author_id ? String(d.form.author_id) : '',
    validators: users(d.options?.users?.validator),
    validator: d.form?.validator_id ? String(d.form.validator_id) : '',
    note: d.form?.note_public ?? '',
    existing: fye ? { id: String(fye.id), approval: status.approval_label ?? '', workStatus: status.work_status_label ?? '' } : null,
    actions: buttons.map((b) => ({ action: (b.action === 'create' ? 'validate' : b.action) as FinancialClosureAction, label: b.label })),
    approveBlockedReason: d.actions?.approve ? '' : (d.actions?.approve_blocked_reason ?? ''),
    journals: ((d.journals ?? []) as any[]).map((j) => ({ code: String(j.code_journal), documents: Number(j.documents) || 0, debit: Number(j.debit) || 0, credit: Number(j.credit) || 0 })),
    startedBy: d.closing_details?.exists ? String(d.closing_details.created_by ?? '') : '',
    startedOn: d.closing_details?.exists ? String(d.closing_details.date ?? '') : '',
  }
}

const PATH = '/accountancy/fapi/financial_closure.php'

export function useFinancialClosureForm(year: number) {
  return useQuery({
    queryKey: ['generalLedger', 'financialClosureForm', year],
    queryFn: async () => mapFinancialClosure(await fapiGet<any>(PATH, { year }), String(year)),
    staleTime: 0,
  })
}

export interface FinancialClosureInput {
  form: FinancialClosureForm
  action: FinancialClosureAction
  months: string[] // ticked month values
  startDate: string // mm/dd/yyyy
  author: string
  validator: string
  note: string
}

// The page's three buttons: create (the classic "validate"), update, approve. approve takes the year and the approving user (the validator chosen on
// the form). Every refusal (422 / 409 with the reason) comes back from fapiPost as an error with the backend's message.
export function closureBody(i: FinancialClosureInput): Record<string, unknown> {
  const year = Number(i.form.year)
  if (i.action === 'approve') return { action: 'approve', year, approvedby: Number(i.validator) || undefined }
  return {
    action: i.action === 'validate' ? 'create' : 'update',
    year,
    date_start: isoDate(i.startDate),
    author: Number(i.author) || undefined,
    validator: Number(i.validator) || undefined,
    months: i.months.map(Number),
    monthyear: i.months.map(() => year),
    note_public: i.note,
  }
}

export function useSubmitFinancialClosure() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (i: FinancialClosureInput): Promise<string> => {
      const body = closureBody(i)
      const d = await fapiPost<any>(PATH, body, { action: String(body.action) })
      return typeof d?.message === 'string' ? d.message : i.action === 'approve' ? 'The year-end closing is approved.' : 'The year-end closing is saved.'
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['generalLedger'] }),
  })
}
