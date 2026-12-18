import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { usDateFromIso } from '../../utils/dates'
import { loadRemainingPages } from '../../api/paging'
import { fapi } from '../../api/axios'
import { saveBlob } from '../../utils/download'
import { fileName } from './debitNotes.data'

// custom/zra/fapi/rebate_list.php (key-authenticated), the "Rebate Invoices (Value Credit Notes)" list. Checked live on newecuenta 5 Nov 2026
// (value credit notes are now enabled there; on 26 Oct it still answered 409): 1 rebate, answered as
//   data: { items: [{id, ref, date "2026-10-30", statut, status_label, socid, third_party_name, source_refs "IN-V-26-0005", rebate_percentage 10,
//           total_ttc -2.5, rebate_reason, zra_status "<ZRA's message>", zra_error "894", zra_synced false, url "/compta/sales/card.php?id=49"}],
//           totals: {count, total_ttc, synced, pending, failed, scope}, pagination: {page, limit, total, pages}, can_sync }
// Compared with the classic custom/zra/rebate_list.php row by row: Ref CR-V-26-0001, Date 10/30/2026, Customer Walking, Against Invoice(s)
// IN-V-26-0005, Rebate % 10.00%, Amount TTC -2.50, Status Validated, ZRA Status "Failed (894)", ZRA Message "Connection to ZRA API refused Check
// Connection." - the same values. The classic list has no filter form; the API also takes socid, search and zra_status, which are not used.
// Not seen: the classic wording of the ZRA Status for a synced or a still pending rebate (only a failed one exists), so those two use the
// API's own words (totals.synced / pending / failed). The classic "Against Invoice(s)" cell links to the source invoice: since 11 Nov 2026 the row also
// carries source_invoice_ids (the ids of the source invoices, CR-V-26-0001 -> source_refs "IN-V-26-0005", source_invoice_ids [47]), so each ref links to its
// invoice. When the refs and the ids cannot be paired one to one (a count that differs) the refs stay text.
export interface RebateListRow {
  id: number
  ref: string
  invoiceId: string
  date: string
  customerId: number | null
  customerName: string
  sourceRefs: string
  // the refs of the source invoices, each with its id when the answer pairs them
  sourceInvoices: Array<{ ref: string; id: number | null }>
  percent: string
  totalTtc: string
  status: string
  // the rebate's own status (0 draft, 1 validated, 2 closed): what the status tabs filter on
  statusCode: number | null
  zraStatus: string
  zraMessage: string
  synced: boolean
}

interface FapiRebate {
  id: number
  ref: string
  date: string
  statut?: number | null
  status_label?: string
  socid?: number
  third_party_name?: string
  source_refs?: string
  source_invoice_ids?: number[]
  rebate_percentage?: number
  total_ttc?: number
  zra_status?: string
  zra_error?: string | number | null
  zra_synced?: boolean
  url?: string
}

interface FapiRebatePage {
  items?: FapiRebate[]
  totals?: { count?: number; total_ttc?: number; synced?: number; pending?: number; failed?: number }
  pagination?: { total?: number }
  can_sync?: boolean
}

const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// A failed rebate carries ZRA's own error code ("894"); a synced one has zra_synced; anything else has not been sent yet.
function zraStatusOf(r: FapiRebate): string {
  if (r.zra_synced) return 'Synced'
  const code = r.zra_error == null ? '' : String(r.zra_error).trim()
  if (code && code !== '0' && code !== '000') return `Failed (${code})`
  return 'Pending'
}

// source_refs is the text of the refs ("IN-V-26-0005", several joined by commas) and source_invoice_ids the ids of those invoices in the same order.
export function sourceInvoicesOf(r: Pick<FapiRebate, 'source_refs' | 'source_invoice_ids'>): Array<{ ref: string; id: number | null }> {
  const refs = (r.source_refs ?? '').split(',').map((x) => x.trim()).filter(Boolean)
  const ids = r.source_invoice_ids ?? []
  return refs.map((ref, i) => ({ ref, id: ids.length === refs.length ? ids[i] : null }))
}

export function mapRebate(r: FapiRebate): RebateListRow {
  return {
    id: r.id,
    ref: r.ref,
    invoiceId: new URLSearchParams((r.url ?? '').split('?')[1] ?? '').get('id') ?? String(r.id),
    date: usDateFromIso(r.date),
    customerId: r.socid ?? null,
    customerName: r.third_party_name ?? '',
    sourceRefs: r.source_refs ?? '',
    sourceInvoices: sourceInvoicesOf(r),
    percent: r.rebate_percentage == null ? '' : `${r.rebate_percentage.toFixed(2)}%`,
    totalTtc: r.total_ttc == null ? '' : money(r.total_ttc),
    status: r.status_label ?? '',
    statusCode: r.statut ?? null,
    zraStatus: zraStatusOf(r),
    zraMessage: r.zra_status ?? '',
    synced: !!r.zra_synced,
  }
}

