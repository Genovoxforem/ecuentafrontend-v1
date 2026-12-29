import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { pickNum, pickStr } from '../../api/fapiRow'

// Reports Center reads added by the backend in FAPI round 15 (17 Dec 2026, API #556-#562), all under custom/reports/fapi/ (GET, X-API-Key):
//   aging.php             ?side=sales|purchases &view=summary|buckets|creditnotes &date_from &date_to &socid &cond &days
//   paymentreport.php     ?date_from &date_to &customerid &saleuserid &modeid &userid &flow (the server echoes the filters it took in `filters`)
//   expensepurchasereport.php, zrapurchasereport.php, asycudareport.php   ?date_from &date_to (+ the filter of each page)
// Row fields of aging.php and paymentreport.php were read from newecuenta on 18 Dec 2026. The other three answer 0 rows there, so their row fields have not been seen.

const BASE = '/custom/reports/fapi'

export type AgingSide = 'sales' | 'purchases'
export type AgingView = 'summary' | 'buckets' | 'creditnotes'

export interface AgingRow {
  id: number
  ref: string
  party: string
  socid: number
  date: string
  dueDate: string
  days: number
  amount: number
  paid: number
  balance: number
  currency: string
  terms: string
  // credit notes view only (view=creditnotes answers status consumed / open)
  status: string
}

export interface AgingBucketRow {
  socid: number
  party: string
  currency: string
  terms: string
  current: number
  b30: number
  b60: number
  b90: number
  b120: number
  total: number
}

export interface AgingKpis {
  count: number
  total: number
  overdue90: number
  current: number
}

export interface AgingFilters {
  side: AgingSide
  view: AgingView
  start: string
  end: string
  socid: string
  cond: string
  minAge: string
}

interface RawAging {
  kpis?: Partial<AgingKpis>
  rows?: Array<Record<string, unknown>>
}

export function useAgingReport(f: AgingFilters) {
  return useQuery({
    queryKey: ['reports', 'serverAging', f],
    queryFn: async () => {
      const d = await fapiGet<RawAging>(`${BASE}/aging.php`, {
        side: f.side,
        view: f.view,
        date_from: f.start,
        date_to: f.end,
        socid: f.socid || undefined,
        cond: f.cond || undefined,
        days: f.minAge || undefined,
      })
      const raw = d.rows ?? []
      const kpis: AgingKpis = { count: pickNum(d.kpis, 'count'), total: pickNum(d.kpis, 'total'), overdue90: pickNum(d.kpis, 'overdue90'), current: pickNum(d.kpis, 'current') }
      if (f.view === 'buckets') {
        const buckets: AgingBucketRow[] = raw.map((r) => ({
          socid: pickNum(r, 'socid'),
          party: pickStr(r, 'party'),
          currency: pickStr(r, 'currency'),
          terms: pickStr(r, 'terms'),
          current: pickNum(r, 'current'),
          b30: pickNum(r, 'b30'),
          b60: pickNum(r, 'b60'),
          b90: pickNum(r, 'b90'),
          b120: pickNum(r, 'b120'),
          total: pickNum(r, 'total'),
        }))
        return { kpis, rows: [] as AgingRow[], buckets }
      }
      const rows: AgingRow[] = raw.map((r) => ({
        id: pickNum(r, 'id'),
        ref: pickStr(r, 'ref'),
        party: pickStr(r, 'party'),
        socid: pickNum(r, 'socid'),
        date: pickStr(r, 'date'),
        dueDate: pickStr(r, 'duedate'),
        days: pickNum(r, 'days'),
        amount: pickNum(r, 'amount'),
        // the credit notes view answers used / remaining where the invoice views answer paid / balance (GET-read 18 Dec 2026)
        paid: f.view === 'creditnotes' ? pickNum(r, 'used') : pickNum(r, 'paid'),
        balance: f.view === 'creditnotes' ? pickNum(r, 'remaining') : pickNum(r, 'balance'),
        currency: pickStr(r, 'currency'),
        terms: pickStr(r, 'terms'),
        status: pickStr(r, 'status'),
      }))
      return { kpis, rows, buckets: [] as AgingBucketRow[] }
    },
    staleTime: 60_000,
  })
}

export interface PaymentRow {
  payId: number
  payRef: string
  date: string
  invoiceId: number
  invoiceRef: string
  customerId: number
  customer: string
  salesRep: string
  modeId: string
  mode: string
  returned: boolean
  excl: number
  vat: number
  incl: number
}

export interface PaymentsReport {
  kpis: { recvExcl: number; recvVat: number; recvIncl: number; returned: number }
  invoices: { total: number; paid: number; unpaid: number; refundPending: number }
  rows: PaymentRow[]
}

interface RawPayments {
  kpis?: Record<string, unknown>
  invoice_counts?: Record<string, unknown>
  items?: Array<Record<string, unknown>>
}

