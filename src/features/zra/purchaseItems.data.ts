import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// "View Invoice" on ZRA > Automatic Purchase: the item details of one purchase, on GET custom/zra/fapi/getpurchasesmodel.php?invoiceno=<row id>
// (API #513, 4 Dec 2026), replacing the scraped HTML fragment of the classic getpurchasesmodel.php. It reads the purchase ZRA sent earlier from
// llx_zrapurchases (no ZRA call): purchase {invoice_no, supplier {name, tpin, branch}, supplier_exists} and the items sorted by itemSeq with every
// value the drawer prints. No host holds a purchase row (newecuenta answers 404 "Purchase not found"): the backend proved equality with the
// classic file on a synthetic row (119/119 values). Read only: the classic drawer's link / remove-product buttons are not offered.

export interface PurchaseItem {
  sequence: string
  name: string
  productHref: string
  itemCode: string
  classCode: string
  quantity: string
  packageQuantity: string
  quantityUnit: string
  packageUnit: string
  vatCode: string
  ipl: string
  tl: string
  excise: string
  vatTaxable: string
  iplTaxable: string
  tlTaxable: string
  exciseTaxable: string
  vatTax: string
  iplTax: string
  tlTax: string
  exciseTax: string
  price: string
  supplyAmount: string
  discount: string
  total: string
  zraStatus: string
}

export interface PurchaseItemsDetails {
  invoiceNo: string
  supplierName: string
  supplierTpin: string
  supplierBranch: string
  // The badge next to the supplier ("Supplier Name or Tpin Already Exists").
  supplierNote: string
  items: PurchaseItem[]
}

interface FapiPurchaseItem {
  item_seq?: number | string | null
  item_name?: string | null
  item_code?: string | null
  item_class_code?: string | null
  qty?: number | string | null
  pkg?: number | string | null
  qty_unit_code?: string | null
  qty_unit_label?: string | null
  pkg_unit_code?: string | null
  pkg_unit_label?: string | null
  vat_category?: string | null
  ipl_category?: string | null
  tl_category?: string | null
  excise_category?: string | null
  vat_taxable_amount?: number | string | null
  ipl_taxable_amount?: number | string | null
  tl_taxable_amount?: number | string | null
  excise_taxable_amount?: number | string | null
  vat_amount?: number | string | null
  ipl_amount?: number | string | null
  tl_amount?: number | string | null
  excise_amount?: number | string | null
  price?: number | string | null
  supply_amount?: number | string | null
  discount_rate?: number | string | null
  total_amount?: number | string | null
  product?: { id: number; name?: string | null; zra_status?: string | null } | null
}

interface FapiPurchaseModel {
  purchase?: { invoice_no?: string | null; supplier?: { name?: string | null; tpin?: string | null; branch?: string | null } | null; supplier_exists?: boolean }
  items?: FapiPurchaseItem[]
}

const s = (v: unknown) => (v == null ? '' : String(v))
// The classic cells print N/A for an empty tax category and "-" for no discount rate.
const cat = (v: string | null | undefined) => (v ? v : 'N/A')

export function mapPurchaseModel(d: FapiPurchaseModel): PurchaseItemsDetails {
  const p = d.purchase ?? {}
  return {
    invoiceNo: s(p.invoice_no),
    supplierName: s(p.supplier?.name),
    supplierTpin: s(p.supplier?.tpin),
    supplierBranch: s(p.supplier?.branch),
    // The classic badge of a known supplier (5.10, 13 Nov 2026); its text for an unknown one was not seen.
    supplierNote: p.supplier_exists ? 'Supplier Name or Tpin Already Exists' : '',
    items: (d.items ?? []).map((i) => ({
      sequence: s(i.item_seq),
      name: i.product?.name || s(i.item_name),
      productHref: i.product?.id ? `/product/card.php?id=${i.product.id}` : '',
      itemCode: s(i.item_code),
      classCode: s(i.item_class_code),
      quantity: s(i.qty),
      packageQuantity: s(i.pkg),
      quantityUnit: i.qty_unit_label || s(i.qty_unit_code),
      packageUnit: i.pkg_unit_label || s(i.pkg_unit_code),
      vatCode: cat(i.vat_category),
      ipl: cat(i.ipl_category),
      tl: cat(i.tl_category),
      excise: cat(i.excise_category),
      vatTaxable: s(i.vat_taxable_amount),
      iplTaxable: s(i.ipl_taxable_amount),
      tlTaxable: s(i.tl_taxable_amount),
      exciseTaxable: s(i.excise_taxable_amount),
      vatTax: s(i.vat_amount),
      iplTax: s(i.ipl_amount),
      tlTax: s(i.tl_amount),
      exciseTax: s(i.excise_amount),
      price: s(i.price),
      supplyAmount: s(i.supply_amount),
      discount: i.discount_rate == null || i.discount_rate === '' ? '-' : s(i.discount_rate),
      total: s(i.total_amount),
      zraStatus: s(i.product?.zra_status),
    })),
  }
}

export async function loadPurchaseItems(invoiceId: number, signal?: AbortSignal): Promise<PurchaseItemsDetails> {
  return mapPurchaseModel(await fapiGet<FapiPurchaseModel>('/custom/zra/fapi/getpurchasesmodel.php', { invoiceno: invoiceId }, signal))
}

export function usePurchaseItems(invoiceId: number | null) {
  return useQuery({
    queryKey: ['zra', 'purchaseItems', invoiceId],
    queryFn: ({ signal }) => loadPurchaseItems(invoiceId as number, signal),
    enabled: invoiceId !== null,
    staleTime: 1000 * 60,
    retry: false,
  })
}
