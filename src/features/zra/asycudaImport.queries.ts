import { useQuery, useMutation, keepPreviousData } from '@tanstack/react-query'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'
import { mapImportActions, mapImportFields, type AsycudaActionState, type AsycudaButtons, type FapiImportLine, type ParsedAsycudaFields } from './asycudaImportMapper'

// The ASYCUDA import list on GET custom/zra/fapi/zra_import.php (API #516, 4 Dec 2026), replacing the classic DataTables handler
// custom/zra/zra-import_ajax.php (session, HTML cells). Params: dclRefNum, q, page / limit. Each row is mapped by asycudaImportMapper.ts.
export interface AsycudaImportRow {
  id: number
  seqNo: number
  itemSeq: string | number
  fields: ParsedAsycudaFields
  actions: AsycudaActionState
  buttons: AsycudaButtons
}

async function fetchAsycudaImports(params: { page: number; limit: number; declRefNum?: string; search?: string }) {
  const d = await fapiGet<{ items?: FapiImportLine[]; pagination?: { total?: number } }>('/custom/zra/fapi/zra_import.php', {
    page: params.page,
    limit: params.limit,
    ...(params.declRefNum ? { dclRefNum: params.declRefNum } : {}),
    ...(params.search ? { q: params.search } : {}),
  })
  const items = (d.items ?? []).map((r, i): AsycudaImportRow => {
    const { state, buttons } = mapImportActions(r)
    return { id: r.id, seqNo: r.sno ?? (params.page - 1) * params.limit + i + 1, itemSeq: r.item_seq ?? '', fields: mapImportFields(r), actions: state, buttons }
  })
  return { items, total: d.pagination?.total ?? items.length }
}

export function useAsycudaImportList(params: { page: number; perPage: number; declRefNum?: string; search?: string }) {
  return useQuery({
    queryKey: ['zra', 'asycuda-imports', params],
    queryFn: async (): Promise<{ items: AsycudaImportRow[]; total: number }> => {
      return fetchAsycudaImports({ page: params.page, limit: params.perPage, declRefNum: params.declRefNum, search: params.search })
    },
    placeholderData: keepPreviousData,
    staleTime: 1000 * 30,
  })
}

// Same real endpoint, length=1 — cheap enough for the header badge count,
// and keeps this in sync with whatever declRefNum filter is active without
// a second, differently-shaped route (the endpoint has no dedicated
// count-only mode of its own).
export function useAsycudaImportCount(declRefNum?: string) {
  return useQuery({
    queryKey: ['zra', 'asycuda-imports', 'count', declRefNum],
    queryFn: async (): Promise<number> => {
      return (await fetchAsycudaImports({ page: 1, limit: 1, declRefNum })).total
    },
    staleTime: 1000 * 30,
  })
}

// custom/zra/product_search_api.php?q=X — the debounced-search endpoint
// behind each row's own "Search product..." box (zra-import.php's own
// product-search-input-main handler), e.g. q=biscuit -> id 157 "ASSORTED
// BISCUITS". Response field is `text` (the classic page falls back to
// `label` if `text` is missing, so this does too).
export interface AsycudaProductSearchResult {
  id: string
  text: string
  ref: string | null
}
export function useAsycudaProductSearch(query: string) {
  return useQuery({
    queryKey: ['zra', 'asycuda-product-search', query],
    queryFn: async (): Promise<AsycudaProductSearchResult[]> => {
      // custom/zra/fapi/product_search_api.php (API #515, 4 Dec 2026): the classic query, 15 per page, compared live with the classic call.
      const data = await fapiGet<{ items?: { id: string | number; text?: string; label?: string; ref?: string | null }[] }>('/custom/zra/fapi/product_search_api.php', { q: query })
      return (data.items ?? []).map((it) => ({ id: String(it.id), text: it.text ?? it.label ?? '', ref: it.ref ?? null }))
    },
    enabled: query.trim().length > 0,
    staleTime: 1000 * 10,
  })
}

// custom/zra/save_import_products.php — the real endpoint each row's search
// result / remove-product badge calls (selectMainProduct/fnRemoveMainProduct
// in zra-import.php's own JS, read directly). isSplit is always '0' here —
// the split-offcanvas' own multi-row save is a separate concern already
// handled by SplitDetailsModal. Passing productId null reproduces the real
// "remove" call (jQuery serializes an empty `products` array as no entries
// at all, same as sending none here).
export function useAsycudaSaveImportProduct() {
  return useMutation({
    mutationFn: async (params: { taskCd: string; itemSeq: string; productId: string | null }): Promise<{ success: boolean; error?: string }> => {
      const body = new URLSearchParams({ taskCd: params.taskCd, itemSeq: params.itemSeq, isSplit: '0' })
      if (params.productId) {
        body.set('products[0][seq]', params.itemSeq)
        body.set('products[0][product_id]', params.productId)
      }
      // custom/zra/fapi/save_import_products.php (API #517, 4 Dec 2026): the classic fields, local only (nothing goes to ZRA); 422 / 404 with the
      // reason before any write. The backend compared the table after each save with the classic file in a contract harness.
      await fapiPost('/custom/zra/fapi/save_import_products.php', body)
      return { success: true }
    },
  })
}

