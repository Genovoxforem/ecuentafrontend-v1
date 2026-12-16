import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { formatMoney } from '../../utils/format'
import { ROUTES } from '../../routes'
import type { TablePage } from './receivablesClassic.data'

// Vendor Credits Details (Reports > Payables) from compta/resultat/fapi/vendor_creditnote.php (built by the backend 30 Nov 2026). The classic page
// compta/resultat/vendor_creditnote.php answers "File not found" (404) on newecuenta, so the page could not load at all before. The endpoint reproduces the classic query:
// each supplier credit note (a supplier invoice whose fk_facture_source is its source invoice) joined to its payments and its vendor, one row per credit note, ordered by
// source invoice, filtered on the SOURCE invoice's date. It takes date_from / date_to (YYYY-MM-DD; without them the current fiscal year, where the classic page opens on
// today) and answers { period, items: [{ vendor_id, vendor, vendor_alias, source_invoice_id, source_invoice_ref, source_invoice_date, credit_id, credit_ref, credit_date,
// credit_total_ttc, paid, balance }], totals: { count, credit_total_ttc, paid, balance }, currency } (checked live on newecuenta, 30 Nov 2026: 401 without the key, 200 with
// 0 items for 2020-01-01 to 2027-12-31: the instance holds no supplier credit note). The columns are the classic page's (read on 11 Nov 2026: No | Ref | Customer | Credit
// Note | Invoice Date | Credit Note Date | Total Amount); the cells are the endpoint's documented fields set under them. Not verified on real rows: there is no credit note
// on newecuenta and the classic page is not on 172.16.5.10 either. The classic table has no paid / balance column or total row, so none is drawn.

interface FapiVendorCreditNote {
  vendor_id: number
  vendor: string
  source_invoice_id: number
  source_invoice_ref: string
  source_invoice_date: string
  credit_id: number
  credit_ref: string
  credit_date: string
  credit_total_ttc: number
}

export const VENDOR_CREDIT_NOTE_HEADERS = ['No', 'Ref', 'Customer', 'Credit Note', 'Invoice Date', 'Credit Note Date', 'Total Amount']

export function vendorCreditNotesPage(items: FapiVendorCreditNote[]): TablePage {
  return {
    table: {
      headers: VENDOR_CREDIT_NOTE_HEADERS,
      rows: items.map((c, i) => [String(i + 1), c.source_invoice_ref, c.vendor, c.credit_ref, c.source_invoice_date, c.credit_date, formatMoney(c.credit_total_ttc)]),
      links: items.map((c) => [
        null,
        ROUTES.vendorInvoiceDetail.replace(':id', String(c.source_invoice_id)),
        ROUTES.customerDetail.replace(':id', String(c.vendor_id)),
        ROUTES.vendorInvoiceDetail.replace(':id', String(c.credit_id)),
        null,
        null,
        null,
      ]),
      footers: [],
    },
    options: {},
  }
}

export function useVendorCreditNotes(start: string, end: string, enabled = true) {
  return useQuery({
    queryKey: ['reports', 'vendorCreditNotes', start, end],
    queryFn: async (): Promise<TablePage> => {
      const d = await fapiGet<{ items: FapiVendorCreditNote[] }>('/compta/resultat/fapi/vendor_creditnote.php', { date_from: start, date_to: end })
      return vendorCreditNotesPage(d.items ?? [])
    },
    enabled,
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  })
}
