import type { StatusTab } from '../../shared/components/StatusTabs'

// The status tabs and the "All due dates" choice of the classic invoice lists since Dec 2026 (compta/facture/pendingsales.php, acws-list segs and selects).
// The ZRA sales_list.php fapi takes no status or due-date filter, so these are applied to its rows here. The rules were derived on newecuenta,
// 7 Dec 2026, by asking the classic list (invoice_ajax_list.php, invtype=pending) for each tab and comparing the invoices it returned with the fapi
// rows' fields: all five tabs matched on the 90 invoices both lists have (the classic list also has 4 the fapi lacks: ids 48, 58, 102, 103).
export const INVOICE_STATUS_TABS: StatusTab[] = [
  { key: '', label: 'All' },
  { key: '0', label: 'Draft' },
  { key: '1', label: 'Validated' },
  { key: '8', label: 'Paid' },
  { key: '9', label: 'Unpaid' },
  { key: '3', label: 'Abandoned' },
]

export interface InvoiceState {
  // the invoice's status: 0 draft, 1 validated, 2 paid, 3 abandoned
  status: number | null
  // the invoice's own paid flag
  paid: boolean
  // 2 = credit note
  docType: number | null
}

export function matchesInvoiceTab(tab: string, s: InvoiceState): boolean {
  switch (tab) {
    case '0':
      return s.status === 0
    case '1':
      // validated, whether or not it is already paid
      return s.status === 1 || s.status === 2
    case '8':
      // paid, or a validated credit note (the classic lists it under Paid)
      return s.status === 2 || s.paid || (s.status === 1 && s.docType === 2)
    case '9':
      return s.status === 1 && !s.paid && s.docType !== 2
    case '3':
      return s.status === 3
    default:
      return true
  }
}

export const DUE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'overdue', label: 'Overdue' },
  { value: 'notdue', label: 'Not yet due' },
]

// Overdue = the due date is before today; "Not yet due" = today or later (an invoice with no due date is in neither).
export function matchesDue(value: string, dueTs: number | null, now = new Date()): boolean {
  if (!value) return true
  if (dueTs === null) return false
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() / 1000
  return value === 'overdue' ? dueTs < startOfToday : dueTs >= startOfToday
}
