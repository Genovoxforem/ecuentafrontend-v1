import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import type { ReportTable } from '../../shared/legacyReportTableParser'
import { ROUTES } from '../../routes'
import { ASSET_KEY } from './assetList.data'

// The five "previous version" pages (Asset Area, Assets Types, Assets Category, Asset Group, Insurance Company). They used to read the previous asset
// module's own HTML pages (asset_old/list.php, type.php, listcategory.php). Those pages and their asset_old/fapi twins answer 404 on newecuenta now
// (checked 7 Dec 2026; the live Fixed Asset menu points to /asset/*), so every view reads the key-authenticated asset/fapi lists instead. No classic
// page, no session cookie and no HTML parsing is left in this file.
//   asset/fapi/list.php              Ref. | Label | Asset type | Asset category | Status | Amount (excl. tax)
//   asset/fapi/types.php             ID | Label | Accounting code (asset) | (depreciation asset account) | (depreciation expense account)
//   asset/fapi/categories.php        ID | Label | Depreciation percentage | Type
//   asset/fapi/groups.php            Group Name | Group Code
//   asset/fapi/insurance_companies.php  Company Name | Address | Contact No | Accounting Code
export type ClassicAssetView = 'list' | 'types' | 'categories' | 'groups' | 'insurers'

export const CLASSIC_VIEWS: Record<ClassicAssetView, { route: string; title: string; newPage: string }> = {
  list: { route: ROUTES.fixedAssetClassicList, title: 'Asset Area', newPage: ROUTES.fixedAssetList },
  types: { route: ROUTES.fixedAssetClassicTypes, title: 'Assets Types', newPage: ROUTES.fixedAssetTypes },
  categories: { route: ROUTES.fixedAssetClassicCategory, title: 'Assets Category', newPage: ROUTES.fixedAssetCategory },
  groups: { route: ROUTES.fixedAssetClassicGroup, title: 'Asset Group', newPage: ROUTES.fixedAssetGroup },
  insurers: { route: ROUTES.fixedAssetClassicInsurance, title: 'Insurance Company', newPage: ROUTES.fixedAssetInsuranceCompany },
}

// No edit column: these are read views; adding and editing happen on the new pages, which work on the same records.
export const CLASSIC_HIDDEN_COLUMNS: string[] = []

interface FapiAsset {
  id: number
  ref: string
  label: string
  amount_ht: number | null
  type: { id: number; label: string } | null
  category: string | number | null
  status: number | string | null
}
interface FapiType { id: number; label: string; accountancy?: { asset?: string; depreciation_asset?: string; depreciation_expense?: string } }
interface FapiCategory { id: number; label: string; depreciation_method: string | number | null; type: number | string | null }
interface FapiGroup { name: string; reference: string | null }
interface FapiInsurer { company: string; address: string | null; contact: string | null; accounting_code: string | null }
interface Paged<T> { items?: T[]; pagination?: { page: number; pages: number } }

const PAGE = 100

// Verified on newecuenta, 7 Dec 2026, against the app's own asset/fapi/assets.php list: status 1 = in service (the old page's "Active"), 2 = disposed ("Closed").
// Any other number is shown as it comes, not named.
const STATUS: Record<string, string> = { '1': 'Active', '2': 'Closed' }
// Verified the same day on the one category: type 0 is the old page's "Decrease (-)". Other values are shown as they come.
const CATEGORY_TYPE: Record<string, string> = { '0': 'Decrease (-)' }

const money = (n: number | null | undefined) => (n == null ? '' : Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))

async function allAssets(): Promise<FapiAsset[]> {
  const out: FapiAsset[] = []
  for (let page = 1; page <= 50; page++) {
    const d = await fapiGet<Paged<FapiAsset>>('/asset/fapi/list.php', { page, limit: PAGE })
    out.push(...(d.items ?? []))
    if (!d.pagination || page >= d.pagination.pages) break
  }
  return out
}

const VIEWS: Record<ClassicAssetView, () => Promise<ReportTable>> = {
  list: async () => {
    const [assets, cats] = await Promise.all([allAssets(), fapiGet<{ items?: FapiCategory[] }>('/asset/fapi/categories.php')])
    const catLabel = new Map((cats.items ?? []).map((c) => [String(c.id), c.label]))
    return {
      headers: ['Ref.', 'Label', 'Asset type', 'Asset category', 'Status', 'Amount (excl. tax)'],
      rows: assets.map((a) => [
        a.ref,
        a.label,
        a.type?.label ?? '-',
        a.category ? (catLabel.get(String(a.category)) ?? String(a.category)) : '-',
        a.status == null ? '' : (STATUS[String(a.status)] ?? `Status ${a.status}`),
        money(a.amount_ht),
      ]),
    }
  },
  types: async () => {
    const d = await fapiGet<{ items?: FapiType[] }>('/asset/fapi/types.php')
    return {
      headers: ['ID', 'Label', 'Accounting code (asset)', 'Accounting code (depreciation asset account)', 'Accounting code (depreciation expense account)'],
      rows: (d.items ?? []).map((t) => [String(t.id), t.label, t.accountancy?.asset ?? '', t.accountancy?.depreciation_asset ?? '', t.accountancy?.depreciation_expense ?? '']),
    }
  },
  categories: async () => {
    const d = await fapiGet<{ items?: FapiCategory[] }>('/asset/fapi/categories.php')
    return {
      headers: ['ID', 'Label', 'Depreciation percentage', 'Type'],
      rows: (d.items ?? []).map((c) => [String(c.id), c.label, c.depreciation_method == null ? '' : String(c.depreciation_method), c.type == null ? '' : (CATEGORY_TYPE[String(c.type)] ?? String(c.type))]),
    }
  },
  groups: async () => {
    const d = await fapiGet<{ items?: FapiGroup[] }>('/asset/fapi/groups.php')
    return { headers: ['Group Name', 'Group Code'], rows: (d.items ?? []).map((g) => [g.name, g.reference ?? '']) }
  },
  insurers: async () => {
    const d = await fapiGet<{ items?: FapiInsurer[] }>('/asset/fapi/insurance_companies.php')
    return { headers: ['Company Name', 'Address', 'Contact No', 'Accounting Code'], rows: (d.items ?? []).map((c) => [c.company, c.address ?? '', c.contact ?? '', c.accounting_code ?? '']) }
  },
}

export function useClassicAssetView(view: ClassicAssetView) {
  return useQuery({
    queryKey: [...ASSET_KEY, 'classic', view],
    queryFn: (): Promise<ReportTable> => VIEWS[view](),
    staleTime: 1000 * 30,
    retry: false,
  })
}
