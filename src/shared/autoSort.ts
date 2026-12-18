// Click-to-sort for every plain table that does not already sort itself: click a column header for A→Z, again for Z→A.
// Rows are reordered on screen only, so a list the server pages is sorted within the page being shown.
// Left alone: tables marked data-no-sort (own sorting, expandable rows, calendars, statements), nested tables, grouped
// tables (several bodies or full-width rows inside the body) and tables whose headers are already clickable.
import { repaginate } from './autoPaginate'

type Dir = 'asc' | 'desc'
const states = new WeakMap<HTMLTableElement, { col: number; dir: Dir }>()

const NOT_A_COLUMN = /^(#|actions?|options?)?$/i
const TOTAL_ROW = /^\s*(grand\s+|sub-?\s*)?totals?\b/i
const WEEKDAY = /^(mon|monday|sun|sunday)$/i

const cellText = (cell: Element | undefined): string => {
  if (!cell) return ''
  const field = cell.querySelector<HTMLInputElement | HTMLSelectElement>('input:not([type="hidden"]), select, textarea')
  if (field instanceof HTMLSelectElement) return field.selectedOptions[0]?.textContent?.trim() ?? ''
  if (field && field.type === 'checkbox') return (field as HTMLInputElement).checked ? '1' : '0'
  if (field) return field.value.trim()
  return (cell.textContent ?? '').trim()
}

// A number for amounts ("ZMW 1,234.50", "-3", "16%", "7d") and dates, else null so the text itself is compared.
export function sortNumber(text: string): number | null {
  const amount = /^([+-])?\s*(?:ZMW|USD|K|\$|€|£)?\s*([+-]?\d[\d,]*(?:\.\d+)?|[+-]?\.\d+)\s*(?:%|ZMW|USD|d|\/d)?$/i.exec(text)
  if (amount) return Number(amount[2].replace(/,/g, '')) * (amount[1] === '-' ? -1 : 1)
  const slash = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[ ,]+(\d{1,2}):(\d{2}))?/.exec(text)
  if (slash) {
    const [, a, b, year, h = '0', m = '0'] = slash
    // Month first, as the server writes dates, unless the first part cannot be a month.
    const [month, day] = Number(a) > 12 ? [Number(b), Number(a)] : [Number(a), Number(b)]
    return new Date(Number(year), month - 1, day, Number(h), Number(m)).getTime()
  }
  if (/^(\d{1,2}[ -][A-Za-z]{3,9}[ ,-]+\d{2,4}|[A-Za-z]{3,9} \d{1,2}, \d{4})/.test(text)) {
    const parsed = Date.parse(text)
    if (!Number.isNaN(parsed)) return parsed
  }
  return null
}

const isBlank = (text: string) => text === '' || text === '-' || text === '—'

// Blank cells stay at the bottom in both directions.
export function compareCells(a: string, b: string, dir: Dir): number {
  if (isBlank(a) || isBlank(b)) return isBlank(a) === isBlank(b) ? 0 : isBlank(a) ? 1 : -1
  const x = sortNumber(a)
  const y = sortNumber(b)
  const result = x !== null && y !== null ? x - y : a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
  return dir === 'asc' ? result : -result
}

// The rows a server-paged DataTable is showing, ordered by one of their fields (for columns the server cannot sort).
export function sortPageRows<T>(rows: T[] | undefined, key: string, dir: Dir): T[] | undefined {
  if (!rows || !key) return rows
  const read = (row: T) => String((row as Record<string, unknown>)[key] ?? '')
  return [...rows].sort((a, b) => compareCells(read(a), read(b), dir))
}

function headerCells(table: HTMLTableElement): HTMLTableCellElement[] | null {
  if (table.closest('[data-no-sort]') || table.closest('table table, td table, th table')) return null
  const head = table.tHead
  if (!head || head.rows.length !== 1 || table.tBodies.length !== 1) return null
  const cells = Array.from(head.rows[0].cells)
  const ownSorting = cells.some(
    (th) => !th.dataset.autoSort && (th.hasAttribute('aria-sort') || th.matches('.cursor-pointer') || !!th.querySelector('button, a, .cursor-pointer')),
  )
  if (ownSorting || cells.some((th) => th.colSpan > 1 || WEEKDAY.test((th.textContent ?? '').trim()))) return null
  return cells
}

