import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { fetchLegacyDocument } from '../../shared/legacyHtmlFetch'
import { formatMoney } from '../../utils/format'
import { parseExpenseReportCard, type ExpenseReportCard, type ExpenseReportLine } from './expenseReportCardParser'

// expensereport/card.php?id=N. What the card shows (reference, status, the people, the period, the amounts, the lines and the payment totals) is read
// from expensereport/fapi/card.php, the JSON the Expenses module already uses (expenseJsonSource.ts, shape read on 13 Nov 2026). The classic page is still
// read for what the JSON does not carry: the CSRF token the Delete / Clone / Edit actions post with, the tab bar, the project line, the ledger text, the
// status badge colour and the option lists of the add-line and clone dialogs. When the classic page can't be read the card still shows, without those.
// newecuenta has no expense report (23 Nov 2026: the fapi list is empty and card.php answers 404 "Expense report not found"), so no record has been
// compared figure by figure.

interface CardPerson {
  id: number
  login: string
  fullname: string
}
export interface ExpenseReportCardJson {
  id: number
  ref: string
  status: number
  status_label: string
  paid: number
  remaining_to_pay: number
  totals: { total_ht: number; total_tva: number; total_ttc: number }
  dates: { date_debut: string; date_fin: string; date_valid: string | null }
  author: CardPerson | null
  validator: CardPerson | null
  approver: CardPerson | null
  lines: Array<{
    id: number
    date: string
    type_fees_label: string
    comments: string
    qty: number
    // the unit price including tax (llx_expensereport_det.value_unit)
    value_unit: number
    vat_rate: number
    total_ttc: number
    project_ref: string | null
    project_title: string | null
  }>
}

// "2026-11-23[...]" -> "11/23/2026", the classic page's date format (DetailsPanel reads the period back from it).
const us = (iso: string | null | undefined) => {
  const m = (iso ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? `${m[2]}/${m[3]}/${m[1]}` : ''
}
const name = (p: CardPerson | null) => (p ? p.fullname.replace(/\s+/g, ' ').trim() || p.login : '')

const EMPTY_CARD: ExpenseReportCard = {
  token: '',
  ref: '',
  projectLabel: '',
  projectEditUrl: null,
  status: '',
  statusClass: 'badge-status0',
  ledgerStatusText: '',
  editUrl: null,
  cloneUrl: null,
  deleteUrl: null,
  closeUrl: null,
  fields: [],
  amountExclTax: '',
  vat: '',
  amountIncTax: '',
  currency: 'ZMW',
  itemColumns: [],
  lines: [],
  payments: { alreadyPaid: '', amountClaimed: '', remainingUnpaid: '' },
  docTemplateOptions: ['standard'],
  tabs: [],
  expenseTypeOptions: [],
  projectOptions: [],
  vatRateOptions: [],
  cloneUserOptions: [],
}

export function mergeExpenseCard(card: ExpenseReportCardJson, classic: ExpenseReportCard | null): ExpenseReportCard {
  const base = classic ?? EMPTY_CARD
  const currency = base.currency || 'ZMW'
  const money = (n: number) => `${formatMoney(n)} ${currency}`
  const fields = [
    { label: 'User', value: name(card.author), href: null },
    { label: 'Period', value: `From ${us(card.dates.date_debut)} to ${us(card.dates.date_fin)}`, href: null },
    ...(card.dates.date_valid ? [{ label: 'Validation date', value: us(card.dates.date_valid), href: null }] : []),
    { label: 'User responsible for approval', value: name(card.validator) || name(card.approver), href: null },
  ]
  // The card's 12 columns (its default header): the JSON gives the prices including tax, the excl. figures are worked back from the VAT rate.
  const lines: ExpenseReportLine[] = card.lines.map((l) => {
    const rate = 1 + (Number(l.vat_rate) || 0) / 100
    return {
      cells: [
        us(l.date),
        l.type_fees_label ?? '',
        [l.project_ref, l.project_title].filter(Boolean).join(' - '),
        l.comments ?? '',
        String(l.qty),
        `${l.vat_rate}%`,
        formatMoney(l.value_unit / rate),
        formatMoney(l.value_unit),
        formatMoney(l.total_ttc / rate),
        formatMoney(l.total_ttc),
        '',
        '',
      ],
    }
  })
  return {
    ...base,
    ref: card.ref,
    status: card.status_label,
    fields,
    amountExclTax: money(card.totals.total_ht),
    vat: money(card.totals.total_tva),
    amountIncTax: money(card.totals.total_ttc),
    currency,
    // empty: the card prints its own default 12-column header, which the lines above follow
    itemColumns: [],
    lines,
    payments: { alreadyPaid: money(card.paid), amountClaimed: money(card.totals.total_ttc), remainingUnpaid: money(card.remaining_to_pay) },
  }
}

export function useExpenseReportCard(id: string | undefined) {
  return useQuery({
    queryKey: ['expenseReports', 'card', id],
    queryFn: async () => {
      const [card, classic] = await Promise.all([
        fapiGet<ExpenseReportCardJson>('/expensereport/fapi/card.php', { id: id ?? '' }),
        fetchLegacyDocument('/expensereport/card.php', new URLSearchParams({ id: id ?? '' }))
          .then(parseExpenseReportCard)
          .catch(() => null),
      ])
      return mergeExpenseCard(card, classic)
    },
    enabled: Boolean(id),
  })
}