// The item shape passed to fnapproveasycuda/fnacancelasy by the legacy
// row HTML's onclick attributes (see zra-import_ajax.php's $btnData), and
// the same shape zraupdateimport.php's single-item path expects back.
export interface AsycudaUpdateItem {
  proid?: string
  itemNm: string
  itemSeq: string
  hsCd: string
  taskCd: string
  dclDe: string
  dclRefNum: string
}

export interface AsycudaSplitRow {
  proid: string
  seqno: string
  tabsearch: string
  hsncode: string
}

// POST custom/zra/fapi/zraupdateimport.php: THIS SUBMITS TO THE LIVE ZRA
// GOVERNMENT TAX GATEWAY (zraworker->initialize(), endpoint
// '/imports/updateImportItems') — not a local-only mutation, and
// deliberately not auto-retried on failure to avoid double-submitting a
// filing. Status codes/action name (approve=3, cancel=4,
// split-approve=multiupdate+3) from zra-import.php's
// fnapproveasycuda/fncancelasycuda/fnapprovesplitasycuda. `itemdetails` is
// posted as a PHP array field (itemdetails[itemNm]=...), matching exactly
// how that handler reads $itemdetails['itemNm'] etc. The response is a bare
// {status: string} — no {success,data} envelope.
export type AsycudaUpdateInput =
  | { action: 'approve'; item: AsycudaUpdateItem }
  | { action: 'cancel'; item: AsycudaUpdateItem; reason: string }
  | { action: 'split-approve'; item: AsycudaUpdateItem; splitRows: AsycudaSplitRow[] }

function buildItemDetailsFields(body: URLSearchParams, item: AsycudaUpdateItem) {
  body.set('itemdetails[itemNm]', item.itemNm)
  body.set('itemdetails[itemSeq]', item.itemSeq)
  body.set('itemdetails[hsCd]', item.hsCd)
  body.set('itemdetails[taskCd]', item.taskCd)
  body.set('itemdetails[dclDe]', item.dclDe)
  body.set('itemdetails[dclRefNum]', item.dclRefNum)
  if (item.proid) body.set('itemdetails[proid]', item.proid)
}

export function useZraUpdateImport() {
  return useMutation({
    mutationFn: async (input: AsycudaUpdateInput): Promise<{ status: string }> => {
      const body = new URLSearchParams()
      if (input.action === 'approve') {
        body.set('status', '3')
        buildItemDetailsFields(body, input.item)
      } else if (input.action === 'cancel') {
        body.set('status', '4')
        body.set('reason', input.reason)
        buildItemDetailsFields(body, input.item)
      } else {
        body.set('action', 'multiupdate')
        body.set('status', '3')
        buildItemDetailsFields(body, input.item)
        input.splitRows.forEach((row, i) => {
          body.set(`tableData[${i}][seqno]`, row.seqno)
          body.set(`tableData[${i}][proid]`, row.proid)
          body.set(`tableData[${i}][tabsearch]`, row.tabsearch)
          body.set(`tableData[${i}][hsncode]`, row.hsncode)
        })
      }
      // custom/zra/fapi/zraupdateimport.php (API #518, 4 Dec 2026): the classic inputs and payload. 422 / 409 / 503 before anything is sent,
      // 502 / 424 after (ZRA gave no answer / refused; nothing written locally): the reason is the error text. Never run on newecuenta.
      const d = await fapiPost<{ status?: string; code?: string }>('/custom/zra/fapi/zraupdateimport.php', body)
      return { status: d.status ?? d.code ?? '' }
    },
  })
}

// "Sync Imports": POST custom/zra/fapi/zra_import.php action=sync (API #516) fetches /imports/selectImportItems from ZRA and stores the lines not
// stored yet ({result_code, result_message, received, inserted, ...}); 503 when ZRA is not reachable (nothing fetched or written). Never run on
// newecuenta from here.
export function useSyncAsycudaImports() {
  return useMutation({
    retry: false,
    mutationFn: (declRefNum?: string) =>
      fapiPost<{ result_code?: string; result_message?: string; received?: number; inserted?: number }>('/custom/zra/fapi/zra_import.php', { action: 'sync', ...(declRefNum ? { dclRefNum: declRefNum } : {}) }),
  })
}
