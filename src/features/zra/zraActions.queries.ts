import { useMutation, useQueryClient } from '@tanstack/react-query'
import { fapi } from '../../api/axios'
import { fapiPost } from '../../api/fapiEnvelope'

// The ZRA actions that run against the live ZRA gateway, on key-authenticated fapi since 4 Dec 2026 (no classic page, token or session):
//   Manual Sync                       POST custom/zra/fapi/sync.php                     (API #487; replaces custom/zra/zra_run_sync.php)
//   Upload TO ZRA (stock movements)   POST product/stock/fapi/zraallupdatestock.php     (API #521; replaces product/stock/zraallupdatestock.php)
//   Pending Sales "Sync to ZRA"       POST compta/facture/fapi/zra_sync.php             (API #492; replaces compta/facture/pendingsales.php sync_zra)
//   Refresh one invoice's response    POST core/fapi/quicklinks.php getzraresponseinvoice (3 Dec 2026; replaces quicklinks_ajax.php)
// Each one refuses before sending anything with a JSON reason (401 / 403 / 405 / 409 / 422 / 404, and 503 with `reachability` when ZRA refuses
// a TCP connect: nothing is run or written), which fapiPost turns into the error text. None of them was run on newecuenta: the first real run of
// each is the owner's live test. Nothing is retried automatically.

// Manual Sync: the same cron job as the classic button (ZRABatchSynchronizer::executeFullSync: customers, products and stock movements of every
// entity with a TPIN + branch code). 200 {duration_sec, synced, totals, all_synced, finished_at}; 409 module off / no entity / a run in progress.
export interface ZraSyncResult {
  durationSec: string
}

export function useZraManualSync() {
  const queryClient = useQueryClient()
  return useMutation({
    retry: false,
    mutationFn: async (): Promise<ZraSyncResult> => {
      const d = await fapiPost<{ duration_sec?: number | string | null }>('/custom/zra/fapi/sync.php', {})
      return { durationSec: d?.duration_sec != null ? String(d.duration_sec) : '?' }
    },
    // The dashboard numbers move after a sync.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['zra'] }),
  })
}

// Upload TO ZRA of the ticked stock movements: {ids} (25 at most), each sent to /stock/saveStockItems then /stockMaster/saveStockMaster as the
// classic page; the answer is stored on the movement. The text shown is the backend's message, else a count of the per-movement statuses.
interface StockUploadRow {
  movement_id: number
  status: string
  message?: string | null
}

export function stockUploadText(message: string | null | undefined, rows: StockUploadRow[] | undefined): string {
  if (message) return message
  const counts = new Map<string, number>()
  for (const r of rows ?? []) counts.set(r.status, (counts.get(r.status) ?? 0) + 1)
  return [...counts].map(([s, n]) => `${n} ${s.replace(/_/g, ' ')}`).join(', ') || 'Nothing was sent.'
}

export function useUploadStockMovements() {
  const queryClient = useQueryClient()
  return useMutation({
    retry: false, // never re-submit stock to the gateway automatically
    mutationFn: async (ids: string[]): Promise<string> => {
      try {
        const res = await fapi.post<{ success?: boolean; data?: { rows?: StockUploadRow[] }; message?: string | null }>('/product/stock/fapi/zraallupdatestock.php', { ids: ids.map(Number) })
        return stockUploadText(res.data?.message, res.data?.data?.rows)
      } catch (e) {
        const data = (e as { response?: { data?: { message?: string; errors?: Record<string, unknown> } } }).response?.data
        const reasons = data?.errors ? Object.values(data.errors).flat().map(String) : []
        throw new Error([data?.message, ...reasons].filter(Boolean).join(' — ') || 'The upload failed.')
      }
    },
    // The list shows each movement's ZRA status, which the upload changes.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['generalLedger', 'legacyList'] }),
  })
}

// Pending Sales "Sync to ZRA" for the ticked invoices: {ids} (200 at most) -> {ok, success, failed, total, sent, results: [{id, ref, ok, code,
// msg, sent}]}; the messages are the classic ones. Debit notes and the CI / PI / FI / FCN / FCB chain are not sent here (sent: false).
export interface PendingSalesSyncResult {
  ok: boolean
  success: number
  failed: number
  total: number
  results: Array<{ id: number; ref?: string; ok: boolean; msg?: string }>
}

export function useSyncPendingSalesToZra() {
  const queryClient = useQueryClient()
  return useMutation({
    retry: false, // never re-submit invoices to the gateway automatically
    mutationFn: async (ids: number[]): Promise<PendingSalesSyncResult> => {
      const d = await fapiPost<Partial<PendingSalesSyncResult>>('/compta/facture/fapi/zra_sync.php', { ids })
      if (typeof d?.total !== 'number') throw new Error('The backend did not report a result for the sync.')
      return { ok: !!d.ok, success: Number(d.success) || 0, failed: Number(d.failed) || 0, total: d.total, results: d.results ?? [] }
    },
    // Synced invoices leave the pending list.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['zra', 'pending-sales'] }),
  })
}

// The per-row refresh of the ZRA status cell (classic fnupdatezrainvoice): re-fetches the invoice's stored ZRA response; only result 000 writes,
// then the PDF is rebuilt. Takes the invoice id.
export function useRefreshZraInvoiceResponse() {
  const queryClient = useQueryClient()
  return useMutation({
    retry: false,
    mutationFn: async (invoiceId: string): Promise<void> => {
      await fapiPost('/core/fapi/quicklinks.php', new URLSearchParams({ type: 'getzraresponseinvoice', cisInvcNo: invoiceId }))
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['zra', 'pending-sales'] }),
  })
}
