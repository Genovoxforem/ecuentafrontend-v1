import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Bell, Check, RefreshCw } from 'lucide-react'
import { salonPost } from '../salon.api'
import { useSalonQuery } from '../salon.queries'

// The header bell of the classic app (AlertBell, action=staffAlerts): what needs someone's action now, with a count badge. Each alert opens the screen it names
// (its link "#/checkout" is the screen id). Checked again every 2 minutes and when the list opens. "Hide today" / "Show again" are the classic app's
// action=staffAlertHide (key, count, undo); its answer is the new alert list. Those two writes are built from the classic app's code and not run against live.
interface Alert {
  key: string
  level: 'bad' | 'warn' | 'info' | string
  count?: number
  title: string
  detail: string
  names?: string[]
  link: string
}
interface Alerts {
  alerts: Alert[]
  hidden?: Alert[]
}
const toPath = (link: string) => `/salon/${link.replace(/^#\/?/, '')}`
const LEVEL: Record<string, string> = { bad: 'border-l-danger', warn: 'border-l-amber-500', info: 'border-l-brand' }
const ALERTS_KEY = ['salon', 'staffAlerts', {}]

export function SalonAlertBell() {
  const qc = useQueryClient()
  const q = useSalonQuery<Alerts>('staffAlerts')
  const [open, setOpen] = useState(false)
  const [showHidden, setShowHidden] = useState(false)
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const refetch = q.refetch
  useEffect(() => {
    const t = setInterval(() => void refetch(), 120_000)
    return () => clearInterval(t)
  }, [refetch])
  useEffect(() => {
    if (!open) return
    void refetch()
    const off = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      btn.current?.focus()
    }
    document.addEventListener('mousedown', off)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', off)
      document.removeEventListener('keydown', esc)
    }
  }, [open, refetch])
  if (q.isError) return null
  const list = q.data?.alerts ?? []
  const hid = q.data?.hidden ?? []
  const n = list.length
  const bad = list.some((a) => a.level === 'bad')

  const hide = async (a: Alert, undo: boolean) => {
    setBusy(a.key)
    setNote(null)
    try {
      const r = await salonPost<Alerts>('staffAlertHide', { key: a.key, count: a.count || 1, undo: undo ? 1 : 0 })
      if (Array.isArray(r.alerts)) qc.setQueryData(ALERTS_KEY, r)
      else void refetch()
      setNote({ text: undo ? 'Shown again' : 'Hidden until tomorrow', bad: false })
    } catch (e) {
      setNote({ text: e instanceof Error ? e.message : 'Could not save', bad: true })
    } finally {
      setBusy('')
    }
  }

  return (
    <div ref={box} className="relative">
      <button
        ref={btn}
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={n ? `${n} thing${n === 1 ? '' : 's'} need${n === 1 ? 's' : ''} attention` : 'Notifications: nothing needs attention'}
        onClick={() => setOpen((o) => !o)}
        className="relative grid h-10 w-10 place-items-center rounded-full border border-border bg-surface text-text-muted transition-colors hover:bg-surface-hover hover:text-text!"
      >
        <Bell size={18} />
        {n > 0 && (
          <span aria-hidden="true" className={`absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full px-[5px] text-[11px] font-bold leading-none text-white ${bad ? 'bg-danger' : 'bg-amber-700'}`}>
            {n}
          </span>
        )}
      </button>
      {open && (
        <div role="region" aria-label="Needs attention" className="absolute right-0 top-[calc(100%+8px)] z-50 max-h-[70vh] w-[min(380px,calc(100vw-32px))] overflow-y-auto rounded-[14px] border border-border bg-surface shadow-xl">
          <div className="flex items-center justify-between border-b border-border py-2.5 pl-4 pr-3">
            <b className="text-sm text-text!">Needs attention</b>
            <button type="button" aria-label="Check again" onClick={() => void refetch()} className="grid h-7 w-7 place-items-center rounded-lg text-text-muted transition-colors hover:bg-surface-hover hover:text-text!">
              <RefreshCw size={14} className={q.isFetching ? 'animate-spin' : ''} />
            </button>
          </div>
          {!q.data ? (
            <p className="px-4 py-[18px] text-sm text-text-muted">Checking…</p>
          ) : !n ? (
            <p className="flex items-center gap-2 px-4 py-[18px] text-sm text-text-muted">
              <Check size={14} />
              {hid.length ? 'Nothing else needs attention.' : 'Nothing needs attention right now.'}
            </p>
          ) : (
            <ul className="p-1.5">
              {list.map((a) => (
                <li key={a.key} className="relative mb-1">
                  <Link to={toPath(a.link)} onClick={() => setOpen(false)} className={`flex flex-col gap-0.5 rounded-xl border-l-4 py-2.5 pl-3 pr-[96px] transition-colors hover:bg-surface-hover ${LEVEL[a.level] ?? 'border-l-border'}`}>
                    <b className="text-sm text-text!">{a.title}</b>
                    <span className="text-[12.5px] text-text-muted">{a.detail}</span>
                    {!!a.names?.length && (
                      <small className="break-words text-xs text-text-faint">
                        {a.names.join(' · ')}
                        {(a.count ?? 0) > a.names.length ? ' …' : ''}
                      </small>
                    )}
                  </Link>
                  <button
                    type="button"
                    disabled={busy === a.key}
                    aria-label={`Hide "${a.title}" for today`}
                    onClick={() => void hide(a, false)}
                    className="absolute right-2 top-2 min-h-7 rounded-full border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-text-muted transition-colors hover:bg-surface-hover hover:text-text! disabled:opacity-60"
                  >
                    {busy === a.key ? '…' : 'Hide today'}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {note && (
            <p role="status" className={`border-t border-border px-4 py-2 text-xs ${note.bad ? 'text-danger' : 'text-text-muted'}`}>
              {note.text}
            </p>
          )}
          {hid.length > 0 && (
            <div className="border-t border-border px-4 py-2.5 text-[13px]">
              <button type="button" aria-expanded={showHidden} onClick={() => setShowHidden((x) => !x)} className="font-medium text-brand hover:underline">
                {hid.length} hidden for today · {showHidden ? 'Close' : 'Show'}
              </button>
              {showHidden && (
                <ul className="mt-2">
                  {hid.map((a) => (
                    <li key={a.key} className="flex items-center justify-between gap-2 border-t border-border py-1.5">
                      <span className="text-[13px] text-text-muted">{a.title}</span>
                      <button
                        type="button"
                        disabled={busy === a.key}
                        onClick={() => void hide(a, true)}
                        className="rounded-lg px-2 py-1 text-xs font-semibold text-text-muted transition-colors hover:bg-surface-hover hover:text-text! disabled:opacity-60"
                      >
                        Show again
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