// The status tabs of custom/zra/rebate_list.php (acws-list segs): Draft / Validated / Closed are the rebate's status (0 / 1 / 2); Pending ZRA, Synced and
// Failed are its ZRA state (zraStatusOf: synced, an error code, or neither). Checked on newecuenta, 7 Dec 2026, against the classic list for its one
// rebate (validated, ZRA error 894): it shows under Validated and Failed and under no other tab.
export const REBATE_STATUS_TABS = [
  { key: '', label: 'All' },
  { key: '0', label: 'Draft' },
  { key: '1', label: 'Validated' },
  { key: '2', label: 'Closed' },
  { key: 'pending', label: 'Pending ZRA' },
  { key: 'synced', label: 'Synced' },
  { key: 'failed', label: 'Failed' },
]

export function matchesRebateTab(tab: string, r: RebateListRow): boolean {
  if (!tab) return true
  if (tab === 'pending') return r.zraStatus === 'Pending'
  if (tab === 'synced') return r.zraStatus === 'Synced'
  if (tab === 'failed') return r.zraStatus.startsWith('Failed')
  return r.statusCode === Number(tab)
}

// Without a tab the fapi pages the list; with one every page is read (500 a page; the fapi has no status filter that matches these tabs), filtered
// and paged here.
export interface RebateTotals {
  count: number
  synced: number
  ttc: number
}

const totalsOf = (t: FapiRebatePage['totals']): RebateTotals => ({ count: Number(t?.count ?? 0), synced: Number(t?.synced ?? 0), ttc: Number(t?.total_ttc ?? 0) })

// `search` is the fapi's own search (ref, customer, ZRA message: "walk" finds CR-V-26-0001, "zzz" nothing, checked live 11 Dec 2026). totals cover the
// whole searched set (the classic "Rebates" card: count, "N synced · ZMW total"). sort / dir: the classic sortable columns (ref, date, customer, amount;
// the fapi allows the same four since fapi round 14, default date desc).
export type RebateSort = '' | 'ref' | 'date' | 'customer' | 'amount'
const listQuery = (search: string, sort: RebateSort, dir: 'asc' | 'desc') => ({ ...(search ? { search } : {}), ...(sort ? { sort, dir } : {}) })

export function useRebateList(page: number, limit: number, tab = '', search = '', sort: RebateSort = '', dir: 'asc' | 'desc' = 'desc') {
  return useQuery({
    queryKey: ['zra', 'rebates', 'list', page, limit, tab, search, sort, dir],
    queryFn: async (): Promise<{ rows: RebateListRow[]; total: number; totals: RebateTotals }> => {
      const q = listQuery(search, sort, dir)
      if (!tab) {
        const d = await fapiGet<FapiRebatePage>('/custom/zra/fapi/rebate_list.php', { page, limit, ...q })
        const rows = (d.items ?? []).map(mapRebate)
        return { rows, total: Number(d.pagination?.total) || rows.length, totals: totalsOf(d.totals) }
      }
      const first = await fapiGet<FapiRebatePage & { pagination?: { total?: number; pages?: number } }>('/custom/zra/fapi/rebate_list.php', { page: 1, limit: 500, ...q })
      const rest = await loadRemainingPages(Number(first.pagination?.pages) || 1, async (p) => (await fapiGet<FapiRebatePage>('/custom/zra/fapi/rebate_list.php', { page: p, limit: 500, ...q })).items ?? [])
      const kept = [...(first.items ?? []), ...rest.flat()].map(mapRebate).filter((r) => matchesRebateTab(tab, r))
      return { rows: kept.slice((page - 1) * limit, page * limit), total: kept.length, totals: totalsOf(first.totals) }
    },
    placeholderData: keepPreviousData,
    staleTime: 1000 * 30,
    retry: false,
  })
}

// The classic PDF / CSV buttons: custom/zra/fapi/rebate_list.php?format=csv|pdf (fapi round 14; checked 12 Dec 2026: text/csv with the classic header row
// "Ref,Date,Customer,Against Invoice(s),Rebate %,Amount TTC,Status,ZRA Status,ZRA Message" and a %PDF file, named by Content-Disposition) with the search
// and sort. The status tab goes as search_status since fapi round 15 (17 Dec 2026; the server says it takes synced, failed, pending, a status number or -1; checked
// 18 Dec 2026 on the list and on format=csv: 0 -> 0 rows, 1 -> 1 row, failed -> 1 row, pending / synced -> 0). The PDF with a tab was not read.
export async function downloadRebates(format: 'pdf' | 'csv', search: string, sort: RebateSort, dir: 'asc' | 'desc', tab = ''): Promise<void> {
  let res
  try {
    res = await fapi.get<Blob>('/custom/zra/fapi/rebate_list.php', { params: { ...listQuery(search, sort, dir), ...(tab ? { search_status: tab } : {}), format }, responseType: 'blob', timeout: 120000 })
  } catch (e) {
    throw new Error(`Export failed (HTTP ${(e as { response?: { status?: number } }).response?.status ?? '?'})`)
  }
  saveBlob(res.data, fileName(String(res.headers?.['content-disposition'] ?? ''), `rebate-invoices.${format}`))
}
