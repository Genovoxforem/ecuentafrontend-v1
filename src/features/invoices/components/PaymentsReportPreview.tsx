import { useMemo, useRef, useState } from 'react'
import { FileText, LoaderCircle, Printer, X } from 'lucide-react'
import { useGeneralSettings } from '../../settings/settings.queries'
import { paymentReportHtml, usePaymentReportMonth } from '../paymentsReport.data'

// A built payments report (payments-YYYY-MM.pdf) opened inside the app with no password: the month is read from
// compta/paiement/fapi/rapport.php with the API key and laid out like the stored PDF (paymentsReport.data.ts). The stored file itself is
// only served by /document.php behind the classic sign-in (BUG-286). Print prints the frame (the browser's "Save as PDF" keeps a copy).
export function PaymentsReportPreview({ file, year, month, onClose }: { file: string; year: number; month: number; onClose: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const { data, isLoading, isError, error, refetch } = usePaymentReportMonth(year, month)
  const company = useGeneralSettings().data?.app_name ?? ''
  // the build date printed on the page: the day it is opened (the lines are today's payments of the month)
  const [today] = useState(() => {
    const t = new Date()
    return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
  })
  const html = useMemo(() => (data ? paymentReportHtml(data, { company, year, month, builtAt: today }) : ''), [data, company, year, month, today])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-label={file}
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-border bg-surface"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-text!">
            <FileText size={15} className="text-danger" /> {file}
          </h3>
          <button type="button" onClick={onClose} className="text-text-faint hover:text-text" aria-label="Close">
            <X size={16} />
          </button>
        </div>
        {html ? (
          <iframe ref={frame} srcDoc={html} title={file} className="min-h-[65vh] w-full flex-1 bg-white" />
        ) : isError ? (
          <div className="flex min-h-[30vh] flex-col items-center justify-center gap-3 px-4 text-sm text-text-muted">
            <p role="alert">Couldn't load the payments of this month: {error instanceof Error ? error.message : 'Unknown error.'}</p>
            <button type="button" onClick={() => refetch()} className="rounded-md border border-input-border px-3 py-1.5 text-sm text-text hover:bg-surface-hover">
              Retry
            </button>
          </div>
        ) : (
          <p role="status" aria-busy={isLoading} className="flex min-h-[30vh] items-center justify-center gap-2 text-sm text-text-muted">
            <LoaderCircle size={15} className="animate-spin" /> Loading…
          </p>
        )}
        <div className="flex items-center justify-between gap-2 border-t border-border px-4 py-2.5">
          <p className="text-xs text-text-faint">Built now from this month's payment records, so a payment recorded after the file was built is included.</p>
          <div className="flex shrink-0 gap-2">
            <button type="button" onClick={onClose} className="rounded-md border border-input-border px-3 py-1.5 text-sm text-text-muted hover:bg-surface-hover">
              Close
            </button>
            <button
              type="button"
              disabled={!html}
              onClick={() => frame.current?.contentWindow?.print()}
              className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
            >
              <Printer size={14} /> Print
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