export interface PaymentsFilters {
  start: string
  end: string
  customerId: string
  saleUserId: string
  modeId: string
  userId: string
  // '' = all, 'received' | 'returned' (the server echoes `flow` back in filters; 'returned' was checked, 'received' only by name)
  flow: string
}

export function usePaymentsReport(f: PaymentsFilters) {
  return useQuery({
    queryKey: ['reports', 'serverPayments', f],
    queryFn: async (): Promise<PaymentsReport> => {
      const d = await fapiGet<RawPayments>(`${BASE}/paymentreport.php`, {
        date_from: f.start,
        date_to: f.end,
        customerid: f.customerId || undefined,
        saleuserid: f.saleUserId || undefined,
        modeid: f.modeId || undefined,
        userid: f.userId || undefined,
        flow: f.flow || undefined,
      })
      return {
        kpis: { recvExcl: pickNum(d.kpis, 'recv_excl'), recvVat: pickNum(d.kpis, 'recv_vat'), recvIncl: pickNum(d.kpis, 'recv_ttc'), returned: pickNum(d.kpis, 'returned') },
        invoices: {
          total: pickNum(d.invoice_counts, 'nb'),
          paid: pickNum(d.invoice_counts, 'nb_paid'),
          unpaid: pickNum(d.invoice_counts, 'nb_unpaid'),
          refundPending: pickNum(d.invoice_counts, 'nb_refund_pending'),
        },
        rows: (d.items ?? []).map((r) => ({
          payId: pickNum(r, 'payid'),
          payRef: pickStr(r, 'payref'),
          date: pickStr(r, 'datep').slice(0, 10),
          invoiceId: pickNum(r, 'facid'),
          invoiceRef: pickStr(r, 'facref'),
          customerId: pickNum(r, 'socid'),
          customer: pickStr(r, 'customer'),
          salesRep: pickStr(r, 'salesrep'),
          modeId: pickStr(r, 'modeid'),
          mode: pickStr(r, 'modelabel'),
          returned: r.is_returned === true,
          excl: pickNum(r, 'amt_excl'),
          vat: pickNum(r, 'amt_vat'),
          incl: pickNum(r, 'amt_ttc'),
        })),
      }
    },
    staleTime: 60_000,
  })
}

export type PurchaseListKind = 'expenses' | 'zra' | 'asycuda'

const PURCHASE_FILE: Record<PurchaseListKind, string> = {
  expenses: 'expensepurchasereport.php',
  zra: 'zrapurchasereport.php',
  asycuda: 'asycudareport.php',
}

export interface PurchaseListAnswer {
  kpis: Record<string, number>
  // the server's own fields, as they come (no row has been seen on newecuenta, so none is renamed)
  rows: Array<Record<string, unknown>>
}

// The filter values are the live page's own radio / select values (read 18 Dec 2026): expenses 0 Unpaid / 1 Paid, ZRA 0 Pending / 1 Converted / fail Not Succeeded,
// ASYCUDA 2 Pending / 3 Approved / 4 Canceled; search_declref is the ASYCUDA Declaration ref box, vendorid the Vendor select (expenses + zra).
// Checked by GET: ZRA 0 = 74 rows, 1 = 230; ASYCUDA 2 = 285, 3 = 114, search_declref=EQUIP001 = 1. fail and 4 answer 304 / 0 rows (not shown by the server as different).
// query_ok / query_error (round 20, BUG-257): when the server says its query failed, the page shows that error, not an empty table. Read on newecuenta
// 28 Dec 2026: expensepurchasereport.php answered query_ok false ("Unknown column 'f.date_creation'"); fixed in round 21 (29 Dec 2026, GET):
// query_ok true, date_from / date_to applied and echoed (period 2026-12-01..15), 0 rows: no vendor invoice is flagged as an internal expense.
export function usePurchaseList(kind: PurchaseListKind, start: string, end: string, status = '', vendorId = '', declRef = '') {
  return useQuery({
    queryKey: ['reports', 'serverPurchases', kind, start, end, status, vendorId, declRef],
    queryFn: async (): Promise<PurchaseListAnswer> => {
      const d = await fapiGet<{ kpis?: Record<string, unknown>; items?: Array<Record<string, unknown>>; query_ok?: boolean; query_error?: string | null }>(`${BASE}/${PURCHASE_FILE[kind]}`, { date_from: start, date_to: end, search_status: status || undefined, vendorid: vendorId || undefined, search_declref: declRef || undefined })
      if (d.query_ok === false) throw new Error(`The server could not run this report${d.query_error ? `: ${d.query_error}` : '.'}`)
      const kpis: Record<string, number> = {}
      for (const [k, v] of Object.entries(d.kpis ?? {})) kpis[k] = Number(v) || 0
      return { kpis, rows: d.items ?? [] }
    },
    // a failed server query answers the same again: no retries
    retry: (n, e) => n < 3 && !(e instanceof Error && e.message.startsWith('The server could not run this report')),
    staleTime: 60_000,
  })
}
