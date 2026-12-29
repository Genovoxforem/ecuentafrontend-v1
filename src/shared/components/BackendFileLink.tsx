import { useState, type AnchorHTMLAttributes, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { FileText, LoaderCircle, X } from 'lucide-react'
import { resolveBackendUrl } from '../../api/backends'
import { backendPath, ClassicSignInNeeded, fetchBackendFile, showBackendFile, type BackendFile } from '../backendFile'
import { LegacyReconnectForm } from './LegacyReconnect'

// A link to a file the server keeps (an invoice / order / proposal PDF, an attached file). A plain link opened /document.php without the classic
// session and showed the server's sign-in page instead of the file; this one fetches the file first (backendFile.ts) and opens or saves the real
// file. When the server asks to sign in, the password is asked once here (LegacyReconnectForm) and the file is fetched again.

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'download'> & {
  href: string
  /** save the file instead of opening it (the classic "download" icon) */
  download?: boolean | string
  children: ReactNode
}

export function BackendFileLink({ href, download, children, onClick, target: _target, rel: _rel, ...rest }: Props) {
  const [busy, setBusy] = useState(false)
  const [signIn, setSignIn] = useState(false)
  const [error, setError] = useState('')
  const [ready, setReady] = useState<BackendFile | null>(null)
  const how = download ? 'download' : 'open'
  const path = backendPath(href)

  async function run(win: Window | null): Promise<boolean> {
    setBusy(true)
    setError('')
    try {
      const file = await fetchBackendFile(path)
      if (typeof download === 'string' && download) file.name = download
      setSignIn(false)
      showBackendFile(file, how, win)
      return true
    } catch (e) {
      win?.close()
      if (e instanceof ClassicSignInNeeded) setSignIn(true)
      else setError(e instanceof Error ? e.message : 'The file could not be opened.')
      return false
    } finally {
      setBusy(false)
    }
  }

  function click(e: MouseEvent<HTMLAnchorElement>) {
    onClick?.(e)
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    if (busy) return
    // the tab is opened during the click: a tab opened after the download would be blocked as a pop-up
    const win = how === 'open' ? window.open('', '_blank') : null
    void run(win)
  }

  // after the password: fetch again; the file is then opened from the dialog's own button (a tab opened without a click is blocked)
  async function afterSignIn(): Promise<boolean> {
    try {
      const file = await fetchBackendFile(path)
      if (typeof download === 'string' && download) file.name = download
      setReady(file)
      return true
    } catch {
      return false
    }
  }

  const close = () => (setSignIn(false), setReady(null))
  return (
    <>
      <a href={resolveBackendUrl(path)} onClick={click} aria-busy={busy || undefined} {...rest}>
        {children}
      </a>
      {error && (
        <span role="alert" className="ml-1 text-xs text-danger">
          {error}
        </span>
      )}
      {signIn &&
        createPortal(
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4" onClick={close}>
            <div role="dialog" aria-modal="true" aria-label="Open the file" className="w-full max-w-md rounded-xl border border-border bg-surface p-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-start justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-text!">
                  <FileText size={15} /> Open the file
                </h3>
                <button type="button" aria-label="Close" onClick={close} className="text-text-faint hover:text-text">
                  <X size={16} />
                </button>
              </div>
              {ready ? (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="text-sm text-text">{ready.name}</span>
                  <button
                    type="button"
                    onClick={() => {
                      showBackendFile(ready, how)
                      close()
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md bg-brand px-3 text-xs font-medium text-white hover:bg-brand-hover"
                  >
                    {how === 'download' ? 'Download' : 'Open'}
                  </button>
                </div>
              ) : (
                <>
                  <p className="mt-2 text-sm text-text-muted">The server keeps this file behind its own sign-in. Enter your password once to open it.</p>
                  {busy ? (
                    <p className="mt-3 flex items-center gap-2 text-xs text-text-muted">
                      <LoaderCircle size={13} className="animate-spin" /> Loading…
                    </p>
                  ) : (
                    <LegacyReconnectForm onReconnected={afterSignIn} />
                  )}
                </>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
