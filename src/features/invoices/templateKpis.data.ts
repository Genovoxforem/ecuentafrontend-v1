import { formatMoney } from '../../utils/format'
import { usDateFromIso } from '../../utils/dates'
import type { InvoiceTemplateRow } from './invoiceTemplates.queries'

// The four cards of the server's Recurring invoices page (compta/sales/js/recurring-invoices-list.js, checked 30 Nov 2026): Templates (rows in view), Active ("recurring & running"),
// Suspended ("paused templates") and Total TTC with "next run: <date>". The server draws them from the totals of the rows in view: on newecuenta (1 template, status Active, total 0,
// next generation 11/05/2026) it answers { count: 1, active: 1, suspended: 0, sum_ttc: 0, next_exec: "11/05/2026" }. The next run is the earliest next generation date of an active template.
export interface TemplateKpis {
  templates: number
  active: number
  suspended: number
  totalTtc: string
  nextRun: string
}

export function templateKpis(rows: InvoiceTemplateRow[]): TemplateKpis {
  const active = rows.filter((r) => r.statusLabel === 'Active')
  const next = active.map((r) => (r.dateNextGen ?? '').slice(0, 10)).filter(Boolean).sort()[0]
  return {
    templates: rows.length,
    active: active.length,
    suspended: rows.filter((r) => r.statusLabel === 'Suspended').length,
    totalTtc: formatMoney(rows.reduce((a, r) => a + r.amountInclTax, 0)),
    nextRun: next ? usDateFromIso(next) : '—',
  }
}
