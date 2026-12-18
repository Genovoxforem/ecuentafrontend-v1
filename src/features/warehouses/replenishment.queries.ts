/* eslint-disable @typescript-eslint/no-explicit-any */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'

// product/stock/fapi/replenish.php: the shortage list (the server filters, sorts and pages it) with each row's vendor price options, the open
// purchase orders (?action=orders) and the order creation (?action=create_orders: one purchase order per vendor, appended to that vendor's open
// replenishment draft, all in one transaction).

const FAPI = '/product/stock/fapi/replenish.php'

export interface VendorPriceOption {
  id: number // product_fournisseur_price.id
  label: string
  selected: boolean
}

export interface ShortageRow {
  id: number
  ref: string
  label: string
  physicalStock: number
  virtualStock: number
  warehouseStock: number | null
  desiredStock: number
  alertStock: number | null
  belowAlert: boolean
  toOrder: number
  vendorOptions: VendorPriceOption[]
}

export interface ShortageFilters {
  ref: string
  label: string
  type: string
  warehouse: string
  supplier: string
  mode: '' | 'virtual' | 'physical'
  belowAlertOnly: boolean
  includeWithoutDesired: boolean
}

export interface ShortagePage {
  rows: ShortageRow[]
  page: number
  pages: number
  total: number
  useVirtualStock: boolean
  note: string
  canOrder: boolean
}

// One vendor price of a row: the id the order is created from (get_buyprice() reads price, discount and VAT from it).
function vendorOption(o: any): VendorPriceOption {
  const id = Number(o.supplier_price_id ?? o.id) || 0
  const price = o.unit_price ?? o.price
  const label = [o.supplier_name ?? o.supplier?.name ?? o.label, o.ref_supplier ? `(${o.ref_supplier})` : '', price != null ? `— ${price}` : '', Number(o.min_qty ?? o.qty_min) > 1 ? `· min ${o.min_qty ?? o.qty_min}` : '']
    .filter(Boolean)
    .join(' ')
  return { id, label: label || `Price #${id}`, selected: Boolean(o.selected ?? o.is_best) }
}

export async function fetchShortages(filters: ShortageFilters, q: { page: number; limit: number; search: string; dir: 'asc' | 'desc' }): Promise<ShortagePage> {
  const d = await fapiGet<any>(FAPI, {
    page: q.page,
    limit: q.limit,
    search_all: q.search.trim() || undefined,
    ref: filters.ref.trim() || undefined,
    label: filters.label.trim() || undefined,
    type: filters.type || undefined,
    warehouse: filters.warehouse || undefined,
    fk_supplier: filters.supplier || undefined,
    mode: filters.mode || undefined,
    salert: filters.belowAlertOnly ? 1 : undefined,
    include_without_desired: filters.includeWithoutDesired ? 1 : undefined,
    sortfield: 'p.ref',
    sortorder: q.dir === 'desc' ? 'DESC' : 'ASC',
  })
  const rows = ((d.items ?? []) as any[]).map((r): ShortageRow => ({
    id: Number(r.id),
    ref: r.ref ?? '',
    label: r.label ?? '',
    physicalStock: Number(r.physical_stock ?? r.stock_physique) || 0,
    virtualStock: Number(r.virtual_stock ?? r.stock_virtual) || 0,
    warehouseStock: r.stock_in_warehouse === undefined ? null : Number(r.stock_in_warehouse),
    desiredStock: Number(r.desired_stock) || 0,
    alertStock: r.alert_stock === null || r.alert_stock === undefined ? null : Number(r.alert_stock),
    belowAlert: Boolean(r.below_alert),
    toOrder: Number(r.to_order) || 0,
    vendorOptions: ((r.suppliers ?? []) as any[]).map(vendorOption).filter((o) => o.id > 0),
  }))
  return {
    rows,
    page: Number(d.pagination?.page) || 1,
    pages: Number(d.pagination?.pages) || 0,
    total: Number(d.pagination?.total) || 0,
    useVirtualStock: Boolean(d.mode?.use_virtual_stock),
    note: d.mode?.note ?? '',
    canOrder: d.can_order !== false,
  }
}

export function useShortages(filters: ShortageFilters, q: { page: number; limit: number; search: string; dir: 'asc' | 'desc' }) {
  return useQuery({
    queryKey: ['warehouses', 'missingStocks', filters, q],
    queryFn: () => fetchShortages(filters, q),
    placeholderData: keepPreviousData,
    staleTime: 1000 * 30,
  })
}

export interface ReplenishmentOrderRow {
  id: number
  ref: string
  company: string
  author: string
  totalExclTax: number
  totalInclTax: number
  orderCreation: string
  statusLabel: string
  statusCode: number | null
  fromReplenishment: boolean
}

export interface OrderFilters {
  ref: string
  supplier: string
  status: string
  onlyReplenishment: string
}

export function useReplenishmentOrders(filters: OrderFilters, q: { page: number; limit: number }) {
  return useQuery({
    queryKey: ['warehouses', 'replenishmentOrders', filters, q],
    queryFn: async () => {
      const d = await fapiGet<any>(FAPI, {
        action: 'orders',
        page: q.page,
        limit: q.limit,
        ref: filters.ref.trim() || undefined,
        supplier: filters.supplier.trim() || undefined,
        status: filters.status || undefined,
        only_replenishment: filters.onlyReplenishment || undefined,
      })
      const rows = ((d.items ?? []) as any[]).map((o): ReplenishmentOrderRow => ({
        id: Number(o.id),
        ref: o.ref ?? '',
        company: o.supplier?.name ?? '',
        author: o.author?.login ?? o.author?.name ?? '',
        totalExclTax: Number(o.total_ht) || 0,
        totalInclTax: Number(o.total_ttc) || 0,
        orderCreation: o.date_creation ?? o.date_order ?? '',
        statusLabel: o.status_label ?? '',
        statusCode: o.status == null ? null : Number(o.status),
        fromReplenishment: Boolean(o.from_replenishment),
      }))
      return { rows, page: Number(d.pagination?.page) || 1, pages: Number(d.pagination?.pages) || 0, total: Number(d.pagination?.total) || 0, basis: (d.open_status_basis as string) ?? '' }
    },
    placeholderData: keepPreviousData,
    staleTime: 1000 * 30,
  })
}

export interface CreateReplenishmentOrderLine {
  vendorPriceId: number
  qty: number
}

export function useCreateReplenishmentOrders() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (lines: CreateReplenishmentOrderLine[]) => {
      await fapiPost(FAPI, { lines: lines.map((l) => ({ supplier_price_id: l.vendorPriceId, qty: l.qty })), reuse_draft: true }, { action: 'create_orders' })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['warehouses', 'missingStocks'] })
      queryClient.invalidateQueries({ queryKey: ['warehouses', 'replenishmentOrders'] })
    },
  })
}
