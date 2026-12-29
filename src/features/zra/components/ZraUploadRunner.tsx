import { useEffect, useRef, useState } from 'react'
import { Check, Loader2, X } from 'lucide-react'

// The live ZraUploadRunner (custom/zra/js/zra-upload-runner.js, newecuenta 29 Dec 2026): sends the chosen rows to ZRA one at a time (the VSDC
// rate-limits, so never in parallel), with a progress bar and a line per row as it is answered, "Stop after current", then the summary
// "N uploaded, M failed[, K not sent (stopped)]." and Close. Used by the Un-uploaded Products and the Un-uploaded Stock movements pages.

export interface RunnerItem {
  id: string
  label: string
}
export interface RunnerResult {
  ok: boolean
  code: string
  msg: string
}

interface Line extends RunnerItem {
  state: 'run' | 'ok' | 'bad'
  code: string
  msg: string
}

export function ZraUploadRunner({ title, items, send, onDone }: { title: string; items: RunnerItem[]; send: (item: RunnerItem) => Promise<RunnerResult>; onDone: (r: { ok: number; failed: number }) => void }) {
  const [lines, setLines] = useState<Line[]>([])
  const [finished, setFinished] = useState(false)
  const [stopping, setStopping] = useState(false)
  const stopRef = useRef(false)
  const counts = useRef({ ok: 0, failed: 0 })
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    void (async () => {
      for (const it of items) {
        if (stopRef.current) break
        setLines((l) => [...l, { ...it, state: 'run', code: '', msg: '' }])
        let res: RunnerResult
        try {
          res = await send(it)
        } catch (e) {
          res = { ok: false, code: 'ERR', msg: e instanceof Error ? e.message : String(e) }
        }
        if (res.ok) counts.current.ok++
        else counts.current.failed++
        setLines((l) => l.map((x) => (x.id === it.id && x.state === 'run' ? { ...x, state: res.ok ? 'ok' : 'bad', code: res.code, msg: res.msg } : x)))
      }
      setFinished(true)
    })()
  }, [items, send])

  const close = () => onDone(counts.current)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && finished) onDone(counts.current)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [finished, onDone])

  const done = lines.filter((l) => l.state !== 'run').length
  const okN = lines.filter((l) => l.state === 'ok').length
  const badN = lines.filter((l) => l.state === 'bad').length
  const left = items.length - done
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div role="dialog" aria-modal="true" aria-label={title} className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-xl border border-border bg-surface shadow-xl">
        <div className="border-b border-border px-5 py-3 text-base font-semibold text-text">{title}</div>
        <div className="min-h-0 flex-1 overflow-auto px-5 py-4">
          <progress className="h-2 w-full accent-brand" max={items.length} value={done} aria-label="Upload progress" />
          <p className="mt-2 text-sm text-text" aria-live="polite">
            {finished ? (
              <>
                <b>{okN} uploaded</b>, <b className={badN ? 'text-danger' : ''}>{badN} failed</b>
                {left > 0 ? `, ${left} not sent (stopped)` : ''}.
              </>
            ) : done === 0 ? (
              `Sending 0 of ${items.length}…`
            ) : (
              `Sent ${done} of ${items.length} — ${okN} uploaded, ${badN} failed`
            )}
          </p>
          <ol className="mt-3 space-y-1.5 text-sm">
            {lines.map((l) => (
              <li key={l.id} className={`flex items-start gap-2 ${l.state === 'bad' ? 'text-danger' : 'text-text'}`}>
                {l.state === 'run' ? <Loader2 size={14} className="mt-0.5 shrink-0 animate-spin" /> : l.state === 'ok' ? <Check size={14} className="mt-0.5 shrink-0 text-success-fg" /> : <X size={14} className="mt-0.5 shrink-0" />}
                <span>
                  <b>{l.label}</b>
                  {l.state !== 'run' && (
                    <>
                      {' — '}
                      {l.state === 'ok' ? 'uploaded' : 'failed'}
                      {l.code && <span className="font-mono"> [{l.code}]</span>}
                      {l.msg && ` ${l.msg}`}
                    </>
                  )}
                </span>
              </li>
            ))}
          </ol>
        </div>
        <div className="flex justify-end gap-2 border-t border-border px-5 py-3">
          {!finished && (
            <button
              type="button"
              disabled={stopping}
              onClick={() => {
                stopRef.current = true
                setStopping(true)
              }}
              className="rounded-md border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover disabled:opacity-60"
            >
              {stopping ? 'Stopping…' : 'Stop after current'}
            </button>
          )}
          <button type="button" disabled={!finished} onClick={close} className="rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60">
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
