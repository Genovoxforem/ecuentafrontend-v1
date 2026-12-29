/* eslint-disable @typescript-eslint/no-explicit-any */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'
import { fapi } from '../../api/axios'

// The live Landed Cost pages (expensereport/landedcostbilled.php = allocate, fourn/facture/landedcostlist.php = register),
// rebuilt on newecuenta 29 Dec 2026 (fourn/facture/js/landed-cost.js). Data only from fourn/facture/fapi/landed_costs.php
// and landed_cost_options.php (API #683). Field names are the ones live's script reads.
const API = '/fourn/facture/fapi/landed_costs.php'
const OPT = '/fourn/facture/fapi/landed_cost_options.php'

export type LcMethod = 'qty' | 'value' | 'weight'
export const LC_METHODS: Record<LcMethod, string> = { qty: 'Quantity', value: 'Value', weight: 'Weight' }
export const lcMoney = (n: number, dec = 2) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: dec })
export const lcPct = (n: number | null) => (n == null ? '—' : `${n.toLocaleString('en-US', { maximumFractionDigits: 2 })} %`)
export const methodName = (m: string) => LC_METHODS[m as LcMethod] ?? m

export interface LcInvoiceRef {
  id: number
  ref: string
  refSupplier: string
  date: string
}
export interface LcProduct {
  id: number
  ref: string
  label: string
}
export interface LcSourceRef {
  kind: 'invoice' | 'expense'
  id: number
  ref: string
}

const invoiceOf = (i: any): LcInvoiceRef => ({ id: Number(i?.id) || 0, ref: String(i?.ref ?? ''), refSupplier: String(i?.ref_supplier ?? ''), date: String(i?.date ?? '') })
const productOf = (p: any): LcProduct => ({ id: Number(p?.id) || 0, ref: String(p?.ref ?? ''), label: String(p?.label ?? '') })
const sourceOf = (s: any): LcSourceRef | null => (s && s.id ? { kind: s.kind === 'expense' ? 'expense' : 'invoice', id: Number(s.id), ref: String(s.ref ?? '') } : null)

/* ---------- pickers ---------- */

export interface LcTarget {
  id: number
  ref: string
  refSupplier: string
  supplier: string
  date: string
  goodsLines: number
  goodsTotalHt: number
  landedTotal: number
}

/** "1. Goods invoice": validated vendor invoices with goods (landed_cost_options.php?targets=1&search=). */
export function useLcTargets(search: string, enabled: boolean) {
  return useQuery({
    queryKey: ['warehouses', 'landedCost', 'targets', search],
    enabled,
    queryFn: async ({ signal }): Promise<LcTarget[]> => {
      const d = await fapiGet<any>(OPT, { targets: 1, search }, signal)
      return ((d.targets ?? []) as any[]).map((t) => ({
        id: Number(t.id),
        ref: String(t.ref ?? ''),
        refSupplier: String(t.ref_supplier ?? ''),
        supplier: String(t.supplier ?? ''),
        date: String(t.date ?? ''),
        goodsLines: Number(t.goods_lines) || 0,
        goodsTotalHt: Number(t.goods_total_ht) || 0,
        landedTotal: Number(t.landed_total) || 0,
      }))
    },
  })
}

export interface LcSource {
  kind: 'invoice' | 'expense'
  id: number
  ref: string
  label: string
  supplier: string
  date: string
  amount: number
  used: number
  remaining: number
}

/** "Add vendor bill" / "Add expense": what a cost can come from, only those not fully spread (sources=1&kind=&available=1). */
export function useLcSources(kind: 'invoice' | 'expense', search: string, enabled: boolean) {
  return useQuery({
    queryKey: ['warehouses', 'landedCost', 'sources', kind, search],
    enabled,
    queryFn: async ({ signal }): Promise<LcSource[]> => {
      const d = await fapiGet<any>(OPT, { sources: 1, kind, available: 1, search }, signal)
      return ((d.sources ?? []) as any[]).map((s) => ({
        kind,
        id: Number(s.id),
        ref: String(s.ref ?? ''),
        label: String(s.label ?? ''),
        supplier: String(s.supplier ?? ''),
        date: String(s.date ?? ''),
        amount: Number(s.amount) || 0,
        used: Number(s.used) || 0,
        remaining: Number(s.remaining) || 0,
      }))
    },
  })
}

/* ---------- one invoice ---------- */

export interface LcGoodsLine {
  lineId: number
  product: LcProduct
  qty: number
  totalHt: number
}
export interface LcAllocation {
  id: number
  invoiceLineId: number
  description: string
  date: string
  source: LcSourceRef | null
  method: string
  allottedAmount: number
  by: string
}
export interface LcEffective {
  product: LcProduct
  qty: number
  purchaseUnitCost: number
  landedUnitCost: number
  effectiveUnitCost: number
  landedTotal: number
  upliftPercent: number | null
}
export interface LcInvoice {
  invoice: LcInvoiceRef & { supplier: string }
  goods: LcGoodsLine[]
  allocations: LcAllocation[]
  effective: LcEffective[]
  landedTotal: number
  canWrite: boolean
}

