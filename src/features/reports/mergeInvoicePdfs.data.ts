import { useMutation } from '@tanstack/react-query'
import { fapi } from '../../api/axios'
import { fapiGet } from '../../api/fapiEnvelope'

// "Merge Selected PDFs" of the live Sales Invoices report (compta/facture/listreport.php), on compta/facture/fapi/merge_pdfs.php (API #676, round 20,
// BUG-244). GET ?invoice_ids=206,205 says which invoices have a PDF (read on newecuenta 28 Dec 2026: both have one, totals selected 2 / with_pdf 2 /
// missing 0, can_merge true, max_invoices 100). POST {invoice_ids, skip_missing?} answers the merged file itself (application/pdf); errors stay
// JSON, 409 for an invoice without a PDF unless skip_missing is sent. The POST only reads the stored PDFs, but it was not run on the live server.

export interface MergeCheck {
  items: Array<{ invoice_id: number; ref: string; has_pdf: boolean }>
  totals: { selected: number; with_pdf: number; missing: number }
  can_merge: boolean
  max_invoices: number
}

export const MERGE_PATH = '/compta/facture/fapi/merge_pdfs.php'

export const checkMergePdfs = (ids: number[]) => fapiGet<MergeCheck>(MERGE_PATH, { invoice_ids: ids.join(',') })

// An error answer arrives as a Blob (responseType blob); its JSON message is read out of it.
async function blobError(err: unknown): Promise<Error> {
  const data = (err as { response?: { data?: unknown } }).response?.data
  if (data instanceof Blob) {
    try {
      const j = JSON.parse(await data.text()) as { message?: string }
      if (j.message) return new Error(j.message)
    } catch {
      // not JSON: fall through to the generic message
    }
  }
  return err instanceof Error ? err : new Error('The PDFs could not be merged.')
}

export function useMergeInvoicePdfs() {
  return useMutation({
    mutationFn: async ({ ids, skipMissing }: { ids: number[]; skipMissing: boolean }) => {
      try {
        const res = await fapi.post<Blob>(MERGE_PATH, { invoice_ids: ids, ...(skipMissing ? { skip_missing: true } : {}) }, { responseType: 'blob' })
        const url = URL.createObjectURL(res.data)
        const a = document.createElement('a')
        a.href = url
        a.download = 'merged_invoices.pdf'
        a.click()
        URL.revokeObjectURL(url)
        return ids.length
      } catch (err) {
        throw await blobError(err)
      }
    },
  })
}
