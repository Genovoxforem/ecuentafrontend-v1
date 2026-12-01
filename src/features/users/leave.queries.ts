import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchLegacyDocument, legacyMissingContentError } from '../../shared/legacyHtmlFetch'
import { parseLeaveCard, type LeaveCard } from './leaveCardParser'
import type { HolidayStats, HolidayRequestRow } from './holiday.types'
import {
  loadHolidayStats,
  loadLeaveRequests,
  loadLeaveCreateForm,
  createLeaveRequestFapi,
  type LeaveCreateForm,
  type LeaveFormOption,
  type LeaveType,
  type LeaveDayPortion,
  type NewLeaveRequestInput,
} from './leaveFapi'

export type { LeaveCreateForm, LeaveFormOption, LeaveType, LeaveDayPortion, NewLeaveRequestInput }

// Reused by the Payroll module (see modules/payroll/PayrollLeaveListModule.tsx
// / PayrollLeaveRequestModule.tsx) rather than duplicated — this same data
// backs both `/users-dashboard/hrm/leave/*` and `/payroll/leave-request` +
// `/payroll/all-leave-request`. Real backend pages: holiday/card.php
// (leftmenu=leave_rqst_obj, "New leave request") and holiday/list.php
// (leftmenu=corehr_object, "Holiday Management").

async function fetchLeaveTypesFapi(): Promise<LeaveType[]> {
  return (await loadLeaveCreateForm()).leaveTypes
}

// Fetches leave/holiday types from holiday/fapi/leave.php?action=form (#393): the 5 types of the live instance equal the classic select.
// Replaces the hardcoded LEAVE_TYPES array — the dictionary varies per install, so it must come from the backend.
export function useLeaveTypes() {
  return useQuery({
    queryKey: ['users', 'leave-types'],
    queryFn: fetchLeaveTypesFapi,
    staleTime: 1000 * 60 * 10,
  })
}

// ── Holiday Management: the stat cards and the requests come from payroll/fapi/leave_list.php (leaveFapi.ts). The request, its card and
// the create form are still the holiday/ pages (holiday/card.php): leave_detail.php is documented from code only, with no leave request on the
// instance to compare its fields with the card, and its writers (create, approve, refuse, cancel) only answer a plan.

export function useHolidayStats() {
  return useQuery({
    queryKey: ['users', 'holiday', 'stats'],
    queryFn: (): Promise<HolidayStats> => loadHolidayStats(),
  })
}

// '' = no status filter (the real page's own default, unfiltered view).
export type HolidaySearchStatus = '' | '1' | '2' | '3' | '4' | '5'

export interface HolidayListInput {
  from: string // yyyy-mm-dd
  to: string // yyyy-mm-dd
  status: HolidaySearchStatus
}

export function useHolidayRequests(input: HolidayListInput) {
  return useQuery({
    queryKey: ['users', 'holiday', 'list', input],
    queryFn: (): Promise<HolidayRequestRow[]> => loadLeaveRequests(input),
  })
}

// ── New leave request: holiday/fapi/leave.php (#393), JSON only (the classic holiday/card.php scrape and POST were removed 20 Nov 2026: the endpoint answers on
// newecuenta, form checked live). Known gap: employees lists the signed-in user only, where the classic select offers 5.

// The leave create form: who a request can be made for, the leave
// types (with the ids the backend expects), approvers, per-type balances, and permissions.
// Served by holiday/fapi/leave.php?action=form (#393).
export function useLeaveCreateForm() {
  return useQuery({
    queryKey: ['users', 'holiday', 'createForm'],
    queryFn: loadLeaveCreateForm,
    staleTime: 1000 * 60 * 5,
  })
}

// Submits a new leave request via holiday/fapi/leave.php?action=create (#393), which validates via the Holiday ORM (create + validate, hierarchy-gated,
// overlap-guarded). Not run live (a write).
export function useCreateLeaveRequest() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: NewLeaveRequestInput) => createLeaveRequestFapi(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users', 'holiday'] })
    },
  })
}

// Real holiday/card.php?id=N — see leaveCardParser.ts. A missing/forbidden id
// renders the page without the card, which comes back as an error.
export function useLeaveCard(id: string | undefined) {
  return useQuery({
    queryKey: ['users', 'holiday', 'card', id],
    queryFn: async (): Promise<LeaveCard> => {
      const doc = await fetchLegacyDocument('/holiday/card.php', new URLSearchParams({ id: id! }))
      const card = parseLeaveCard(doc)
      if (!card) throw legacyMissingContentError(doc, 'Leave request not found.')
      return card
    },
    enabled: !!id && /^\d+$/.test(id),
  })
}