/** landed_costs.php?invoice=: the invoice, its goods lines (a product, type 0, qty > 0), what is already allocated. */
export function useLcInvoice(id: number | null) {
  return useQuery({
    queryKey: ['warehouses', 'landedCost', 'invoice', id],
    enabled: !!id,
    queryFn: async ({ signal }): Promise<LcInvoice> => mapLcInvoice(await fapiGet<any>(API, { invoice: id as number }, signal)),
  })
}

export function mapLcInvoice(d: any): LcInvoice {
  return {
    invoice: { ...invoiceOf(d.invoice), supplier: String(d.invoice?.supplier?.name ?? '') },
    goods: ((d.lines ?? []) as any[])
      .filter((l) => l.product?.id && Number(l.product_type) === 0 && Number(l.qty) > 0)
      .map((l) => ({ lineId: Number(l.line_id), product: productOf(l.product), qty: Number(l.qty) || 0, totalHt: Number(l.total_ht) || 0 })),
    allocations: ((d.allocations ?? []) as any[]).map((a) => ({
      id: Number(a.id),
      invoiceLineId: Number(a.invoice_line_id),
      description: String(a.description ?? ''),
      date: String(a.date ?? ''),
      source: sourceOf(a.source),
      method: String(a.method_name ?? a.method ?? ''),
      allottedAmount: Number(a.allotted_amount) || 0,
      by: String(a.created_by?.login ?? ''),
    })),
    effective: ((d.effective_cost ?? []) as any[]).map((e) => ({
      product: productOf(e.product),
      qty: Number(e.qty) || 0,
      purchaseUnitCost: Number(e.purchase_unit_cost) || 0,
      landedUnitCost: Number(e.landed_unit_cost) || 0,
      effectiveUnitCost: Number(e.effective_unit_cost) || 0,
      landedTotal: Number(e.landed_total) || 0,
      upliftPercent: e.uplift_percent == null ? null : Number(e.uplift_percent),
    })),
    landedTotal: Number(d.totals?.landed_total) || 0,
    canWrite: Boolean(d.can_write),
  }
}

/** A cost is saved as one row per product; live puts the rows of one cost back together. */
export interface LcSavedCost {
  ids: number[]
  amount: number
  description: string
  date: string
  source: LcSourceRef | null
  method: string
  by: string
}
export function groupCosts(allocations: LcAllocation[]): LcSavedCost[] {
  const map = new Map<string, LcSavedCost>()
  for (const a of allocations) {
    const key = [a.description, a.date, a.source ? a.source.kind + a.source.id : '', a.method].join('|')
    let g = map.get(key)
    if (!g) {
      g = { ids: [], amount: 0, description: a.description, date: a.date, source: a.source, method: a.method, by: a.by }
      map.set(key, g)
    }
    g.ids.push(a.id)
    g.amount += a.allottedAmount
  }
  return [...map.values()]
}

export interface LcCostDraft {
  description: string
  amount: number
  method: LcMethod
  kind: 'manual' | 'invoice' | 'expense'
  source?: number
}

/** The allocate body of live payload(): one row per cost and product (split), appended unless the old costs are replaced. */
export function allocateBody(invoiceId: number, costs: LcCostDraft[], replace: boolean) {
  return {
    action: 'allocate',
    invoice: invoiceId,
    split: true,
    append: !replace,
    replace,
    costs: costs.map((c) => {
      const out: Record<string, unknown> = { description: c.description.trim() || 'Landed cost', amount: Math.round(c.amount * 100) / 100, method: c.method }
      if (c.kind === 'invoice') out.landed_invoice = c.source
      if (c.kind === 'expense') out.expense_line_id = c.source
      return out
    }),
  }
}

/** "3. Result per product": the same body with dry_run:true; nothing is written, the answer's plan[] says what each line gets. */
export function useLcPreview(body: ReturnType<typeof allocateBody> | null) {
  return useQuery({
    queryKey: ['warehouses', 'landedCost', 'preview', body],
    enabled: !!body,
    queryFn: async (): Promise<Record<number, number>> => {
      const d = await fapiPost<any>(API, { ...body, dry_run: true })
      const out: Record<number, number> = {}
      for (const p of (d.plan ?? []) as any[]) out[Number(p.line_id)] = Number(p.allotted_amount) || 0
      return out
    },
    retry: false,
  })
}

/** Save landed cost / Remove: POST {action:'allocate', …} or {action:'delete', ids}. Not run on the live server. */
export function useLcWrite() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (body: Record<string, unknown>) => fapiPost<any>(API, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['warehouses', 'landedCost'] })
    },
  })
}

