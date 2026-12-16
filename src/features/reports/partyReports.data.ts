import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { ROUTES } from '../../routes'
import type { ClassicOption, TablePage } from './receivablesClassic.data'

// Customer Reports and Vendor Report, read from compta/resultat/fapi/customer_report.php and vendor_report.php (built by the backend 25 Nov 2026; the classic pages
// compta/resultat/customer_report.php?type=c and vendor_report.php?type=f are no longer read). The endpoints take the classic page's own parameter names (checked live on
// newecuenta, 25 Nov 2026, GET only, against the classic page for the same filters: no filter 2 / 2 customers, user_cret=1 2 / 2, user_cret=2 0 / 0, search_sale=1 0 / 0,
// search_sale=0 and -2 2 / 2, search_categ_cus=-2 and 0 2 / 2, search_nom=Walk 1 / 1, search_town=Lusaka 1 / 1). The two customers equal the classic rows (codes, accounting
// code, VAT number, creator, environment). Where the endpoint words a value differently the classic page's word is kept for the value that was seen there: status 1 prints "Open"
// (the endpoint says "In activity"), the nature "Customer" prints "C", and the raw type code TE_UNKNOWN prints blank. Not verified: a vendor row (newecuenta has no supplier:
// the columns are the classic page's, the cells are the endpoint's fields), a closed status, a tag (no customer or vendor tag exists), and the sales representative list, which
// is the user list (the classic select adds "(Enabled)" to each name).

interface FapiParty {
  socid: number
  name: string
  name_alias: string | null
  barcode: string | null
  customer_code?: string | null
  supplier_code?: string | null
  accountancy_code: string | null
  address?: string | null
  zip: string | null
  thirdparty_type: string | null
  nature: string | null
  phone: string | null
  vat_number: string | null
  created_by?: string | null
  status: number
  status_label: string | null
  entity_label: string | null
}

interface FapiPartyReport {
  items: FapiParty[]
}

const text = (v: string | null | undefined) => v ?? ''
const partyType = (code: string | null) => (code === 'TE_UNKNOWN' ? '' : text(code))
const statusText = (p: FapiParty) => (p.status === 1 ? 'Open' : text(p.status_label))
const natureText = (n: string | null) => (n === 'Customer' ? 'C' : text(n))

export interface PartyReportFilters {
  creator: string
  tag: string
  salesRep: string
}

const period = (start: string | null, end: string | null) => (start && end ? { date_from: start, date_to: end } : {})

export async function loadCustomerReport(start: string | null, end: string | null, creator: string): Promise<TablePage> {
  const d = await fapiGet<FapiPartyReport>('/compta/resultat/fapi/customer_report.php', { ...period(start, end), user_cret: creator || undefined })
  return {
    table: {
      headers: ['Third-party name', 'Alias Name', 'Barcode', 'Customer Code', 'Cust. account. code', 'Zip Code', 'Third-party type', 'Phone', 'VAT ID', 'Type', 'Environment', 'Created By', 'Status'],
      rows: d.items.map((p) => [p.name, text(p.name_alias), text(p.barcode), text(p.customer_code), text(p.accountancy_code), text(p.zip), partyType(p.thirdparty_type), text(p.phone), text(p.vat_number), natureText(p.nature), text(p.entity_label), text(p.created_by), statusText(p)]),
      links: d.items.map((p) => [ROUTES.customerDetail.replace(':id', String(p.socid)), ...Array<string | null>(12).fill(null)]),
      footers: [],
    },
    options: {},
  }
}

// The classic Vendor Report always filters the period (it opens on the current month); its columns include a blank one the page hides.
export async function loadVendorReport(start: string, end: string, tag: string, salesRep: string): Promise<TablePage> {
  const d = await fapiGet<FapiPartyReport>('/compta/resultat/fapi/vendor_report.php', { date_from: start, date_to: end, search_categ_sup: tag || undefined, search_sale: salesRep || undefined })
  return {
    table: {
      headers: ['Third-party name', 'Alias Name', 'Barcode', 'Customer Code', 'Vendor Code', 'Sup. account. code', 'Address', 'Zip Code', 'Third-party type', 'Phone', 'VAT ID', '', 'Environment', 'Status'],
      rows: d.items.map((p) => [p.name, text(p.name_alias), text(p.barcode), text(p.customer_code), text(p.supplier_code), text(p.accountancy_code), text(p.address), text(p.zip), partyType(p.thirdparty_type), text(p.phone), text(p.vat_number), '', text(p.entity_label), statusText(p)]),
      // a vendor is a third party: the classic name link is societe/card.php, which this app opens as the customer / third-party page
      links: d.items.map((p) => [ROUTES.customerDetail.replace(':id', String(p.socid)), ...Array<string | null>(13).fill(null)]),
      footers: [],
    },
    options: {},
  }
}

// The classic page opens with no period applied (it lists every customer; the period filters on the creation date), so null sends none.
export function useCustomerPartyReport(applied: { start: string; end: string } | null, creator: string) {
  return useQuery({
    queryKey: ['reports', 'party', 'customer', applied?.start ?? '', applied?.end ?? '', creator],
    queryFn: () => loadCustomerReport(applied?.start ?? null, applied?.end ?? null, creator),
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  })
}

export function useVendorPartyReport(start: string, end: string, tag: string, salesRep: string) {
  return useQuery({
    queryKey: ['reports', 'party', 'vendor', start, end, tag, salesRep],
    queryFn: () => loadVendorReport(start, end, tag, salesRep),
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  })
}

// The "no particular sales representative" entry of the classic select (search_sale=-2) and the "without tag" one (search_categ_*=-2).
export const NO_SALES_REP: ClassicOption = { value: '-2', label: '- No particular sales representative assigned -' }
export const WITHOUT_TAG: ClassicOption = { value: '-2', label: '- Without tag/category -' }
