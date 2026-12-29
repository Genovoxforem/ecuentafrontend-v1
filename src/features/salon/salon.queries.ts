import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { salonGet } from './salon.api'

// GET custom/salon/fapi/index.php?action=boot — the signed-in user, their rights and the module's switches.
export interface SalonBoot {
  ok: boolean
  module?: { name: string; version: string }
  user: { id: number; login: string; name: string; admin: boolean }
  rights: Record<string, boolean | string>
  flags?: Record<string, unknown>
}

export const useSalonBoot = () => useQuery({ queryKey: ['salon', 'boot'], queryFn: () => salonGet<SalonBoot>('boot'), staleTime: 5 * 60_000, retry: false })

// action=dashboard: the four counters of the Dashboard.
export interface SalonDashboardStats {
  today_appointments: number
  upcoming: number
  completed_today: number
  booked_value_today: number
  branches: number
  staff: number
  services: number
}
export const useSalonDashboard = () => useQuery({ queryKey: ['salon', 'dashboard'], queryFn: () => salonGet<SalonDashboardStats>('dashboard'), staleTime: 30_000 })

// action=calendar&start=&end=: the appointments of a period. The row fields the classic Dashboard reads: id, start (HH:MM), status, client_name, lines [{label}].
export interface SalonAppointment {
  id: number
  start: string
  status: string
  client_name?: string | null
  lines?: Array<{ label: string }>
}
export const useSalonDay = (day: string) =>
  useQuery({ queryKey: ['salon', 'calendar', day], queryFn: () => salonGet<{ appointments: SalonAppointment[] }>('calendar', { start: day, end: day }), staleTime: 30_000 })

// action=inventory: the salon's tracked items. Fields read by the classic Dashboard: label, stock, alert, low, type.
export interface SalonInventoryItem {
  label: string
  stock: number
  alert?: number
  low?: boolean
  type?: string
}
export interface SalonInventory {
  items: SalonInventoryItem[]
  low_count: number
  total_count: number
}
export const useSalonInventory = () => useQuery({ queryKey: ['salon', 'inventory'], queryFn: () => salonGet<SalonInventory>('inventory'), staleTime: 60_000 })

// The four "needs attention" sources of the Dashboard.
export const useSalonReviewStats = () => useQuery({ queryKey: ['salon', 'reviewStats'], queryFn: () => salonGet<{ pending_moderation: number }>('reviewStats'), staleTime: 60_000 })
export const useSalonRequests = () => useQuery({ queryKey: ['salon', 'requestList'], queryFn: () => salonGet<{ requests: unknown[] }>('requestList', { state: 'PENDING' }), staleTime: 60_000 })
export const useSalonWaitlist = () => useQuery({ queryKey: ['salon', 'waitlistList'], queryFn: () => salonGet<{ waitlist: unknown[] }>('waitlistList', { state: 'WAITING' }), staleTime: 60_000 })

// Any read of the Salon API by action name (the classic screens each call a handful). `placeholderData` keeps the previous page on screen while the next one loads.
export const useSalonQuery = <T>(action: string, params: Record<string, string | number | undefined> = {}, enabled = true) =>
  useQuery({ queryKey: ['salon', action, params], queryFn: () => salonGet<T>(action, params), enabled, staleTime: 30_000, placeholderData: keepPreviousData })
