import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { fetchThirdParties } from '../../api/customers'
import { fetchAllPages } from '../../api/fapiRow'
import { formatMoney } from '../../utils/format'
import { ROUTES } from '../../routes'
import type { ClassicOption, ClassicTable } from './receivablesClassic.data'

// Vendor Balance (Reports > Payables) from compta/resultat/fapi/vendor_balance.php (built by the backend 30 Nov 2026; the classic form compta/resultat/vendor_balance.php
// is no longer posted). The endpoint reproduces the classic page's query: per required `socid`, every non-draft supplier invoice of the entity (the invoice list is NOT
// date-filtered, only the payments are: `paid_in_period` is what was paid inside the range and `balance` is the total less everything paid up to the end date). It answers
// { vendor: { socid, name, address }, period, items: [{ invoice_id, ref, ref_supplier, date, label, total_ttc, paid_in_period, balance, paye, status_label }], totals, currency }.
// The classic page's "All" option has no single call: each vendor is asked in turn and the invoices are put together in invoice order, as the classic list prints them.
//
// The classic page prints two different tables (read on 172.16.5.10 on 30 Nov 2026, real rows, the page's own form post for the period 2026):
//   one vendor  Invoice | Ref.Vendor | Invoice Date | Total Amount | Paid | Balance   (the second column is the supplier's own reference, e.g. 1608; Balance = Total - everything
//               paid up to the end date, so an invoice paid in 2024 shows Paid 0.00 and Balance 0.00 for 2026: 498 of the 518 invoices of Pick n Pay differ from Total - Paid)
//   All         Invoice | Vendor Name | Invoice Date | Total Amount | Paid | Balance   (1,101 invoices; Balance = Total - Paid in every row, Paid being what was paid inside the
//               period: the same invoice shows Paid 0.00 and Balance 170.25)
// Both list every non-draft invoice in invoice order, amounts with two decimals and thousands separators, no total row. The endpoint's `balance` is the single-vendor figure, so the
// All table takes its Balance as total_ttc - paid_in_period. Not verified on real rows of the endpoint: newecuenta holds no posted supplier invoice (0 items for socid 38); the
// mapping is tested against the real classic rows above (tests/features/reports/vendorBalance.test.tsx).

interface FapiVendorBalanceItem {
  invoice_id: number
  ref: string
  ref_supplier?: string | null
  date: string
  label?: string | null
  total_ttc: number
  paid_in_period: number
  balance: number
  paye?: number | string | null
  status_label?: string | null
}

interface FapiVendorBalance {
  vendor: { socid: number; name: string; address?: string | null }
  period?: { from: string; to: string }
  items: FapiVendorBalanceItem[]
  totals?: { invoices: number; total_ttc: number; paid_in_period: number; balance: number }
  currency?: string
}

export const VENDOR_BALANCE_HEADERS = ['Invoice', 'Vendor Name', 'Invoice Date', 'Total Amount', 'Paid', 'Balance']
export const VENDOR_BALANCE_ONE_HEADERS = ['Invoice', 'Ref.Vendor', 'Invoice Date', 'Total Amount', 'Paid', 'Balance']

// "All" comes first, as on the classic form (after its "Select a Third Party" placeholder, which the page draws itself).
export const ALL_VENDORS: ClassicOption = { value: 'all', label: 'All' }

export function useVendorBalanceVendors() {
  return useQuery({
    queryKey: ['reports', 'vendorBalance', 'vendors'],
    queryFn: async (): Promise<ClassicOption[]> => {
      const vendors = await fetchAllPages((page) => fetchThirdParties({ type: 'vendor', page, limit: 100 }))
      return [ALL_VENDORS, ...vendors.map((v) => ({ value: String(v.id), label: v.name }))]
    },
    staleTime: 5 * 60_000,
  })
}

const cents = (n: number) => Math.round(n * 100) / 100

// mode 'one': the table of one chosen vendor (supplier reference column, Balance as the endpoint gives it); mode 'all': the All table (vendor name column, Balance = total - paid).
export function vendorBalanceTable(answers: FapiVendorBalance[], mode: 'one' | 'all' = 'all'): ClassicTable {
  const items = answers.flatMap((a) => a.items.map((i) => ({ vendor: a.vendor.name, ...i }))).sort((x, y) => x.invoice_id - y.invoice_id)
  return {
    headers: mode === 'one' ? VENDOR_BALANCE_ONE_HEADERS : VENDOR_BALANCE_HEADERS,
    rows: items.map((i) => [
      i.ref,
      mode === 'one' ? (i.ref_supplier ?? '') : i.vendor,
      i.date,
      formatMoney(i.total_ttc),
      formatMoney(i.paid_in_period),
      formatMoney(mode === 'one' ? i.balance : cents(i.total_ttc - i.paid_in_period)),
    ]),
    links: items.map((i) => [ROUTES.vendorInvoiceDetail.replace(':id', String(i.invoice_id)), null, null, null, null, null]),
    footers: [],
  }
}

// Asks the endpoint for each vendor, a few at a time.
async function inChunks<T, R>(list: T[], size: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = []
  for (let i = 0; i < list.length; i += size) out.push(...(await Promise.all(list.slice(i, i + size).map(run))))
  return out
}

export async function loadVendorBalance(start: string, end: string, vendor: string, vendors: ClassicOption[]): Promise<ClassicTable> {
  const ids = vendor === ALL_VENDORS.value ? vendors.filter((v) => v.value !== ALL_VENDORS.value).map((v) => v.value) : [vendor]
  const answers = await inChunks(ids, 4, (socid) => fapiGet<FapiVendorBalance>('/compta/resultat/fapi/vendor_balance.php', { socid: Number(socid), date_from: start, date_to: end }))
  return vendorBalanceTable(answers, vendor === ALL_VENDORS.value ? 'all' : 'one')
}

export function useVendorBalance(start: string, end: string, vendor: string, vendors: ClassicOption[]) {
  return useQuery({
    queryKey: ['reports', 'vendorBalance', start, end, vendor, vendor === ALL_VENDORS.value ? vendors.length : 0],
    queryFn: () => loadVendorBalance(start, end, vendor, vendors),
    // "All" needs the vendor list first
    enabled: Boolean(start && end && vendor) && (vendor !== ALL_VENDORS.value || vendors.length > 0),
    staleTime: 30_000,
  })
}
