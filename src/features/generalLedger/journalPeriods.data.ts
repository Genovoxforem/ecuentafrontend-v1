// The period chips of the live journal pages. Dates are yyyy-MM-dd; the fiscal year starts in January on this instance.
export interface JournalPeriod {
  key: string
  label: string
  start: string
  end: string
}

const iso = (y: number, m: number, d: number) => {
  const date = new Date(Date.UTC(y, m, d))
  return date.toISOString().slice(0, 10)
}

export function journalPeriods(today = new Date()): JournalPeriod[] {
  const y = today.getFullYear()
  const m = today.getMonth()
  const quarter = m - (m % 3)
  return [
    { key: 'lastMonth', label: 'Last month', start: iso(y, m - 1, 1), end: iso(y, m, 0) },
    { key: 'thisMonth', label: 'This month', start: iso(y, m, 1), end: iso(y, m + 1, 0) },
    { key: 'thisQuarter', label: 'This quarter', start: iso(y, quarter, 1), end: iso(y, quarter + 3, 0) },
    { key: 'ytd', label: 'Fiscal YTD', start: iso(y, 0, 1), end: iso(y, m, today.getDate()) },
    { key: 'lastYear', label: 'Last fiscal year', start: iso(y - 1, 0, 1), end: iso(y - 1, 11, 31) },
  ]
}
