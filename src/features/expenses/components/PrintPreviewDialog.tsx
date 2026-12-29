import { useEffect, useRef, useState } from 'react'
import { Download, LoaderCircle, Printer, X } from 'lucide-react'
import { resolveBackendUrl } from '../../../api/backends'
import { backendPath, classicPageNeedsSignIn, fetchInvoicePdfByKey, showBackendFile, type BackendFile } from '../../../shared/backendFile'
import { LegacyReconnectForm } from '../../../shared/components/LegacyReconnect'

// The backend's "Print Preview": the receipt page (or a stored PDF) shown inside the app with a Print button. The page is embedded, not navigated to.
// It is a classic page and needs the classic session: without it the server answers its sign-in page (seen 28 Dec 2026 in the freight list's
// PDF preview), so the page is checked first and, when the server asks to sign in, the password is asked once (LegacyReconnectForm) before it is shown.
// On the deployed site (another origin than the backend) it is loaded from the backend's own address, and the browser does not let this page print
// a frame of another origin, so Print then opens it in its own tab.
// An invoice's own PDF (the freight invoice list) comes with the API key instead (backendFile.ts fetchInvoicePdfByKey): no password, it is shown
// from the app's own copy (so Print works on every address) and can be saved with Download. invoiceId saves the look-up of the id by its ref.
export function PrintPreviewDialog({ url, invoiceId, onClose }: { url: string; invoiceId?: number; onClose: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [file, setFile] = useState<{ file: BackendFile; src: string } | null>(null)
  const src = file?.src ?? resolveBackendUrl(backendPath(url))
  // 'check' until the first answer, 'signin' when the server sent its sign-in page, 'show' to load the frame
  const [state, setState] = useState<'check' | 'signin' | 'show'>('check')
  useEffect(() => {
    let live = true
    let objectUrl = ''
    void (async () => {
      const pdf = await fetchInvoicePdfByKey(url, invoiceId)
      if (!live) return
      if (pdf) {
        objectUrl = URL.createObjectURL(pdf.blob)
        setFile({ file: pdf, src: objectUrl })
        setState('show')
        return
      }
      const needs = await classicPageNeedsSignIn(url).catch(() => false)
      if (live) setState(needs ? 'signin' : 'show')
    })()
    return () => {
      live = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [url, invoiceId])
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div className={`flex max-h-[92vh] w-full ${file ? 'max-w-4xl' : 'max-w-lg'} flex-col overflow-hidden rounded-xl border border-border bg-surface`} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-text!">
            <Printer size={15} /> Print Preview
          </h3>
          <button type="button" onClick={onClose} className="text-text-faint hover:text-text" aria-label="Close">
            <X size={16} />
          </button>
        </div>
        {state === 'show' ? (
          <iframe ref={frame} src={src} title="Print preview" className="min-h-[65vh] w-full flex-1 bg-white" />
        ) : state === 'signin' ? (
          <div className="min-h-[30vh] px-4 py-4">
            <p className="text-sm text-text-muted">The server keeps this page behind its own sign-in. Enter your password once to show it.</p>
            <LegacyReconnectForm
              onReconnected={async () => {
                const needs = await classicPageNeedsSignIn(url).catch(() => true)
                if (!needs) setState('show')
                return !needs
              }}
            />
          </div>
        ) : (
          <p role="status" aria-busy="true" className="flex min-h-[30vh] items-center justify-center gap-2 text-sm text-text-muted">
            <LoaderCircle size={15} className="animate-spin" /> Loading…
          </p>
        )}
        <div className="flex justify-end gap-2 border-t border-border px-4 py-2.5">
          <button type="button" onClick={onClose} className="rounded-md border border-input-border px-3 py-1.5 text-sm text-text-muted hover:bg-surface-hover">
            Close
          </button>
          {file && (
            <button type="button" onClick={() => showBackendFile(file.file, 'download')} className="inline-flex items-center gap-1.5 rounded-md border border-input-border px-3 py-1.5 text-sm text-text hover:bg-surface-hover">
              <Download size={14} /> Download
            </button>
          )}
          <button
            type="button"
            disabled={state !== 'show'}
            onClick={() => {
              try {
                frame.current?.contentWindow?.focus()
                frame.current?.contentWindow?.print()
              } catch {
                window.open(src, '_blank', 'noopener')
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60"
          >
            <Printer size={14} /> Print
          </button>
        </div>
      </div>
    </div>
  )
}