/* ---------- register ---------- */

export interface LcFilters {
  group: 'invoice' | 'none'
  search: string
  socid: string
  product: string
  method: string
  date_from: string
  date_to: string
  sort: string
  direction: 'asc' | 'desc'
  page: number
  limit: number
}
export interface LcByInvoice {
  invoice: LcInvoiceRef
  supplier: string
  products: number
  goodsTotalHt: number
  landedTotal: number
  upliftPercent: number | null
}
export interface LcByProduct {
  invoice: LcInvoiceRef
  supplier: string
  product: LcProduct
  description: string
  source: LcSourceRef | null
  method: string
  costPerUnit: number
  allottedAmount: number
}
export interface LcRegister {
  byInvoice: LcByInvoice[]
  byProduct: LcByProduct[]
  page: number
  limit: number
  pages: number
  total: number
  summary: { totalAllotted: number; invoices: number; products: number; currency: string; suspect: number }
}

export function registerParams(f: LcFilters): Record<string, string | number> {
  const p: Record<string, string | number> = { list: 1, limit: f.limit || 25 }
  if (f.group === 'invoice') p.group = 'invoice'
  for (const k of ['search', 'socid', 'product', 'method', 'date_from', 'date_to', 'sort', 'direction'] as const) if (f[k]) p[k] = f[k]
  if (f.page > 1) p.page = f.page
  return p
}

export function useLcRegister(f: LcFilters) {
  return useQuery({
    queryKey: ['warehouses', 'landedCost', 'register', f],
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }): Promise<LcRegister> => {
      const d = await fapiGet<any>(API, registerParams(f), signal)
      const items = (d.items ?? []) as any[]
      const pg = d.pagination ?? {}
      const s = d.summary ?? {}
      return {
        byInvoice:
          f.group === 'invoice'
            ? items.map((i) => ({
                invoice: invoiceOf(i.invoice),
                supplier: String(i.supplier?.name ?? ''),
                products: Number(i.products) || 0,
                goodsTotalHt: Number(i.goods_total_ht) || 0,
                landedTotal: Number(i.landed_total) || 0,
                upliftPercent: i.uplift_percent == null ? null : Number(i.uplift_percent),
              }))
            : [],
        byProduct:
          f.group === 'none'
            ? items.map((i) => ({
                invoice: invoiceOf(i.invoice),
                supplier: String(i.supplier?.name ?? ''),
                product: productOf(i.product),
                description: String(i.description ?? ''),
                source: sourceOf(i.source),
                method: String(i.method_name ?? ''),
                costPerUnit: Number(i.cost_per_unit) || 0,
                allottedAmount: Number(i.allotted_amount) || 0,
              }))
            : [],
        page: Number(pg.page) || 1,
        limit: Number(pg.limit) || 25,
        pages: Number(pg.pages) || 0,
        total: Number(pg.total) || 0,
        summary: {
          totalAllotted: Number(s.total_allotted) || 0,
          invoices: Number(s.invoices) || 0,
          products: Number(s.products) || 0,
          currency: String(s.currency ?? ''),
          suspect: Number(s.suspect_rows_excluded) || 0,
        },
      }
    },
  })
}

/** The Vendor and Product filter choices: landed_cost_options.php?facets=1 (only those present in the list). */
export function useLcFacets() {
  return useQuery({
    queryKey: ['warehouses', 'landedCost', 'facets'],
    queryFn: async ({ signal }) => {
      const d = await fapiGet<any>(OPT, { facets: 1 }, signal)
      return {
        suppliers: ((d.suppliers ?? []) as any[]).map((s) => ({ id: Number(s.id), name: String(s.name ?? '') })),
        products: ((d.products ?? []) as any[]).map(productOf),
      }
    },
    staleTime: 60 * 1000,
  })
}

/** Excel / PDF of the register as filtered (export=xlsx|pdf), saved as the server names it. */
export async function downloadLandedCosts(f: LcFilters, format: 'xlsx' | 'pdf') {
  const res = await fapi.get<Blob>(API, { params: { ...registerParams(f), export: format }, responseType: 'blob', timeout: 120000 })
  const name = /filename="([^"]+)"/.exec(String(res.headers?.['content-disposition'] ?? ''))?.[1] ?? `landed_costs.${format}`
  const url = URL.createObjectURL(res.data)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

/** The company currency the pages print ("ZMW"): the register summary of landed_costs.php?list=1. */
export function useLcCurrency() {
  return useQuery({
    queryKey: ['warehouses', 'landedCost', 'currency'],
    queryFn: async ({ signal }) => String((await fapiGet<any>(API, { list: 1, limit: 1 }, signal)).summary?.currency ?? ''),
    staleTime: 10 * 60 * 1000,
  })
}
