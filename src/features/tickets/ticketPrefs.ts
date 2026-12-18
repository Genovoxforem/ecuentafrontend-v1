import { useState } from 'react'

// The live app's Settings tab, "My preferences (saved in this browser)": landing tab, rows per page, auto-refresh, compact rows and list columns.

export interface TicketPrefs {
  landing: 'dashboard' | 'list' | 'mine' | 'all'
  limit: number
  refresh: number // seconds, 0 = off
  compact: boolean
  cols: string[]
}

export const DEFAULT_TICKET_PREFS: TicketPrefs = { landing: 'dashboard', limit: 25, refresh: 0, compact: false, cols: ['ref', 'subject', 'type', 'thirdparty', 'assigned', 'datec', 'age', 'status'] }

// The live column choices; `ready` marks the ones ticket_list.php sends a value for.
export const TICKET_COLUMN_CHOICES: Array<{ key: string; label: string; ready: boolean }> = [
  { key: 'ref', label: 'Ref', ready: true },
  { key: 'subject', label: 'Subject', ready: true },
  { key: 'type', label: 'Type', ready: true },
  { key: 'category', label: 'Category', ready: false },
  { key: 'severity', label: 'Severity', ready: false },
  { key: 'thirdparty', label: 'Third party', ready: true },
  { key: 'project', label: 'Project', ready: false },
  { key: 'origin_email', label: 'Origin email', ready: false },
  { key: 'author', label: 'Author', ready: true },
  { key: 'assigned', label: 'Assigned to', ready: true },
  { key: 'datec', label: 'Created', ready: true },
  { key: 'date_read', label: 'Read on', ready: false },
  { key: 'date_close', label: 'Closed on', ready: true },
  { key: 'tms', label: 'Modified', ready: false },
  { key: 'date_last_msg_sent', label: 'Last message', ready: false },
  { key: 'age', label: 'Age / SLA', ready: true },
  { key: 'progress', label: 'Progress', ready: false },
  { key: 'tags', label: 'Tags', ready: false },
  { key: 'jobcards', label: 'Jobcards', ready: true },
  { key: 'status', label: 'Status', ready: true },
]

const KEY = 'ecuenta.ticketPrefs'

export function readTicketPrefs(): TicketPrefs {
  try {
    return { ...DEFAULT_TICKET_PREFS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<TicketPrefs>) }
  } catch {
    return DEFAULT_TICKET_PREFS
  }
}

export function useTicketPrefs() {
  const [prefs, setPrefs] = useState(readTicketPrefs)
  return {
    prefs,
    save: (next: TicketPrefs) => {
      localStorage.setItem(KEY, JSON.stringify(next))
      setPrefs(next)
    },
    reset: () => {
      localStorage.removeItem(KEY)
      setPrefs(DEFAULT_TICKET_PREFS)
    },
  }
}
