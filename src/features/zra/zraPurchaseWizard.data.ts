import { useQuery } from '@tanstack/react-query'
import { fapi } from '../../api/axios'
import { fapiGet } from '../../api/fapiEnvelope'

// The live ZRA purchase / ASYCUDA import -> supplier invoice wizard (fourn/facture/zra_purchase_wizard.php + js/zra-purchase-wizard.js,
// newecuenta 29 Dec 2026), on fourn/facture/fapi/zra_purchase_wizard.php ({success, data, message, errors}; the reads answer the API key with a
// GET, checked 29 Dec 2026):
//   ?action=load&source=purchase|asycuda&id=   the item, its ZRA data and lines, the existing invoice, the lookups and rights
//   ?action=suppliers&q= / ?action=products&q= the pickers ({items})
//   ?action=warehouses&entity=                 the destination warehouses of a stock transfer
//   POST {action: 'confirm', source, id, accept_total_diff, header, lines, stock, payment, costs}
//        -> {zra_ok, invoice {ref, total_ttc, currency}, steps [{ok, text}], links {invoice, list, stock}, transfer}; 422 field errors, 409 already
//        invoiced. Creates the supplier invoice, validates it (ZRA savePurchase / import stock) and moves stock: not run on newecuenta.
const API = '/fourn/facture/fapi/zra_purchase_wizard.php'

export interface WizUom {
  unit: number
  conv: number
  factor: number
  code?: string
  label: string
}
export interface WizProduct {
  id: number
  ref: string
  label: string
  vat_code?: string
  type: number | string
  zra_synced?: boolean
  uom: WizUom[]
}
export interface WizItem {
  seq: number | string
  disp_seq?: string
  name: string
  item_code?: string
  zra_qty: number
  zra_unit: string
  zra_price: number
  zra_tax_code?: string
  zra_total: number
  discount?: number
  duty?: number | null
  import_vat?: number | null
  import_status?: string
  import_status_label?: string
  product: WizProduct | null
  qty: number
  price: number
  conv?: number
  tax_code: string
}
export interface WizOption {
  id: number | string
  label: string
  currency?: string
  entity?: number
}
export interface WizLoad {
  source: string
  id: number | string
  price_base: 'TTC' | 'HT'
  ref_supplier: string
  date: string
  currency: string
  rate: number
  rate_label: string
  supplier: { id: number; name: string; how?: string } | null
  supplier_zra: { name?: string; tpin?: string; branch?: string }
  zra: Record<string, string>
  zra_total: number
  items: WizItem[]
  existing: { id: number; ref: string } | null
  lookups: {
    warehouses: WizOption[]
    banks: WizOption[]
    payment_modes: WizOption[]
    projects: WizOption[]
    tax_codes: Array<{ code: string; rate: number; label: string }>
    entities: WizOption[]
    currency: string
    default_warehouse?: number | string | null
    stock_on_bill: boolean
    zra: boolean
    cost_products?: { duty?: { ref: string } | null; vat?: { ref: string } | null }
  }
  rights: { create?: boolean; move?: boolean; product?: boolean; service?: boolean; supplier?: boolean }
  schema_ok: boolean
  tolerance: number
}

export function useWizardLoad(source: string, id: string) {
  return useQuery({
    queryKey: ['zra', 'purchase-wizard', source, id],
    queryFn: ({ signal }) => fapiGet<WizLoad>(API, { action: 'load', source, id }, signal),
    enabled: !!source && !!id,
    staleTime: 0,
    retry: false,
  })
}

export async function searchWizSuppliers(q: string): Promise<Array<{ id: number; name: string; tpin?: string }>> {
  return (await fapiGet<{ items?: Array<{ id: number; name: string; tpin?: string }> }>(API, { action: 'suppliers', q })).items ?? []
}
export async function searchWizProducts(q: string): Promise<WizProduct[]> {
  return (await fapiGet<{ items?: WizProduct[] }>(API, { action: 'products', q })).items ?? []
}
export async function wizEntityWarehouses(entity: string): Promise<WizOption[]> {
  return (await fapiGet<{ items?: WizOption[] }>(API, { action: 'warehouses', entity })).items ?? []
}

export interface WizResult {
  zra_ok: boolean
  invoice: { id?: number; ref: string; total_ttc: number; currency: string }
  steps: Array<{ ok: boolean; text: string }>
  links?: { invoice?: string; list?: string; stock?: string }
  transfer?: unknown
}

export class WizConfirmError extends Error {
  status: number
  errors: Record<string, string | string[]>
  steps: Array<{ ok: boolean; text: string }>
  constructor(message: string, status: number, errors: Record<string, string | string[]>, steps: Array<{ ok: boolean; text: string }>) {
    super(message)
    this.status = status
    this.errors = errors
    this.steps = steps
  }
}

export async function confirmWizard(payload: Record<string, unknown>): Promise<WizResult> {
  try {
    const res = await fapi.post<{ success?: boolean; data?: WizResult & { steps?: Array<{ ok: boolean; text: string }> }; message?: string; errors?: Record<string, string | string[]> }>(
      API,
      { action: 'confirm', ...payload },
      { timeout: 180000 },
    )
    if (res.data?.success !== true || !res.data.data) throw new WizConfirmError(res.data?.message || 'Request failed', res.status, (res.data?.errors as Record<string, string | string[]>) ?? {}, res.data?.data?.steps ?? [])
    return res.data.data
  } catch (e) {
    if (e instanceof WizConfirmError) throw e
    const resp = (e as { response?: { status?: number; data?: { message?: string; errors?: Record<string, string | string[]> | unknown[]; data?: { steps?: Array<{ ok: boolean; text: string }> } } } }).response
    if (resp) {
      const errs = resp.data?.errors && !Array.isArray(resp.data.errors) ? (resp.data.errors as Record<string, string | string[]>) : {}
      throw new WizConfirmError(resp.data?.message || `Server error ${resp.status ?? ''}`.trim(), resp.status ?? 0, errs, resp.data?.data?.steps ?? [])
    }
    throw e
  }
}

// The app page of a backend link the wizard answers with (fourn/facture/card.php?id=N -> the supplier invoice).
export function invoiceIdOf(link: string | undefined): string {
  const m = (link ?? '').match(/[?&]id=(\d+)/)
  return m ? m[1] : ''
}
