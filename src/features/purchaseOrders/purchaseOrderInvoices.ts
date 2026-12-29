import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// GET fourn/commande/fapi/invoices.php?id= (API #685, newecuenta 29 Dec 2026): the vendor invoices a
// purchase order already has (newest first, credit notes and abandoned ones left out) and the lines
// still to invoice. Live card-spa-v2.js reads it before "Create invoice" so a second invoice is not
// made by mistake.
export type OrderInvoiceStatus = 'draft' | 'validated' | 'paid'

export interface OrderInvoice {
  id: number
  ref: string
  refSupplier: string
  date: string
  status: OrderInvoiceStatus
  totalTtc: number
}

export interface OrderInvoices {
  id: number
  ref: string
  billed: boolean
  complete: boolean
  invoices: OrderInvoice[]
  remaining: { lineId: number; qty: number }[]
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function mapOrderInvoices(d: any): OrderInvoices {
  return {
    id: Number(d?.id) || 0,
    ref: String(d?.ref ?? ''),
    billed: Boolean(d?.billed),
    complete: Boolean(d?.complete),
    invoices: (d?.invoices ?? []).map((i: any) => ({
      id: Number(i.id) || 0,
      ref: String(i.ref ?? ''),
      refSupplier: String(i.ref_supplier ?? ''),
      date: String(i.date ?? ''),
      status: (['draft', 'validated', 'paid'].includes(i.status) ? i.status : 'draft') as OrderInvoiceStatus,
      totalTtc: Number(i.total_ttc) || 0,
    })),
    remaining: (d?.remaining ?? []).map((r: any) => ({ lineId: Number(r.line_id) || 0, qty: Number(r.qty) || 0 })),
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export function useOrderInvoices(id: string, enabled: boolean) {
  return useQuery({
    queryKey: ['purchase-order-invoices', id],
    queryFn: async ({ signal }) => mapOrderInvoices(await fapiGet<unknown>('/fourn/commande/fapi/invoices.php', { id }, signal)),
    enabled: enabled && !!id,
    // Read fresh every time the dialog opens: another user may have invoiced the order meanwhile.
    staleTime: 0,
    gcTime: 0,
    retry: false,
  })
}
