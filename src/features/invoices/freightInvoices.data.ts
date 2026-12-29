import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapi } from '../../api/axios'
import { fapiGet } from '../../api/fapiEnvelope'
import { fetchInvoiceFormSettings } from '../../api/invoices'

// compta/facture/fapi/freight_invoices.php: the customer invoices billed per km / tonne (the live "Freight invoices" list). Read live on newecuenta,
// 26 Dec 2026: {items:[{id, ref, date, customer:{id,name}, route:{origin,destination,via,label}, distance_km, weight_t, vehicle_reg, waybill_no, total_ht,
// total_ttc, status, status_label, fk_statut, paid, zra:{state,label,code,status}, pdf_url, card_url}]}. The New freight invoice form (28 Dec 2026)
// reads ?action=options (API #583) and saves with POST {action:'create', …} (API #584, tested by the backend team on whtest only; not run on newecuenta).
export interface FreightApiItem {
  id: number
  ref: string
  date: string
  customer: { id: number; name: string }
  route: { origin: string; destination: string; via: string; label: string }
  distance_km: number
  weight_t: number
  vehicle_reg: string
  waybill_no: string
  total_ht: number
  total_ttc: number
  status: string
  status_label: string
  fk_statut: number
  paid: boolean
  zra: { state: string; label: string; code: string; status: string }
  pdf_url: string | null
}

export function useFreightInvoices() {
  return useQuery({
    queryKey: ['invoices', 'freight'],
    queryFn: async () => (await fapiGet<{ items: FreightApiItem[] }>('/compta/facture/fapi/freight_invoices.php')).items ?? [],
  })
}

// The figures of the live header cards: only validated invoices count (a draft has no number yet), and "accepted by ZRA" are those the gateway took.
export function freightTotals(rows: FreightApiItem[]) {
  const validated = rows.filter((r) => r.fk_statut > 0)
  return {
    count: rows.length,
    exclVat: validated.reduce((s, r) => s + r.total_ht, 0),
    km: validated.reduce((s, r) => s + r.distance_km, 0),
    tonnes: validated.reduce((s, r) => s + r.weight_t, 0),
    accepted: rows.filter((r) => r.zra.state === 'accepted').length,
  }
}

// "2026-12-17" -> "12/17/2026"
export const usDate = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}` : iso)

// ?action=options (API #583, read on newecuenta 28 Dec 2026): the billing bases with their mapped service product, the service products a line can
// pick (the live page's FI_CFG.products / .vat), and whether rates are VAT inclusive.
export interface FreightBasis {
  code: string
  label: string
  unit: string
  product_id: number
  product_label: string
}
export interface FreightServiceProduct {
  id: number
  ref: string
  label: string
  price_ttc: number
  vat_rate: number
}
export interface FreightOptions {
  enabled: boolean
  schema_installed: boolean
  bases: FreightBasis[]
  service_products: FreightServiceProduct[]
  rates_are_vat_inclusive: boolean
  validate_now_submits_to_zra: boolean
}

export function useFreightOptions() {
  return useQuery({
    queryKey: ['invoices', 'freight', 'options'],
    queryFn: () => fapiGet<FreightOptions>('/compta/facture/fapi/freight_invoices.php', { action: 'options' }),
    staleTime: 1000 * 60 * 10,
  })
}

// The live form's Payment type and Bank account selects: compta/facture/fapi/form_settings.php, in the server's order (payment types by their
// position, Bank transfer last; bank accounts by their label alone, as the live page prints them).
export function useFreightFormSettings() {
  return useQuery({
    queryKey: ['fapi', 'invoice-form-settings'],
    queryFn: () => fetchInvoiceFormSettings(),
    staleTime: 1000 * 60 * 10,
  })
}

export interface FreightLineInput {
  basis: string
  qty: number
  rate: number
  description?: string
  fk_product?: number
}

// The live form's field names (freight-invoice.php action=add), sent to the key API.
export interface FreightCreateInput {
  socid: number
  date: string
  ref_client?: string
  cond_reglement_id?: number
  mode_reglement_id?: number
  fk_account?: number
  route_origin: string
  route_destination: string
  route_via?: string
  distance_km?: number
  weight_t?: number
  volume_m3?: number
  vehicle_reg?: string
  trailer_reg?: string
  vehicle_type?: string
  driver_name?: string
  driver_licence?: string
  waybill_no?: string
  delivery_note_no?: string
  date_loading?: string
  date_delivery?: string
  odometer_start?: number
  odometer_end?: number
  cargo_desc?: string
  cargo_value?: number
  insurance_pct?: number
  note_public?: string
  note_private?: string
  validate_now?: boolean
  lines: FreightLineInput[]
}

export interface FreightCreated {
  id: number
  ref: string
  status: number
  total_ttc: number
  validated: boolean
  warning: string | null
  ignored_fields: string[]
  message: string
}

export function useCreateFreightInvoice() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: FreightCreateInput): Promise<FreightCreated> => {
      try {
        const res = await fapi.post<{ success: boolean; data?: Omit<FreightCreated, 'ignored_fields' | 'message'>; message?: string; error?: string; errors?: unknown; ignored_fields?: string[] }>(
          '/compta/facture/fapi/freight_invoices.php',
          { action: 'create', ...input },
          { timeout: 60000 },
        )
        const body = res.data
        if (!body?.success || !body.data?.id) throw new Error(body?.error || body?.message || 'The freight invoice could not be created.')
        return { ...body.data, ignored_fields: body.ignored_fields ?? [], message: body.message ?? '' }
      } catch (err) {
        const data = (err as { response?: { data?: { message?: string; error?: string; errors?: Record<string, string[]> | string[] } } }).response?.data
        const detail = data?.errors && !Array.isArray(data.errors) ? Object.values(data.errors).flat().join(' ') : Array.isArray(data?.errors) ? data.errors.join(' ') : ''
        throw new Error([data?.error || data?.message, detail].filter(Boolean).join(' ') || (err instanceof Error ? err.message : 'The freight invoice could not be created.'))
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['invoices'] })
    },
  })
}
