import { useQuery } from '@tanstack/react-query'
import { ROUTES } from '../../routes'
import { fapiOptions, fapiTable, loadFapiReport, type ClassicOption, type TablePage } from './receivablesClassic.data'
import { useVendorCreditNotes } from './vendorCreditNotes.data'
import { useVendorCreditAging, useVendorRefundHistory } from './vendorAging.data'

// Payables reports of the Reports Center.
//   Purchase Order List: fourn/commande/fapi/listreport.php (API #456, key-authenticated, 3 Dec 2026), the 10 classic columns (Ref. | Third-party |
//   Order / Deliv. | Amount Excl. | Amount Incl. | Author | Billed | Invoice | Reception | Status); the classic fourn/commande/listreport.php is no longer read.
//   newecuenta has no purchase order, so no row has been seen yet.
//   (Vendor Report reads compta/resultat/fapi/vendor_report.php, see partyReports.data.ts)
//   (Vendor Credit Notes, Credit Note Aging and Refund History read compta/resultat/fapi, see vendorCreditNotes.data.ts and vendorAging.data.ts)
//   (Vendor Balance reads compta/resultat/fapi/vendor_balance.php, see vendorBalance.data.ts)

// ---- Purchase Order List ------------------------------------------------------------------------------------------------------------------------------

export interface PurchaseOrderFilters {
  start: string
  end: string
  vendor: string
  author: string
  status: string
  billed: string
}

export interface PurchaseOrderPage extends TablePage {
  options: { vendors: ClassicOption[]; authors: ClassicOption[]; statuses: ClassicOption[]; billed: ClassicOption[] } & Record<string, ClassicOption[]>
}

export function purchaseOrderFapiParams(f: PurchaseOrderFilters): Record<string, string | undefined> {
  const pick = (v: string, all: string[]) => (all.includes(v) ? undefined : v)
  // listreport.php filters (GET-checked 16 Dec 2026, echoed back in data.filters): vendor, author, status (1-4), billed (1 / 0)
  return { date_from: f.start, date_to: f.end, vendor: pick(f.vendor, ['', '0']), author: pick(f.author, ['', '0']), status: pick(f.status, ['', '-1']), billed: pick(f.billed, ['']) }
}

export function usePurchaseOrderList(f: PurchaseOrderFilters) {
  const params = purchaseOrderFapiParams(f)
  return useQuery({
    queryKey: ['reports', 'fapiTable', 'purchaseOrderList', params],
    queryFn: async (): Promise<PurchaseOrderPage> => {
      const d = await loadFapiReport('/fourn/commande/fapi/listreport.php', params)
      const o = d.options ?? {}
      return {
        table: fapiTable(d, (key, it) => (key === 'ref' && it.id ? ROUTES.purchaseOrderDetail.replace(':id', String(it.id)) : null)),
        options: { vendors: fapiOptions(o.vendors), authors: fapiOptions(o.authors), statuses: fapiOptions(o.status), billed: fapiOptions(o.billed) },
      }
    },
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  })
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
