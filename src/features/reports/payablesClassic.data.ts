import {
  periodValue,
  readClassicTable,
  readOptions,
  setIf,
  tableOf,
  useClassicPage,
  type ClassicOption,
  type TablePage,
} from './receivablesClassic.data'
import { useVendorCreditNotes } from './vendorCreditNotes.data'
import { useVendorCreditAging, useVendorRefundHistory } from './vendorAging.data'

// The Payables reports of the Reports Center that have no JSON API: they are read from the classic page itself with the classic session, the way the
// Receivables reports are (receivablesClassic.data.ts). Read on newecuenta on 11 Nov 2026 (fixtures tests/fixtures/reports-payables-*.html). Every page
// takes its period as `newdatepicker=MM/DD/YYYY-MM/DD/YYYY` (the classic page opens on today, Vendor Report on the month) and answers a table#example:
//   fourn/commande/listreport.php            search_sale, search_user, search_product_category   Ref. | Ref. order vendor | Request author | Third-party | City | Order date | Planned date of delivery | Amount (excl. tax) | Amount(incl.tax) | Status
//   (Vendor Report now reads compta/resultat/fapi/vendor_report.php, see partyReports.data.ts)
//   (Vendor Credit Notes, Credit Note Aging and Refund History now read compta/resultat/fapi, see vendorCreditNotes.data.ts and vendorAging.data.ts)
// (Vendor Balance now reads compta/resultat/fapi/vendor_balance.php, see vendorBalance.data.ts)
// The instance has no vendor and no vendor invoice, so no row of any of these pages has been seen yet: the tables print whatever the classic page prints.

// ---- Purchase Order List ------------------------------------------------------------------------------------------------------------------------------

export interface PurchaseOrderFilters {
  start: string
  end: string
  salesRep: string
  user: string
  productCategory: string
}

export interface PurchaseOrderPage extends TablePage {
  options: { salesReps: ClassicOption[]; users: ClassicOption[]; productCategories: ClassicOption[] } & Record<string, ClassicOption[]>
}

export function purchaseOrderParams(f: PurchaseOrderFilters): URLSearchParams {
  const p = new URLSearchParams({ newdatepicker: periodValue(f.start, f.end) })
  setIf(p, 'search_sale', f.salesRep, ['', '0'])
  setIf(p, 'search_user', f.user, ['', '-1'])
  setIf(p, 'search_product_category', f.productCategory, ['', '-1', '0'])
  return p
}

export function readPurchaseOrders(doc: Document): PurchaseOrderPage {
  return {
    table: readClassicTable(tableOf(doc, 'table#example', 'purchase order table')),
    options: {
      salesReps: readOptions(doc, 'search_sale'),
      users: readOptions(doc, 'search_user'),
      productCategories: readOptions(doc, 'search_product_category'),
    },
  }
}

export function usePurchaseOrderList(f: PurchaseOrderFilters) {
  return useClassicPage('purchaseOrderList', '/fourn/commande/listreport.php', purchaseOrderParams(f), readPurchaseOrders)
}

// ---- Vendor Report: read from compta/resultat/fapi/vendor_report.php, see partyReports.data.ts --------------------------------------------------------------------------

// ---- Vendor Credit Note Details, Vendor Credit Note Aging, Vendor Refund History -----------------------------------------------------------------
// All three read compta/resultat/fapi (vendorCreditNotes.data.ts, vendorAging.data.ts): their classic pages answer 404 on newecuenta (30 Nov 2026).

export type PayablesListKind = 'creditNotes' | 'creditNoteAging' | 'refundHistory'

export function usePayablesList(kind: PayablesListKind, start: string, end: string) {
  const creditNotes = useVendorCreditNotes(start, end, kind === 'creditNotes')
  const aging = useVendorCreditAging(start, end, kind === 'creditNoteAging')
  const refunds = useVendorRefundHistory(start, end, kind === 'refundHistory')
  return kind === 'creditNotes' ? creditNotes : kind === 'creditNoteAging' ? aging : refunds
}
