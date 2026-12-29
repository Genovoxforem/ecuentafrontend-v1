import { useQuery } from '@tanstack/react-query'
import { getStoredToken } from '../../api/axios'
import { fapiGet } from '../../api/fapiEnvelope'
import { getSignedInUser } from '../auth/AuthContext'
import { resolveBackendUrl } from '../../api/backends'

interface GeneralSettings {
  app_name: string
  tpin: string
  branch_code: string
  // Raw "id:code:label" const value (e.g. "239:ZM:Zambia") — parse with a
  // display helper rather than splitting inline at each call site.
  country: string
  currency: string
  timezone: string
  // The entity the current token is scoped to — baked in at login (see
  // auth_helper.php's authenticate_jwt()), not switchable server-side
  // without a fresh login. Used to show which entity is currently active.
  entity: number
}

// The company settings every page shares (name, currency, TPIN, branch, country, time zone), from core/fapi/company.php only (key API).
// The old classic /api/general/ is no longer called (28 Dec 2026): the browser blocked it on the deployed site (no CORS headers), it always
// answered time zone "UTC" (BUG-69) and it had no TPIN, branch or country. company.php has no logo and no entity. The logo URL
// /api/general/ gave (viewimage.php?modulepart=mycompany) served the same stock placeholder as a file name that does not exist (checked
// 28 Dec 2026), so no real logo is lost: the initials show. The entity is the signed-in user's own (kept from the sign-in).
async function generalFromCompany(): Promise<GeneralSettings> {
  const d = await fapiGet<{ name?: string; currency?: string; tpin?: string; branch_code?: string; timezone?: string; country?: { id?: number; code?: string; name?: string } | null }>(
    '/core/fapi/company.php',
  )
  let entity = 1
  // the signed-in user's entity (kept in memory by AuthContext, BUG-110); entity 1 when none is known yet
  entity = Number(getSignedInUser()?.entity ?? 1) || 1
  return {
    app_name: d.name ?? '',
    tpin: d.tpin ?? '',
    branch_code: d.branch_code ?? '',
    country: d.country ? `${d.country.id ?? ''}:${d.country.code ?? ''}:${d.country.name ?? ''}` : '',
    currency: d.currency ?? '',
    timezone: d.timezone ?? '',
    entity,
  }
}

export function useGeneralSettings() {
  return useQuery({
    queryKey: ['settings', 'general'],
    queryFn: generalFromCompany,
    staleTime: 1000 * 60 * 10,
  })
}

export interface CompanyAccountDetails {
  tpin: string
  branchCode: string
  country: string
  // The company name (KASAMAFLAMES on newecuenta, 17 Dec 2026: the same name live's desktop-notification prompt shows).
  name: string
  // The dictionary id of the country (239 = Zambia on newecuenta): what the Company page's Country select holds.
  countryId: number | null
  // The company time zone (core/fapi/company.php timezone = MAIN_SERVER_TZ). The old /api/general/ always answered "UTC" (BUG-69).
  timezone: string
  // The company contact fields core/fapi/company.php returns (all empty on newecuenta, like the classic Company page).
  address: string
  town: string
  zip: string
  email: string
  phone: string
  vrn: string
  vatId: string
  // The read-only ZRA registration the classic Zra Info tab prints (core/fapi/company.php `zra` block, fapi round 15, 17 Dec 2026; llx_zra_initializer.data), null when the server sends none.
  zra: CompanyZraInfo | null
}

export interface CompanyZraInfo {
  tpin: string
  taxPayerName: string
  sdcId: string
  mrcNo: string
  branchCode: string
  lastInvoiceNo: string
  lastPurchaseInvoiceNo: string
  lastSalesInvoiceNo: string
  address: string
  province: string
  jurisdiction: string
  town: string
  mobile: string
  email: string
}

// core/fapi/company.php carries the company's TPIN, branch code, country and time zone (key-authenticated JSON). The classic account
// summary (admin/company.php) is no longer read.
async function fetchCompanyAccountDetails(): Promise<CompanyAccountDetails> {
  const d = await fapiGet<{
    name?: string
    tpin?: string
    branch_code?: string
    country?: { id?: number; name?: string } | null
    timezone?: string
    address?: string
    town?: string
    zip?: string
    email?: string
    phone?: string
    vrn?: string
    tva_intra?: string
    zra?: Record<string, string | null> | null
  }>('/core/fapi/company.php')
  const z = d.zra
  const zs = (k: string) => (z?.[k] ?? '').trim()
  return {
    name: d.name ?? '',
    tpin: d.tpin ?? '',
    branchCode: d.branch_code ?? '',
    country: d.country?.name ?? '',
    countryId: d.country?.id ?? null,
    timezone: d.timezone ?? '',
    address: d.address ?? '',
    town: d.town ?? '',
    zip: d.zip ?? '',
    email: d.email ?? '',
    phone: d.phone ?? '',
    vrn: d.vrn ?? '',
    vatId: d.tva_intra ?? '',
    zra: z
      ? {
          tpin: zs('tpin'),
          taxPayerName: zs('tax_payer_name'),
          sdcId: zs('sdc_id'),
          mrcNo: zs('mrc_no'),
          branchCode: zs('branch_code'),
          lastInvoiceNo: zs('last_invoice_no'),
          lastPurchaseInvoiceNo: zs('last_purchase_invoice_no'),
          lastSalesInvoiceNo: zs('last_sales_invoice_no'),
          address: zs('address'),
          province: zs('province'),
          jurisdiction: zs('jurisdiction'),
          town: zs('town'),
          mobile: zs('mobile'),
          email: zs('email'),
        }
      : null,
  }
}

export function useCompanyAccountDetails() {
  return useQuery({
    queryKey: ['settings', 'companyAccountDetails'],
    queryFn: fetchCompanyAccountDetails,
    staleTime: 1000 * 60 * 10,
    retry: false,
  })
}

export interface EntityOption {
  id: number
  label: string
}

// One file for both cases (S-2, 9 Dec 2026): GET admin/fapi/entities.php lists the entities the way the classic Switch Entity does.
// Signed in: with the key, items {value, label, active, name, visible}. Signed out (the entity picker of the sign-in screen): the same file with ?public=1
// answers without a key, items {id, label}. The signed-out call is a plain fetch with no custom headers: on the deployed origin the preflight allows only
// Content-Type and Authorization, so the app's own X-API-Key header made every call after sign-in fail with a CORS error (checked 26 Nov 2026).
interface FapiEntities {
  items?: Array<{ id?: number | string; value?: string; label?: string; name?: string }>
}

export function useEntities() {
  const signedIn = Boolean(getStoredToken())
  return useQuery({
    queryKey: ['settings', 'entities', signedIn ? 'fapi' : 'public'],
    queryFn: async (): Promise<EntityOption[]> => {
      if (signedIn) {
        // No abort signal: in dev, React StrictMode mounts the page twice and the signal cancelled the first request (a red ERR_ABORTED row next to the good one).
        const data = await fapiGet<FapiEntities>('/admin/fapi/entities.php')
        return (data.items ?? []).map((e) => ({ id: Number(e.id ?? e.value), label: String(e.label ?? e.name ?? '') }))
      }
      const res = await fetch(resolveBackendUrl('/admin/fapi/entities.php?public=1'), { credentials: 'omit' })
      if (!res.ok) throw new Error(`Entities request failed (${res.status}).`)
      const body = (await res.json()) as { data?: FapiEntities }
      return (body.data?.items ?? []).map((e) => ({ id: Number(e.id ?? e.value), label: String(e.label ?? e.name ?? '') }))
    },
    staleTime: 1000 * 60 * 10,
  })
}
