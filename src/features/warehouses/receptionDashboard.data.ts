import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// The live Receptions dashboard (reception/index.php#/dashboard) reads reception/fapi/dashboard.php with an optional
// date_start / date_end (reception creation date): by_status, pending_dispatch ("Awaiting lines"), pending_processing
// ("Awaiting processing"), orders_to_receive, recent receptions, top_suppliers and by_month (last 12 months).
export interface ReceptionDashboard {
  byStatus: { draft: number; validated: number; closed: number; cancelled: number; total: number }
  pendingDispatch: number
  pendingProcessing: number
  ordersToReceive: number
  recent: { id: number; ref: string; socid: number; company: string; status: number; dateCreation: string }[]
  topSuppliers: { socid: number; company: string; receptions: number }[]
  byMonth: { month: string; receptions: number }[]
}

const n = (v: unknown) => Number(v) || 0

export function useReceptionDashboard(dateStart: string, dateEnd: string) {
  return useQuery({
    queryKey: ['warehouses', 'receptionDashboard', dateStart, dateEnd],
    queryFn: async ({ signal }): Promise<ReceptionDashboard> => {
      const d = await fapiGet<any>('/reception/fapi/dashboard.php', { date_start: dateStart, date_end: dateEnd }, signal)
      const s = d.by_status ?? {}
      return {
        byStatus: { draft: n(s.draft), validated: n(s.validated), closed: n(s.closed), cancelled: n(s.cancelled), total: n(s.total) },
        pendingDispatch: n(d.pending_dispatch),
        pendingProcessing: n(d.pending_processing),
        ordersToReceive: n(d.orders_to_receive),
        recent: ((d.recent ?? []) as any[]).map((x) => ({
          id: n(x.id),
          ref: String(x.ref ?? ''),
          socid: n(x.socid),
          company: String(x.company ?? ''),
          status: n(x.status),
          dateCreation: String(x.date_creation ?? ''),
        })),
        topSuppliers: ((d.top_suppliers ?? []) as any[]).map((x) => ({ socid: n(x.socid), company: String(x.company ?? ''), receptions: n(x.receptions) })),
        byMonth: ((d.by_month ?? []) as any[]).map((m) => ({ month: String(m.month ?? ''), receptions: n(m.receptions) })),
      }
    },
    placeholderData: keepPreviousData,
  })
}
