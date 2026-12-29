import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Bell, CheckCircle2, Link2, X } from 'lucide-react'
import { useAuth } from '../../auth/AuthContext'
import { useCompanyAccountDetails } from '../../settings/settings.queries'
import { resolveLegacyRoute } from '../../../shared/legacyRoute'
import { writeSessionCache } from '../../../utils/sessionCache'
import { loadNewestUnread, loadUnreadCount, type UnreadAlertItem } from '../notifications.data'
import {
  TONES,
  TOAST_MS,
  alertBody,
  alertTitle,
  bridgeToast,
  detailLines,
  isPromptSnoozed,
  loadNotifSetup,
  markShown,
  pollMs,
  popupAllowed,
  promptAllowed,
  peopleLine,
  promptKey,
  shownKey,
  snoozePrompt,
  type NotifEngine,
  type NotifPrefs,
} from '../desktopAlerts'

const hasNotificationApi = () => typeof window !== 'undefined' && 'Notification' in window

// Runs after the page has loaded and gone idle, like live's _notifWhenIdle.
function whenIdle(fn: () => void): () => void {
  let cancelled = false
  let idleId: number | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  const run = () => {
    if (cancelled) return
    if (typeof window.requestIdleCallback === 'function') idleId = window.requestIdleCallback(() => !cancelled && fn(), { timeout: 4000 })
    else timer = setTimeout(() => !cancelled && fn(), 1500)
  }
  if (document.readyState === 'complete') run()
  else window.addEventListener('load', run, { once: true })
  return () => {
    cancelled = true
    window.removeEventListener('load', run)
    if (idleId !== undefined) window.cancelIdleCallback?.(idleId)
    if (timer) clearTimeout(timer)
  }
}

