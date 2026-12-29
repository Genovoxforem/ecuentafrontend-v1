import { queryOptions, useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { useLanguageOptions } from '../users/users.queries'
import { isBackendUnavailable } from '../../shared/components/BackendUnavailable'

// societe/card.php?type=c|f|p hardcodes this exact 3-option list inline
// (<select name="nrc_id">NRC/Passport/Driving license</select>) rather than
// reading it from a database dictionary — confirmed by reading that file
// directly, and confirmed again live in societe/api/meta.php?action=
// wizard_options's own `nrc_types` field, which returns these same 3 values.
const NRC_OPTIONS = [
  { value: 'NRC', label: 'NRC' },
  { value: 'Passport', label: 'Passport' },
  { value: 'Driving license', label: 'Driving license' },
]

// GET societe/api/meta.php?action=wizard_options — the endpoint behind the
// legacy "New Third Party" wizard's own dropdowns (clicking "+New Customer"
// on societe/list.php?type=c fires this request). `currencies` here is
// llx_multicurrency's configured currencies, not the full ISO reference list
// admin/dict.php?id=9 returns.
// Auth is the same session-cookie convention as every other societe/api/*
// endpoint (sc_meta_field_options() only requires $user->hasRight('societe',
// 'lire')), and this is a plain GET read with no CSRF token requirement
// (unlike societes.php's mutations).
interface WizardOptionsResponse {
  ok: boolean
  countries: Array<{ id: number; code: string; label: string }>
  currencies: Array<{ id: string; code: string; label: string }>
  typent: Array<{ id: number; label: string }>
  effectif: Array<{ id: number; label: string }>
  juridical: Array<{ id: number; code: string; label: string; country?: string | null; country_code?: string | null }>
  incoterms: Array<{ id: number; label: string }>
  users: Array<{ id: number; name: string; login: string }>
  categories_customer: Array<{ id: number; label: string }>
  categories_supplier: Array<{ id: number; label: string }>
  nrc_types: Array<{ id: string; label: string }>
  // Both lists open with an { id: 0, label: '—' } "none" entry.
  payment_terms?: Array<{ id: number; label: string }>
  // the payment bank accounts (id -1 = none) and shipping methods (id 0 = none), read 28 Dec 2026
  bank_accounts?: Array<{ id: number; ref?: string; currency?: string; label: string }>
  shipping?: Array<{ id: number; code?: string; label: string }>
  custom_groups?: Array<{ id: number; label: string }>
  default_country_id: number | null
}

// societe/fapi/meta.php (key-authenticated; replaces the session-only societe/api/meta.php wizard_options). The same lists
// plus the extended-field options; the lists open with a { id: 0, label: '—' } "none" entry.
async function fetchWizardOptions(): Promise<WizardOptionsResponse> {
  const data = await fapiGet<Omit<WizardOptionsResponse, 'ok'>>('/societe/fapi/meta.php')
  return { ok: true, ...data }
}

// Same shape this app's other consumer (OrderCreateForm.tsx's Currency
// dropdown) already reads via useCustomerLookups().currencies — kept as-is
// so that call site didn't need to change when this stopped being a dead
// endpoint and started returning the real llx_multicurrency rows instead.
export interface CustomerLookups {
  defaultCountryId: number | null
  countries: Array<{ id: number; label: string; code?: string }>
  currencies: Array<{ code: string; name: string }>
  legalForms: Array<{ id: number; code: string; label: string }>
  typent: Array<{ id: number; label: string }>
  effectifs: Array<{ id: number; label: string }>
  incoterms: Array<{ id: number; code: string }>
  salesReps: Array<{ id: number; name: string }>
  custCategories: Array<{ id: number; label: string }>
  vendorCategories: Array<{ id: number; label: string }>
  // llx_c_payment_term — the same rows, ids and order as the classic order and
  // invoice forms' <select name="cond_reglement_id">.
  paymentTerms: Array<{ id: number; label: string }>
  // the payment bank accounts and shipping methods of societe/fapi/meta.php, without their "—" rows
  bankAccounts: Array<{ id: number; label: string }>
  shippingMethods: Array<{ id: number; label: string }>
  // llx_custom_group — the same groups societe/new_card.php lists.
  customerGroups: Array<{ id: number; label: string }>
}

function dedupeByLabel<T extends { label: string }>(rows: T[]): T[] {
  const seen = new Set<string>()
  const result: T[] = []
  for (const row of rows) {
    if (seen.has(row.label)) continue
    seen.add(row.label)
    result.push(row)
  }
  return result
}

export function toLegalFormOptions(forms: WizardOptionsResponse['juridical']): CustomerLookups['legalForms'] {
  return dedupeByLabel(forms.map((form) => ({
    id: form.id,
    code: form.code,
    label: form.country ? `[${form.country}] ${form.label}` : form.label,
  })))
}

// Exported so other features' dropdowns (the invoice forms' payment terms and
// currencies) read this same cached response, through `select`, instead of
// downloading a legacy page to scrape one <select> from it.
export const customerLookupsQuery = queryOptions({
  queryKey: ['customers', 'wizardOptions'],
  queryFn: async (): Promise<CustomerLookups> => {
    const data = await fetchWizardOptions()
    return {
      defaultCountryId: data.default_country_id,
      countries: data.countries.map((c) => ({ id: c.id, label: c.label, code: c.code })),
      currencies: data.currencies.map((c) => ({ code: c.code, name: c.label })),
      // The reference customer wizard prefixes each legal form with its
      // country (e.g. "[Argentina] Monotributista"). Preserve that context so
      // identically named forms from different countries remain distinguishable.
      legalForms: toLegalFormOptions(data.juridical),
      typent: data.typent.filter((t) => t.label).map((t) => ({ id: t.id, label: t.label })),
      effectifs: data.effectif.filter((e) => e.label).map((e) => ({ id: e.id, label: e.label })),
      incoterms: data.incoterms.filter((i) => i.id > 0).map((i) => ({ id: i.id, code: i.label })),
      salesReps: data.users.map((u) => ({ id: u.id, name: u.name })),
      custCategories: data.categories_customer.map((c) => ({ id: c.id, label: c.label })),
      vendorCategories: data.categories_supplier.map((c) => ({ id: c.id, label: c.label })),
      paymentTerms: (data.payment_terms ?? []).filter((t) => t.id > 0).map((t) => ({ id: t.id, label: t.label })),
      bankAccounts: (data.bank_accounts ?? []).filter((b) => b.id > 0).map((b) => ({ id: b.id, label: b.label })),
      shippingMethods: (data.shipping ?? []).filter((s) => s.id > 0).map((s) => ({ id: s.id, label: s.label })),
      customerGroups: (data.custom_groups ?? []).filter((g) => g.id > 0).map((g) => ({ id: g.id, label: g.label })),
    }
  },
  staleTime: 1000 * 60 * 10,
  // A failure here is more likely transient (e.g. a race against
  // establishLegacySession() still finishing) than a permanent 404, so
  // default retry behavior applies.
})

export function useCustomerLookups() {
  return useQuery(customerLookupsQuery)
}

// GET societe/api/meta.php?action=states&country_id=X — the real endpoint
// behind the wizard's own reactive State/Province field (select_state(),
// societe/card.php), found the same way as wizard_options above. Replaces
// the old /api/users/states/ call, which was a permanent 404 on this
// backend (api/users/ doesn't exist at all) and always left this field
// empty.
export interface StateOption {
  value: string
  label: string
}
export function useStatesByCountry(countryId: string | undefined) {
  return useQuery({
    queryKey: ['customers', 'wizardStates', countryId],
    queryFn: async (): Promise<StateOption[]> => {
      const data = await fapiGet<{ states?: Array<{ id: number; label: string }> }>('/societe/fapi/meta.php', { action: 'states', country_id: Number(countryId) })
      return (data.states ?? []).map((s) => ({ value: String(s.id), label: s.label }))
    },
    enabled: !!countryId,
    staleTime: 1000 * 60 * 10,
  })
}

export interface ThirdPartyFormOptions {
  countries: Array<{ value: string; label: string }>
  defaultCountryId: number | null
  currencies: Array<{ value: string; label: string }>
  businessEntityTypes: Array<{ value: string; label: string }>
  thirdPartyTypes: Array<{ value: string; label: string }>
  nrcTypes: Array<{ value: string; label: string }>
  workforce: Array<{ value: string; label: string }>
  languages: Array<{ value: string; label: string }>
  incoterms: Array<{ value: string; label: string }>
  environment: Array<{ value: string; label: string }>
  customerGroups: Array<{ value: string; label: string }>
  salesReps: Array<{ value: string; label: string }>
  custCategories: Array<{ value: string; label: string }>
  vendorCategories: Array<{ value: string; label: string }>
  nextCustomerCode: string
  nextVendorCode: string
}

// Combined hook that fetches all form options needed for the Third Party creation form
export function useThirdPartyFormOptions() {
  const { data: languageOptions, isLoading: languagesLoading } = useLanguageOptions()
  const { data: lookups, isLoading: lookupsLoading, isError: lookupsIsError, error: lookupsError } = useCustomerLookups()

  const optionsUnavailable = lookupsIsError && isBackendUnavailable(lookupsError)

  const languages = languageOptions?.map((lang) => ({ value: lang.code, label: lang.label })) ?? []
  // From wizard_options too, rather than downloading the 1.25 MB
  // societe/new_card.php group list page just for this dropdown.
  const customerGroups = lookups?.customerGroups?.map((group) => ({ value: String(group.id), label: group.label })) ?? []

  const options: ThirdPartyFormOptions = {
    countries: lookups?.countries?.map((c) => ({ value: String(c.id), label: c.label })) ?? [],
    defaultCountryId: lookups?.defaultCountryId ?? null,
    currencies: lookups?.currencies?.map((c) => ({ value: c.code, label: c.name })) ?? [],
    businessEntityTypes: lookups?.legalForms?.map((f) => ({ value: String(f.code || f.id), label: f.label })) ?? [],
    thirdPartyTypes: lookups?.typent?.map((t) => ({ value: String(t.id), label: t.label })) ?? [],
    nrcTypes: NRC_OPTIONS,
    workforce: lookups?.effectifs?.map((e) => ({ value: String(e.id), label: e.label })) ?? [],
    languages,
    incoterms: lookups?.incoterms?.map((i) => ({ value: String(i.id), label: i.code })) ?? [],
    // No Dolibarr dictionary or wizard_options field backs this on this
    // install (confirmed: no `entities`/multi-company data anywhere in
    // wizard_options's response, and no matching <select> on the real
    // wizard page either) — left empty rather than faked.
    environment: [],
    customerGroups,
    salesReps: lookups?.salesReps?.map((r) => ({ value: String(r.id), label: r.name })) ?? [],
    custCategories: lookups?.custCategories?.map((c) => ({ value: String(c.id), label: c.label })) ?? [],
    vendorCategories: lookups?.vendorCategories?.map((c) => ({ value: String(c.id), label: c.label })) ?? [],
    // The classic wizard's Customer/Vendor code fields render blank too —
    // Dolibarr generates these server-side on submit ("auto"), there's no
    // next-code preview to show.
    nextCustomerCode: '',
    nextVendorCode: '',
  }

  return {
    data: options,
    isLoading: languagesLoading || lookupsLoading,
    isError: false,
    optionsUnavailable,
  }
}

export interface ClientTypeOption {
  id: number
  label: string
}

type Opt = { id: string | number; label: string }

// What the live New Customer wizard reads besides the dropdown lists (societe/fapi/meta.php?action=wizard_options&type=…, the key twin
// of the session meta.php societe-wizard.js calls; newecuenta 28 Dec 2026): the per-list "Prospect / Customer" choices (c = Prospect,
// Customer; p = Prospect, Prospect / Customer, Customer; f = Not prospect, Not customer), the Title / Status / Third-party mode / Yes-No
// options, the active social networks, the country currencies and the module switches that show or hide fields.
export interface ThirdPartyWizardMeta {
  clientTypes: ClientTypeOption[]
  nameTitles: Opt[]
  statusOptions: Opt[]
  usermodeOptions: Opt[]
  yesno: Opt[]
  socialNetworks: Array<{ key: string; label: string }>
  countryCurrency: Record<string, string>
  defaultCurrency: string
  zraEnabled: boolean
  supplierEnabled: boolean
  multicurrencyEnabled: boolean
  incotermEnabled: boolean
  barcodeEnabled: boolean
  categorieEnabled: boolean
}

interface WizardMetaResponse {
  client_types?: ClientTypeOption[]
  name_titles?: Opt[]
  status_options?: Opt[]
  usermode_options?: Opt[]
  yesno?: Opt[]
  social_networks?: Array<{ key: string; label?: string }>
  countries?: Array<{ id: number; currency?: string }>
  default_currency?: string
  zra_enabled?: boolean
  supplier_enabled?: boolean
  multicurrency_enabled?: boolean
  incoterm_enabled?: boolean
  barcode_enabled?: boolean
  categorie_enabled?: boolean
}

export function useThirdPartyWizardMeta(type: 'c' | 'p' | 'f') {
  return useQuery({
    queryKey: ['societe', 'wizard-meta', type],
    queryFn: async ({ signal }): Promise<ThirdPartyWizardMeta> => {
      const d = await fapiGet<WizardMetaResponse>('/societe/fapi/meta.php', { action: 'wizard_options', type }, signal)
      return {
        clientTypes: d.client_types ?? [],
        nameTitles: d.name_titles ?? [],
        statusOptions: d.status_options ?? [],
        usermodeOptions: d.usermode_options ?? [],
        yesno: d.yesno ?? [],
        socialNetworks: (d.social_networks ?? []).map((n) => ({ key: n.key, label: n.label || n.key })),
        countryCurrency: Object.fromEntries((d.countries ?? []).filter((c) => c.currency).map((c) => [String(c.id), String(c.currency)])),
        defaultCurrency: d.default_currency ?? '',
        zraEnabled: !!d.zra_enabled,
        supplierEnabled: !!d.supplier_enabled,
        multicurrencyEnabled: !!d.multicurrency_enabled,
        incotermEnabled: !!d.incoterm_enabled,
        barcodeEnabled: !!d.barcode_enabled,
        categorieEnabled: !!d.categorie_enabled,
      }
    },
    staleTime: 60 * 60 * 1000,
  })
}
