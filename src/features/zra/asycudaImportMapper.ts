import type { AsycudaUpdateItem } from './asycudaImport.queries'

// One ASYCUDA import line of GET custom/zra/fapi/zra_import.php (API #516, 4 Dec 2026), replacing the HTML cells of the classic
// custom/zra/zra-import_ajax.php (the old asycudaRowParser.ts read them). The fapi answers plain declaration values, the product matching
// (exact_match, similar, assignment), the buttons the classic shows (actions) and approve_payload (what zraupdateimport takes). The backend
// compared 4 list variants with the classic in a contract harness (same rows, order, totals, actions, assignments); newecuenta holds no import
// line (4 Dec 2026), so rows were not seen on live data. Not printed in the API document, so not verified: the shape of a `similar` entry and of
// an assigned product (read here as {id, label | name | ref}).

export interface ParsedAsycudaFields {
  declRef: string
  declNo: string
  taskCode: string
  declDate: string
  supplierName: string
  agentName: string
  itemName: string
  hsn: string
  origin: string
  totalWeight: string
  netWeight: string
  price: string
  currency: string
  convRate: string
  qtyOverPkg: string
  qtyUnit: string
  pkgUnit: string
}

export interface SimilarProduct {
  label: string
  proid: string
}

export interface LinkedProduct {
  id: string
  name: string
  // The saved assignment points at an id the product list does not know: the API sends no ref and the label "Product #<id>".
  missing?: boolean
}

export type AsycudaActionState =
  | { kind: 'exact-match'; updateItem: AsycudaUpdateItem }
  | { kind: 'similar-matches'; updateItem: AsycudaUpdateItem; similarProducts: SimilarProduct[] }
  | { kind: 'needs-create'; updateItem: AsycudaUpdateItem; linkedProduct: LinkedProduct | null }

export interface AsycudaButtons {
  createProduct: boolean
  approve: boolean
  suggestions: boolean
  split: boolean
  cancel: boolean
}

type Named = { id?: number | string | null; label?: string | null; name?: string | null; ref?: string | null }

export interface FapiImportLine {
  sno?: number
  id: number
  task_code?: string | null
  item_seq?: number | string | null
  decl_ref_num?: string | null
  decl_no?: string | null
  decl_date?: string | null
  supplier?: string | null
  agent?: string | null
  item_name?: string | null
  hs_code?: string | null
  origin?: string | null
  total_weight?: number | string | null
  net_weight?: number | string | null
  invoice_amount?: number | string | null
  invoice_currency?: string | null
  exchange_rate?: number | string | null
  quantity?: number | string | null
  packages?: number | string | null
  qty_unit?: string | null
  pkg_unit?: string | null
  assignment?: { type?: string; products?: Named[] | Record<string, unknown> } | null
  exact_match?: Named | null
  similar?: Named[] | null
  approve_product_id?: number | string | null
  actions?: Partial<{ create_product: boolean; approve: boolean; suggestions: boolean; split: boolean; cancel: boolean }>
  approve_payload?: { proid?: number | string | null; itemNm?: string; itemSeq?: string; hsCd?: string; taskCd?: string; dclDe?: string; dclRefNum?: string } | null
}

const na = (v: unknown) => (v == null || v === '' ? 'N/A' : String(v))
const nameOf = (p: Named) => String(p.label ?? p.name ?? p.ref ?? '')

export function mapImportFields(r: FapiImportLine): ParsedAsycudaFields {
  return {
    declRef: na(r.decl_ref_num),
    declNo: na(r.decl_no),
    taskCode: na(r.task_code),
    declDate: na(r.decl_date),
    supplierName: na(r.supplier),
    agentName: na(r.agent),
    itemName: na(r.item_name),
    hsn: na(r.hs_code),
    origin: na(r.origin),
    totalWeight: na(r.total_weight),
    netWeight: na(r.net_weight),
    price: na(r.invoice_amount),
    currency: na(r.invoice_currency),
    convRate: na(r.exchange_rate),
    qtyOverPkg: `${na(r.quantity)} / ${na(r.packages)}`,
    qtyUnit: na(r.qty_unit),
    pkgUnit: na(r.pkg_unit),
  }
}

export function mapImportActions(r: FapiImportLine): { state: AsycudaActionState; buttons: AsycudaButtons } {
  const p = r.approve_payload ?? {}
  const updateItem: AsycudaUpdateItem = {
    itemNm: p.itemNm ?? r.item_name ?? '',
    itemSeq: String(p.itemSeq ?? r.item_seq ?? ''),
    hsCd: p.hsCd ?? r.hs_code ?? '',
    taskCd: p.taskCd ?? r.task_code ?? '',
    dclDe: p.dclDe ?? '',
    dclRefNum: p.dclRefNum ?? r.decl_ref_num ?? '',
    ...(p.proid != null && p.proid !== '' ? { proid: String(p.proid) } : {}),
  }
  const a = r.actions ?? {}
  const buttons: AsycudaButtons = { createProduct: !!a.create_product, approve: !!a.approve, suggestions: !!a.suggestions, split: !!a.split, cancel: a.cancel !== false }
  let state: AsycudaActionState
  if (r.exact_match) state = { kind: 'exact-match', updateItem: { ...updateItem, proid: updateItem.proid ?? (r.exact_match.id != null ? String(r.exact_match.id) : undefined) } }
  else if (r.similar && r.similar.length > 0)
    state = { kind: 'similar-matches', updateItem, similarProducts: r.similar.map((s) => ({ label: nameOf(s) || 'N/A', proid: String(s.id ?? '') })) }
  else {
    const products = r.assignment?.products
    const assigned = Array.isArray(products) ? (products as Named[])[0] : undefined
    const linkedProduct = assigned && assigned.id != null ? { id: String(assigned.id), name: nameOf(assigned), missing: assigned.ref == null } : null
    state = { kind: 'needs-create', updateItem, linkedProduct }
  }
  return { state, buttons }
}
