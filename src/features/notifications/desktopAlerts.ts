import type { UnreadAlertItem } from './notifications.data'

// The live "Desktop Notification" prompt and the pop-up for a new notification, ported from the classic
// /theme/common/js/ecnotif-v1.js (read on newecuenta, 17 Dec 2026). Same rules, same storage keys:
//  - the prompt shows while the browser permission is still "default" and it is not snoozed;
//  - ENABLE asks the browser, NOT NOW (or any answer) hides it for 30 days in localStorage;
//  - every POLL_MS while the tab is visible the unread count is read; when it goes up, the newest unread
//    item pops up once (OS notification when allowed, else a card in the page for 9 s).
// Not in the JSON yet (BUG-246): the server switch + poll seconds (config), the user's prefs (browser / quiet
// hours) and prefs_save. POLL_MS is the poll_seconds live answered on 17 Dec 2026 (120).

export const PROMPT_SNOOZE_MS = 30 * 86_400_000
export const POLL_MS = 120_000
export const TOAST_MS = 9_000

export const promptKey = (userId: string, entity: string) => `ec_desktop_notif_${userId}_${entity}`
export const shownKey = (userId: string, itemId: string) => `ec-notification-${userId}-${itemId}`

export function isPromptSnoozed(key: string, now = Date.now()): boolean {
  try {
    const v = JSON.parse(localStorage.getItem(key) || 'null') as { until?: number } | null
    return !!(v && v.until && v.until > now)
  } catch {
    return false
  }
}

export function snoozePrompt(key: string, now = Date.now()) {
  try {
    localStorage.setItem(key, JSON.stringify({ until: now + PROMPT_SNOOZE_MS }))
  } catch {
    // storage full or blocked: the prompt simply shows again next time
  }
}

// True the first time an item is seen; the classic page uses the same key so an item pops up once per browser.
export function markShown(key: string): boolean {
  try {
    if (localStorage.getItem(key)) return false
    localStorage.setItem(key, String(Date.now()))
  } catch {
    // no storage: show it
  }
  return true
}

// _notifDetailLines: the item's details (or its message split on " · "), without the "By …" line and repeats.
export function detailLines(item: UnreadAlertItem): string[] {
  const lines = item.details.length ? item.details : item.message ? item.message.split(' · ') : []
  const seen = new Set<string>()
  return lines
    .map((x) => x.trim())
    .filter((x) => {
      if (!x || /^By\s+/i.test(x) || seen.has(x)) return false
      seen.add(x)
      return true
    })
}

export const alertTitle = (item: UnreadAlertItem) => item.eventLabel || item.title || 'Ecuenta'

export function peopleLine(item: UnreadAlertItem, sep: string, created = 'Created by ', other = 'Action by '): string[] {
  const people: string[] = []
  if (item.actorName) people.push((item.action === 'created' ? created : other) + item.actorName)
  if (item.subjectName) people.push((item.subjectLabel || 'Concerns') + sep + item.subjectName)
  return people
}

// The OS notification body, as live builds it: ref, "Created by: …", "Customer: …", up to 3 detail lines.
export function alertBody(item: UnreadAlertItem, count: number): string {
  const parts: string[] = []
  if (item.reference) parts.push(item.reference)
  parts.push(...peopleLine(item, ': ', 'Created by: ', 'Action by: '))
  parts.push(...detailLines(item).slice(0, 3))
  if (parts.length) return parts.join('\n')
  return item.message || `${count} unread notification${count === 1 ? '' : 's'}`
}

// The live card's accent per module tone (workspace.css .tone-*); the soft fill and border are mixed from it, as live does in dark mode.
export const TONES: Record<string, string> = {
  blue: '#2563eb',
  green: '#059669',
  cyan: '#0891b2',
  teal: '#0f766e',
  indigo: '#4f46e5',
  violet: '#7c3aed',
  purple: '#9333ea',
  rose: '#e11d48',
  orange: '#ea580c',
  lime: '#65a30d',
  amber: '#d97706',
  slate: '#64748b',
}

// Optional local helper (ecuenta-notify-agent on 127.0.0.1:8777) that live tries first; false fast when none runs.
export async function bridgeToast(id: string, title: string, body: string, url: string): Promise<boolean> {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), 1500)
  try {
    const r = await fetch('http://127.0.0.1:8777/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ id, title, body, url }),
      signal: ctl.signal,
    })
    return r.ok
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}
