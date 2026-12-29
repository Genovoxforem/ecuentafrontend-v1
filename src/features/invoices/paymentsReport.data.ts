import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { formatMoney } from '../../utils/format'

// One month of the customer payments report, from compta/paiement/fapi/rapport.php?year=&month= (API key, no classic sign-in).
// The stored report PDF (payments-YYYY-MM.pdf) is served only by /document.php, which needs the classic session (BUG-286), so the app shows the
// month from this JSON instead. Its look copies the stored payments-2026-06.pdf read on newecuenta on 29 Dec 2026:
//   "KASAMAFLAMES - List of customer payments - June 2026", "Report build date : 12/10/2026", "Page : 1",
//   headings Date | Payment Type | Invoice | Account | Invoice amount | Payment amount (= the JSON's payment_columns), then "Total : 0.00".
// A line is one invoice of a payment: December 2026 gives 15 payments, 15 invoice lines, and totals.total 2224 = the sum of the invoice-line amounts.
// The JSON is today's payments of the month, so a payment recorded after the file was built shows here and not in the stored file.
export interface PaymentReportMonth {
  year: number
  month: number
  currency?: string
  payment_columns?: Array<{ key: string; label: string }>
  payments?: Array<{
    id: number
    date?: string
    payment_type?: string
    num_payment?: string
    amount?: number
    bank_account?: string
    invoices?: Array<{ id: number; ref?: string; invoice_amount?: number; amount?: number }>
  }>
  totals?: { payments?: number; lines?: number; total?: number }
  options?: { months?: Array<{ value: number; label: string }> }
}

export interface PaymentReportLine {
  key: string
  date: string
  payment_type: string
  invoice: string
  bank_account: string
  invoice_amount: number | null
  amount: number
}

// the six headings of the stored PDF, used when the answer has no payment_columns
const COLUMNS = [
  { key: 'date', label: 'Date' },
  { key: 'payment_type', label: 'Payment Type' },
  { key: 'invoice', label: 'Invoice' },
  { key: 'bank_account', label: 'Account' },
  { key: 'invoice_amount', label: 'Invoice amount' },
  { key: 'amount', label: 'Payment amount' },
]
const MONEY = new Set(['invoice_amount', 'amount'])

export function fetchPaymentReportMonth(year: number, month: number) {
  return fapiGet<PaymentReportMonth>('/compta/paiement/fapi/rapport.php', { year, month })
}

export function usePaymentReportMonth(year: number, month: number, enabled = true) {
  return useQuery({ queryKey: ['payments', 'report-month', year, month], queryFn: () => fetchPaymentReportMonth(year, month), enabled })
}

export function paymentReportLines(d: PaymentReportMonth): PaymentReportLine[] {
  return (d.payments ?? []).flatMap((p) => {
    const invoices = p.invoices?.length ? p.invoices : [null]
    return invoices.map((inv, n) => ({
      key: `${p.id}-${inv?.id ?? n}`,
      date: p.date ?? '',
      payment_type: p.payment_type ?? '',
      invoice: inv?.ref ?? '',
      bank_account: p.bank_account ?? '',
      invoice_amount: inv?.invoice_amount ?? null,
      amount: Number(inv ? inv.amount : p.amount) || 0,
    }))
  })
}

// "2026-12-10 11:13:53" -> "12/10/2026", as the stored PDF prints its dates (the server's date, no time-zone shift)
export function reportDate(value: string | undefined) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '')
  return m ? `${m[2]}/${m[3]}/${m[1]}` : (value ?? '')
}

export function reportMonthLabel(d: PaymentReportMonth | undefined, year: number, month: number) {
  const name = d?.options?.months?.find((m) => m.value === month)?.label ?? new Date(year, month - 1, 1).toLocaleString('en-US', { month: 'long' })
  return `${name} ${year}`
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c)

// The printable page (shown in the preview frame and printed from it): A4, the stored PDF's heading lines, the table and the Total line.
export function paymentReportHtml(d: PaymentReportMonth, opts: { company: string; year: number; month: number; builtAt?: string }) {
  const columns = d.payment_columns?.length ? d.payment_columns : COLUMNS
  const lines = paymentReportLines(d)
  const total = d.totals?.total ?? lines.reduce((s, l) => s + l.amount, 0)
  const title = `${opts.company ? `${opts.company} - ` : ''}List of customer payments - ${reportMonthLabel(d, opts.year, opts.month)}`
  const cell = (l: PaymentReportLine, key: string) => {
    const v = (l as unknown as Record<string, unknown>)[key]
    if (MONEY.has(key)) return v == null ? '' : formatMoney(v as number)
    return key === 'date' ? reportDate(String(v ?? '')) : String(v ?? '')
  }
  const head = columns.map((c) => `<th class="${MONEY.has(c.key) ? 'num' : ''}">${esc(c.label)}</th>`).join('')
  const body = lines.map((l) => `<tr>${columns.map((c) => `<td class="${MONEY.has(c.key) ? 'num' : ''}">${esc(cell(l, c.key))}</td>`).join('')}</tr>`).join('')
  const lastMoney = columns.length - 1
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
@page { size: A4; margin: 12mm 10mm; }
* { box-sizing: border-box; }
body { margin: 0; padding: 14px 18px; font: 10px/1.35 Helvetica, Arial, sans-serif; color: #000; background: #fff; }
h1 { margin: 4px 0 10px; font-size: 11px; font-weight: bold; text-align: center; }
.meta { display: flex; justify-content: space-between; margin-bottom: 18px; }
table { width: 100%; border-collapse: collapse; border: 1px solid #808080; font-size: 9px; }
th, td { padding: 3px 4px; border-left: 1px solid #808080; text-align: left; vertical-align: top; }
th { padding: 6px 4px; font-weight: normal; font-size: 10px; border-bottom: 1px solid #808080; }
thead { display: table-header-group; }
tr { page-break-inside: avoid; }
.num { text-align: right; white-space: nowrap; }
.total td { font-weight: bold; border-top: 1px solid #808080; }
</style></head><body>
<h1>${esc(title)}</h1>
<div class="meta"><span>Report build date : ${esc(reportDate(opts.builtAt))}</span><span>Page : 1</span></div>
<table><thead><tr>${head}</tr></thead><tbody>${body}<tr class="total"><td colspan="${lastMoney}" class="num">Total : </td><td class="num">${esc(formatMoney(total))}</td></tr></tbody></table>
</body></html>`
}