// The live "Desktop Notification" prompt (ENABLE / NOT NOW) and the pop-up for each new notification (BUG-246).
export function DesktopNotifications() {
  const { user } = useAuth()
  // core/fapi/company.php name = the company live names in the prompt (window.ECNOTIF.company)
  const { data: companyDetails, isPending: companyPending } = useCompanyAccountDetails()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [showPrompt, setShowPrompt] = useState(false)
  const [enabledNote, setEnabledNote] = useState(false)
  const [toast, setToast] = useState<UnreadAlertItem | null>(null)
  const lastCount = useRef<number | null>(null)
  // config + prefs_get, read once when the page goes idle (live _notifBootstrap)
  const setup = useRef<{ engine: NotifEngine | null; prefs: NotifPrefs | null }>({ engine: null, prefs: null })

  const userId = user?.id ?? ''
  const entity = user?.entity ?? ''
  const key = promptKey(userId, entity)
  const company = companyDetails?.name || 'Ecuenta'

  const fire = useCallback(
    async (count: number) => {
      if (!popupAllowed(setup.current.engine, setup.current.prefs)) return
      const item = await loadNewestUnread()
      if (!item || !markShown(shownKey(userId, item.id))) return
      const title = alertTitle(item)
      const body = alertBody(item, count)
      const route = resolveLegacyRoute(item.href)
      const absolute = new URL(route ?? window.location.pathname, window.location.href).href
      if (await bridgeToast(shownKey(userId, item.id), title, body, absolute)) return
      if (hasNotificationApi() && Notification.permission === 'granted') {
        const n = new Notification(title, { body, icon: '/favicon.png', tag: shownKey(userId, item.id) })
        n.onclick = () => {
          window.focus()
          if (route) navigate(route)
          n.close()
        }
      } else {
        setToast(item)
      }
    },
    [navigate, userId],
  )

  // Unread count every poll_seconds while the tab is visible; it also keeps the bell's number current.
  useEffect(() => {
    if (!userId) return
    let interval: ReturnType<typeof setInterval> | undefined
    let started = false
    const poll = async () => {
      try {
        const count = await loadUnreadCount()
        queryClient.setQueryData(['notifications', 'count', userId], count)
        writeSessionCache(`notifcount:${userId}`, count)
        if (lastCount.current !== null && count > lastCount.current) void fire(count).catch(() => undefined)
        lastCount.current = count
      } catch {
        // offline or signed out: try again on the next tick
      }
    }
    const stop = () => {
      if (interval) clearInterval(interval)
      interval = undefined
    }
    const start = () => {
      stop()
      if (!document.hidden) interval = setInterval(poll, pollMs(setup.current.engine))
    }
    const onVisibility = () => {
      if (!started) return
      if (document.hidden) stop()
      else {
        void poll()
        start()
      }
    }
    let alive = true
    const cancelIdle = whenIdle(() => {
      void loadNotifSetup().then((s) => {
        if (!alive) return
        setup.current = s
        started = true
        void poll()
        start()
        if (hasNotificationApi() && Notification.permission === 'default' && promptAllowed(s.engine, s.prefs) && !isPromptSnoozed(key)) setShowPrompt(true)
      })
    })
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      alive = false
      cancelIdle()
      stop()
      document.removeEventListener('visibilitychange', onVisibility)
      lastCount.current = null
    }
  }, [fire, key, queryClient, userId])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), TOAST_MS)
    return () => clearTimeout(t)
  }, [toast])

  useEffect(() => {
    if (!enabledNote) return
    const t = setTimeout(() => setEnabledNote(false), 4000)
    return () => clearTimeout(t)
  }, [enabledNote])

  const enable = async () => {
    setShowPrompt(false)
    try {
      const grant = await Notification.requestPermission()
      // Live also saves prefs browser=1 here (prefs_save). core/fapi/notifications.php has prefs_save since 26 Dec 2026, but it is a
      // write on the live server: not sent until one approved test (BUG-246).
      if (grant === 'granted') setEnabledNote(true)
    } catch {
      // the browser refused to ask
    }
    snoozePrompt(key)
  }

  const later = () => {
    snoozePrompt(key)
    setShowPrompt(false)
  }

  const accent = TONES[toast?.tone ?? 'slate'] ?? TONES.slate
  const tone = { accent, soft: `color-mix(in srgb, ${accent} 14%, transparent)`, border: `color-mix(in srgb, ${accent} 34%, transparent)` }
  const toastRoute = toast ? resolveLegacyRoute(toast.href) : null

  return (
    <>
      {/* waits for the company name so the text never flips from the fallback to the real name */}
      {showPrompt && !companyPending && (
        <div
          role="dialog"
          aria-label="Desktop Notification"
          className="fixed right-5 top-16 z-[1060] flex w-[min(430px,calc(100vw-40px))] items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3.5 shadow-[0_10px_34px_rgba(16,24,40,0.2)] max-sm:inset-x-3 max-sm:bottom-4 max-sm:top-auto max-sm:w-auto max-sm:flex-wrap animate-[toast-in_0.2s_ease-out_forwards]"
        >
          <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[10px] bg-brand/10 text-brand">
            <Bell size={16} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[0.86rem] font-bold text-text">Desktop Notification</div>
            <div className="mt-px text-[0.74rem] leading-snug text-text-muted">{company} requests permission to send you desktop notifications.</div>
          </div>
          <button type="button" onClick={() => void enable()} className="shrink-0 px-1 py-1.5 text-[0.72rem] font-bold tracking-wide text-[#16a34a] hover:underline">
            ENABLE
          </button>
          <button type="button" onClick={later} className="shrink-0 whitespace-nowrap px-1 py-1.5 text-[0.72rem] font-bold tracking-wide text-text-muted hover:underline">
            NOT NOW
          </button>
        </div>
      )}

      {enabledNote && (
        <div role="status" className="fixed bottom-4 right-4 z-[1080] flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-3 text-sm text-text shadow-lg">
          <CheckCircle2 size={16} className="text-[#16a34a]" />
          Desktop notifications enabled
        </div>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          onClick={() => {
            if (toastRoute) navigate(toastRoute)
            setToast(null)
          }}
          className={`fixed bottom-6 right-5 z-[1080] flex w-[min(380px,calc(100vw-40px))] items-start gap-2.5 rounded-xl border border-border bg-surface px-3.5 py-3 shadow-[0_12px_36px_rgba(16,24,40,0.22)] ${toastRoute ? 'cursor-pointer' : ''}`}
          style={{ borderLeft: `4px solid ${tone.accent}` }}
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg" style={{ background: tone.soft, color: tone.accent, border: `1px solid ${tone.border}` }}>
            <Bell size={15} />
          </span>
          <div className="min-w-0 flex-1">
            <strong className="block truncate text-[0.82rem] font-bold text-text">{alertTitle(toast)}</strong>
            <div className="mt-1 flex min-w-0 items-center gap-1.5">
              <span className="rounded-full px-2 py-px text-[0.66rem] font-semibold" style={{ background: tone.soft, color: tone.accent, border: `1px solid ${tone.border}` }}>
                {toast.moduleLabel}
              </span>
              {toast.reference && (
                <span className="inline-flex min-w-0 items-center gap-1 truncate rounded-full border border-border px-2 py-px text-[0.66rem] text-text-muted">
                  <Link2 size={10} className="shrink-0" />
                  <span className="truncate">{toast.reference}</span>
                </span>
              )}
            </div>
            {peopleLine(toast, ' ').length > 0 && <div className="mt-1 text-[0.69rem] leading-snug text-text-muted">{peopleLine(toast, ' ').join(' · ')}</div>}
            {detailLines(toast)
              .slice(0, 2)
              .map((line) => (
                <div key={line} className="mt-0.5 truncate text-[0.71rem] leading-snug text-text-muted">
                  {line}
                </div>
              ))}
          </div>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={(e) => {
              e.stopPropagation()
              setToast(null)
            }}
            className="shrink-0 px-1 py-0.5 text-text-muted hover:text-text"
          >
            <X size={15} />
          </button>
        </div>
      )}
    </>
  )
}