// Total rows and rows marked data-sort-pin stay at the bottom; null means the body is grouped and must not be reordered.
function bodyRows(table: HTMLTableElement): { movable: HTMLTableRowElement[]; pinned: HTMLTableRowElement[] } | null {
  const movable: HTMLTableRowElement[] = []
  const pinned: HTMLTableRowElement[] = []
  for (const row of Array.from(table.tBodies[0].rows)) {
    const first = Array.from(row.cells).find((c) => (c.textContent ?? '').trim() !== '')
    if (row.hasAttribute('data-sort-pin') || TOTAL_ROW.test(first?.textContent ?? '')) pinned.push(row)
    else movable.push(row)
  }
  const spans = movable.some((row) => Array.from(row.cells).some((c) => c.colSpan > 1 || c.rowSpan > 1))
  // One full-width row on its own is the "nothing to show" or "loading" row.
  if (spans && !(movable.length === 1 && movable[0].cells.length === 1)) return null
  return { movable, pinned }
}

function unmark(cells: HTMLTableCellElement[]) {
  cells.forEach((th) => {
    if (!th.dataset.autoSort) return
    delete th.dataset.autoSort
    th.removeAttribute('aria-sort')
    th.removeAttribute('tabindex')
  })
}

function apply(table: HTMLTableElement, keepPage: boolean) {
  const cells = headerCells(table)
  if (!cells) return
  const rows = bodyRows(table)
  if (!rows) return unmark(cells)
  const state = states.get(table)
  cells.forEach((th, i) => {
    if (NOT_A_COLUMN.test((th.textContent ?? '').trim()) || th.querySelector('input')) return
    const mark = state?.col === i ? state.dir : 'none'
    // Only write on a change, so this never keeps the mutation observer busy.
    if (th.dataset.autoSort === mark) return
    th.dataset.autoSort = mark
    th.tabIndex = 0
    if (mark === 'none') th.removeAttribute('aria-sort')
    else th.setAttribute('aria-sort', mark === 'asc' ? 'ascending' : 'descending')
  })
  if (!state) return
  const current = Array.from(table.tBodies[0].rows)
  const sorted = rows.movable
    .map((row) => ({ row, value: cellText(row.cells[state.col]) }))
    .sort((a, b) => compareCells(a.value, b.value, state.dir))
    .map((x) => x.row)
  const wanted = [...sorted, ...rows.pinned]
  if (wanted.every((row, i) => row === current[i])) return
  table.tBodies[0].append(...wanted)
  repaginate(table, keepPage)
}

export function installAutoSort(root: HTMLElement): () => void {
  let frame = 0
  const run = () => {
    frame = 0
    root.querySelectorAll('table').forEach((t) => apply(t as HTMLTableElement, true))
  }
  const observer = new MutationObserver(() => {
    if (!frame) frame = requestAnimationFrame(run)
  })
  const toggle = (event: Event) => {
    const th = (event.target as HTMLElement).closest?.<HTMLTableCellElement>('th[data-auto-sort]')
    const table = th?.closest('table')
    if (!th || !table) return
    if (event instanceof KeyboardEvent) {
      if (event.key !== 'Enter' && event.key !== ' ') return
      event.preventDefault()
    }
    const state = states.get(table)
    states.set(table, { col: th.cellIndex, dir: state?.col === th.cellIndex && state.dir === 'asc' ? 'desc' : 'asc' })
    apply(table, false)
  }
  observer.observe(root, { childList: true, subtree: true, characterData: true })
  root.addEventListener('click', toggle)
  root.addEventListener('keydown', toggle)
  run()
  return () => {
    observer.disconnect()
    root.removeEventListener('click', toggle)
    root.removeEventListener('keydown', toggle)
    if (frame) cancelAnimationFrame(frame)
    root.querySelectorAll('table').forEach((t) => unmark(Array.from((t as HTMLTableElement).tHead?.rows[0]?.cells ?? [])))
  }
}
