import { hrmGet } from './hrm.api'
import type { AbsenceReasonOption, MarkAttendanceRow, ShiftOption } from './markAttendanceParser'

// payroll/fapi/mark_attendance.php exists on newecuenta (401 without a key, checked 28 Nov 2026) but its answer is not documented.
// These readers ask it for the shape written in docs/payroll-list-fapi-shape.md (section 2) and return null for any other answer,
// so the callers keep reading the classic page until the backend answers in that shape. Nothing is guessed into the screen.

interface FapiAttendanceRow {
  kind?: unknown
  employee_id?: unknown
  name?: unknown
  designation?: unknown
  message?: unknown
  clock_in?: unknown
  clock_out?: unknown
  attendance_id?: unknown
  shift_id?: unknown
  holiday_tbl_id?: unknown
  requested_leave?: unknown
}

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const hhmm = (v: unknown) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(str(v).trim())
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : ''
}
const isOptions = (v: unknown): v is Array<{ value: unknown; label: unknown }> =>
  Array.isArray(v) && v.every((o) => o && typeof o === 'object' && 'value' in o && 'label' in o)

export async function fetchMarkAttendanceRowsFapi(date: string, entityType: string): Promise<{ rows: MarkAttendanceRow[]; reasonOptions: AbsenceReasonOption[] } | null> {
  const d = await hrmGet<{ rows?: unknown; reason_options?: unknown }>('mark_attendance', { action: 'rows', date, entity_type: entityType, employee: 'All' })
  if (!Array.isArray(d?.rows)) return null
  const rows: MarkAttendanceRow[] = []
  for (const r of d.rows as FapiAttendanceRow[]) {
    const employeeId = Number(r.employee_id)
    if (!Number.isFinite(employeeId) || (r.kind !== 'unmapped' && r.kind !== 'assignable')) return null
    if (r.kind === 'unmapped') rows.push({ kind: 'unmapped', employeeId, name: str(r.name), designation: str(r.designation), message: str(r.message) })
    else
      rows.push({
        kind: 'assignable',
        employeeId,
        name: str(r.name),
        designation: str(r.designation),
        clockIn: hhmm(r.clock_in),
        clockOut: hhmm(r.clock_out),
        attendanceId: str(r.attendance_id),
        shiftId: str(r.shift_id),
        holidayTblId: str(r.holiday_tbl_id),
        requestedLeave: str(r.requested_leave),
      })
  }
  const reasonOptions = isOptions(d.reason_options) ? d.reason_options.map((o) => ({ value: str(o.value), label: str(o.label) })) : []
  return { rows, reasonOptions }
}

export async function fetchAssignShiftOptionsFapi(): Promise<ShiftOption[] | null> {
  const d = await hrmGet<{ shifts?: unknown }>('mark_attendance', { action: 'shift_options' })
  return isOptions(d?.shifts) ? d.shifts.map((o) => ({ value: str(o.value), label: str(o.label) })) : null
}
