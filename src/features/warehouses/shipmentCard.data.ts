import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// The live Shipment card (expedition/card.php, drawn by expedition/js/card-spa.js from the session-only
// expedition/api/card_spa.php) read from its key twin expedition/fapi/card.php (GET, 29 Dec 2026: SH2612-0001 answers the
// same ref, status, customer, order, dates, tracking number and lines as card_spa.php?action=load).

export interface ShipmentCardLine {
  id: number
  product: { id: number; ref: string; label: string; uses_lots?: boolean } | null
  description: string
  qty_shipped: number
  qty_ordered: number
  warehouse: { id: number; ref: string; label: string } | null
  batches: { batch?: string; qty?: number }[]
}

export interface ShipmentCard {
  shipment: {
    id: number
    ref: string
    ref_customer: string
    status: number
    status_label: string
    billed: boolean
    customer: { id: number; name: string; address: string; zip: string; town: string } | null
    origin: { type: string; id: number; ref: string } | null
    tracking: { shipping_method: string | null; tracking_number: string | null; tracking_url: string | null }
    dates: { creation: string | null; validation: string | null; delivery_planned: string | null }
    measures: { weight: number | null; width: number | null; height: number | null; depth: number | null }
    note_public: string
    note_private: string
  }
  lines: ShipmentCardLine[]
}

export function useShipmentCard(id: number) {
  return useQuery({
    queryKey: ['shipment-card', id],
    queryFn: ({ signal }) => fapiGet<ShipmentCard>('/expedition/fapi/card.php', { id }, signal),
    enabled: id > 0,
  })
}

// The customer's email and phone, which the live card prints under the customer (card.php sends only name and address).
export function useShipmentCustomer(socid: number) {
  return useQuery({
    queryKey: ['shipment-card-customer', socid],
    queryFn: ({ signal }) => fapiGet<{ email?: string | null; phone?: string | null }>('/societe/fapi/get.php', { id: socid }, signal),
    enabled: socid > 0,
    staleTime: 60_000,
  })
}

// product/stock/fapi/flow_track.php (API #682): the "Stock tracking" panel live mounts under the shipment lines
// (product/stock/js/stock-flow.js).
export type FlowState = 'released' | 'partial' | 'pending' | 'none'
export interface FlowDoc { id: number; type: string; role: string; ref: string; url?: string }
export interface StockFlow {
  document: FlowDoc & { status: number }
  side: 'sale' | 'purchase'
  state: FlowState
  rule: { code: string; text: string }
  over_moved: boolean
  lines: {
    product_id: number
    product_ref: string
    product_label: string
    ordered: number
    invoiced: number
    delivered: number
    this_document: number
    moved_total: number
    moved_by_this: number
    moved_by_invoice: number
    moved_by_delivery: number
    moved_by_order: number
    pending: number
    over_moved: number
    state: FlowState
  }[]
  movements: {
    id: number
    date: string
    product_ref: string
    warehouse: string | null
    batch: string | null
    qty: number
    stock_before: number
    stock_after: number
    reversal: boolean
    document: FlowDoc | null
    user: string
  }[]
  timeline: { date: string; event: string; document: FlowDoc | null; products: number | null; qty: number | null }[]
}

export function useStockFlow(type: string, id: number) {
  return useQuery({
    queryKey: ['stock-flow', type, id],
    queryFn: ({ signal }) => fapiGet<StockFlow>('/product/stock/fapi/flow_track.php', { type, id }, signal),
    enabled: id > 0,
  })
}
