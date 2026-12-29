import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapi } from '../../api/axios'
import { acwsBadge, acwsCell, acwsDateFilter, clean, downloadAcws, fetchAcwsPage, num, str, type AcwsRaw, type AcwsSort } from './acwsList.data'

// ZRA > Automatic Purchase ("ZRA Purchases") and ZRA > Create Asycuda Invoice ("ASYCUDA Import Invoices") as the live pages
// (fourn/facture/js/zra-purchase-list.js, newecuenta 29 Dec 2026): one AcwsList over fourn/facture/fapi/zra_purchase_list.php (key GET checked
// 29 Dec 2026) with the fixed source=purchase | asycuda:
//   ?status=pending|accepted|rejected|zra_rejected|invoiced|''&q=&supplier=&decl=&datefilter=&sort=&dir=&page=&per= -> rows + totals {pending,
//   accepted, rejected, zra_rejected, invoiced, all, count}.
// "Create invoice" opens the full-page wizard (fourn/facture/zra_purchase_wizard.php?source=&id= on live; the app's ROUTES.zraPurchaseWizard).
// ZRA rejected rows re-send the linked invoice: POST fourn/facture/fapi/zra_purchase_wizard.php {action: 'resubmit', source, id} (not run on
// newecuenta: it reaches ZRA).
const API = '/fourn/facture/fapi/zra_purchase_list.php'
const WIZARD_API = '/fourn/facture/fapi/zra_purchase_wizard.php'

export type PurchaseSource = 'purchase' | 'asycuda'
export type PurchaseStatus = 'pending' | 'accepted' | 'rejected' | 'zra_rejected' | 'invoiced' | ''

export interface PurchaseFilter {
  status: PurchaseStatus
  q: string
  supplier: string
  decl: string
  from: string
  to: string
}
export const EMPTY_PURCHASE_FILTER: PurchaseFilter = { status: 'pending', q: '', supplier: '', decl: '', from: '', to: '' }

export type PurchaseAction =
  | { kind: 'wizard'; source: string; id: string; label: string }
  | { kind: 'invoice'; id: string; label: string }
  | { kind: 'resubmit'; source: string; id: string; label: string }
  | { kind: 'text'; label: string }

export interface PurchaseRow {
  key: string
  invoice: string
  invoiceSubs: string[]
  supplier: string
  supplierSubs: string[]
  receipt: string
  receiptSubs: string[]
  amount: string
  amountSubs: string[]
  status: string
  tone: string
  statusSubs: string[]
  actions: PurchaseAction[]
}

export interface PurchasePage {
  rows: PurchaseRow[]
  page: number
  pages: number
  filtered: number
  totals: { pending: number; accepted: number; rejected: number; zra_rejected: number; invoiced: number; all: number }
}

function readActions(html: unknown): PurchaseAction[] {
  const el = document.createElement('div')
  el.innerHTML = str(html)
  const out: PurchaseAction[] = []
  for (const n of Array.from(el.querySelectorAll<HTMLElement>('a[href], button, .muted'))) {
    const label = clean(n.textContent)
    if (n.matches('[data-resubmit]')) {
      out.push({ kind: 'resubmit', source: n.getAttribute('data-src') ?? '', id: n.getAttribute('data-resubmit') ?? '', label: label || 'Resubmit' })
      continue
    }
    const href = n.getAttribute('href')
    if (href) {
      const u = new URL(href, 'http://x')
      if (/zra_purchase_wizard\.php$/.test(u.pathname)) out.push({ kind: 'wizard', source: u.searchParams.get('source') ?? '', id: u.searchParams.get('id') ?? '', label: label || 'Create invoice' })
      else if (/fourn\/facture\/card\.php$/.test(u.pathname) && u.searchParams.get('id')) out.push({ kind: 'invoice', id: u.searchParams.get('id') ?? '', label })
      else if (label) out.push({ kind: 'text', label })
      continue
    }
    if (n.matches('.muted') && label) out.push({ kind: 'text', label })
  }
  return out
}

export function mapPurchaseRow(r: AcwsRaw, i: number): PurchaseRow {
  const inv = acwsCell(r.invoice)
  const sup = acwsCell(r.supplier)
  const rec = acwsCell(r.receipt)
  const amt = acwsCell(r.amount)
  const st = acwsCell(r.status)
  const b = acwsBadge(st.el)
  return {
    key: `${inv.main}-${i}`,
    invoice: inv.main,
    invoiceSubs: inv.subs,
    supplier: sup.main,
    supplierSubs: sup.subs,
    receipt: rec.main,
    receiptSubs: rec.subs,
    amount: amt.main,
    amountSubs: amt.subs,
    status: b?.text ?? st.main,
    tone: b?.tone ?? '',
    statusSubs: st.subs,
    actions: readActions(r.action),
  }
}

export function purchaseParams(source: PurchaseSource, f: PurchaseFilter, sort: AcwsSort): Record<string, string> {
  return { source, q: f.q.trim(), status: f.status, supplier: f.supplier.trim(), decl: f.decl.trim(), datefilter: acwsDateFilter(f.from, f.to), sort: sort.sort, dir: sort.dir }
}

export async function fetchPurchases(source: PurchaseSource, f: PurchaseFilter, page: number, per: number, sort: AcwsSort, signal?: AbortSignal): Promise<PurchasePage> {
  const d = await fetchAcwsPage(API, purchaseParams(source, f, sort), page, per, source === 'asycuda' ? 'the import declarations' : 'the ZRA purchases', signal)
  const t = d.totals
  return {
    rows: d.rows.map(mapPurchaseRow),
    page: d.page,
    pages: d.pages,
    filtered: d.filtered,
    totals: { pending: num(t.pending), accepted: num(t.accepted), rejected: num(t.rejected), zra_rejected: num(t.zra_rejected), invoiced: num(t.invoiced), all: num(t.all) },
  }
}

export function useZraPurchases(source: PurchaseSource, f: PurchaseFilter, page: number, per: number, sort: AcwsSort, enabled: boolean) {
  return useQuery({
    queryKey: ['zra', 'purchase-list', source, f, page, per, sort],
    queryFn: ({ signal }) => fetchPurchases(source, f, page, per, sort, signal),
    enabled,
    staleTime: 1000 * 30,
    placeholderData: keepPreviousData,
    retry: false,
  })
}

export const downloadPurchases = (source: PurchaseSource, format: 'csv' | 'pdf', f: PurchaseFilter, sort: AcwsSort) =>
  downloadAcws(API, purchaseParams(source, f, sort), format, source === 'asycuda' ? 'asycuda-import-invoices' : 'zra-purchases')

export function useResubmitPurchase() {
  const queryClient = useQueryClient()
  return useMutation({
    retry: false,
    mutationFn: async (p: { source: string; id: string }): Promise<{ ok: boolean; message: string }> => {
      try {
        const j = ((await fapi.post(WIZARD_API, { action: 'resubmit', source: p.source, id: p.id }, { timeout: 120000 })).data ?? {}) as AcwsRaw
        return { ok: j.success === true, message: str(j.message) || (j.success ? 'Done' : 'Failed') }
      } catch (e) {
        const data = ((e as { response?: { data?: unknown } }).response?.data ?? {}) as AcwsRaw
        return { ok: false, message: str(data.message) || (e instanceof Error ? e.message : 'Failed') }
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['zra', 'purchase-list'] }),
  })
}
