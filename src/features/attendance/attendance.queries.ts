import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'
import { readSessionCache, writeSessionCache } from '../../utils/sessionCache'

export interface AttendanceStatus {
  isClockedIn: boolean
  clockInTime: string | null
  workingHours: number
}

interface AttendanceData {
  is_clocked_in: boolean
  clock_in_time: string | null
  clock_out_time: string | null
  working_hours: number
  session_count?: number
  date: string
}

// payroll_v2/fapi/attendance.php (API #473, key-authenticated). It replaces the legacy /api/attendance/, which answers 500 "Unknown column
// 'pi.location_text'" on newecuenta (BUG-147), with the same actions and answers. Checked live 3 Dec 2026: ?action=status answers 200
// {is_clocked_in, clock_in_time, clock_out_time, working_hours, session_count, date}.
const ATTENDANCE = '/payroll_v2/fapi/attendance.php'
const STATUS_KEY = ['attendance', 'status']
const CACHE_KEY = 'attendance:status'

// Asked once per sign-in (kept for the browser session); clocking in or out refreshes it.
export function useAttendanceStatus() {
  return useQuery({
    queryKey: STATUS_KEY,
    queryFn: async (): Promise<AttendanceStatus> => {
      const data = await fapiGet<AttendanceData>(ATTENDANCE, { action: 'status' })
      const status = {
        isClockedIn: data.is_clocked_in,
        clockInTime: data.clock_in_time,
        workingHours: data.working_hours,
      }
      writeSessionCache(CACHE_KEY, status)
      return status
    },
    initialData: () => readSessionCache<AttendanceStatus>(CACHE_KEY),
    staleTime: Infinity,
    // A refusal of this call is not transient: fail once, the box then shows its normal state.
    retry: false,
  })
}

// POST ?action=clock_in takes { clock_in_note, shift_id? }, ?action=clock_out { clock_out_note, clock_in_id? }: the same bodies as the legacy
// route. A refusal (already clocked in / not clocked in) answers 409 with its message. Not run on live (it writes to the attendance ledger).
export function useClockIn() {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: async (note?: string) => {
      await fapiPost(ATTENDANCE, { clock_in_note: note ?? '' }, { action: 'clock_in' })
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: STATUS_KEY }),
  })
  return { mutateAsync: mutation.mutateAsync, isPending: mutation.isPending }
}

export function useClockOut() {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: async (note?: string) => {
      await fapiPost(ATTENDANCE, { clock_out_note: note ?? '' }, { action: 'clock_out' })
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: STATUS_KEY }),
  })
  return { mutateAsync: mutation.mutateAsync, isPending: mutation.isPending }
}
