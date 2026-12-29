import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeftRight,
  Ban,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Copy,
  Eraser,
  Filter,
  Flag,
  Info,
  List,
  ListOrdered,
  PaintBucket,
  Pencil,
  Play,
  Plus,
  Printer,
  Redo2,
  Tag,
  Trash2,
  Undo2,
} from 'lucide-react'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { ROUTES } from '../../../routes'
import { shortDay } from '../inventoryList.data'
import {
  cardKey,
  countSums,
  costOf,
  countedOf,
  diffOf,
  fetchCard,
  lineName,
  lotMissing,
  mapCard,
  noLot,
  parseQty,
  postCard,
  round6,
  saveLines,
  scanCodes,
  useInventoryCard,
  useInventoryFlags,
  useSetCard,
  validQty,
  type CardLine,
  type CardUser,
  type InventoryCardData,
  type InventoryFlags,
  type LineEdits,
  type SaveRow,
} from '../inventoryCard.data'
import { AddLineDialog, CodesDialog, FinishDialog, GiveLotsDialog, ModifyDialog, StartDialog, type AddPreset } from './InventoryCardDialogs'
import { InventoryPrintDialog } from './InventoryPrintDialog'

const BTN = 'inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 text-sm text-text hover:bg-surface-hover disabled:opacity-60'
const PRIMARY = 'inline-flex h-8 items-center gap-1.5 rounded-md bg-brand px-3 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60'
const DANGER = 'inline-flex h-8 items-center gap-1.5 rounded-md border border-danger/40 px-3 text-sm text-danger hover:bg-danger/10'
const GHOST = 'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm text-text-muted hover:bg-surface-hover'
const INPUT = 'h-9 rounded-md border border-input-border bg-input-bg px-3 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'
const PAGE = 50
const NO_FLAGS: InventoryFlags = { productbatch: false, barcode: false, manageRealPmp: false, eatby: false, sellby: false }
// live card.js head(): 0 neutral Draft, 1 warn Counting, 2 ok Recorded, 9 bad Cancelled
const STATUS: Record<number, [string, string]> = {
  0: ['Draft', 'bg-neutral-bg text-neutral-fg'],
  1: ['Counting', 'bg-warning-bg text-warning-fg'],
  2: ['Recorded', 'bg-success-bg text-success-fg'],
  9: ['Cancelled', 'bg-danger-bg text-danger-fg'],
}
type FilterKey = 'all' | 'todo' | 'done' | 'diff' | 'nolot'
const FILTER_LABEL: Record<FilterKey, string> = { all: 'All', todo: 'Not counted', done: 'Counted', diff: 'Differences', nolot: 'No lot' }

const num = (n: number, digits?: number) => n.toLocaleString('en-US', digits === undefined ? undefined : { minimumFractionDigits: digits, maximumFractionDigits: digits })
const money = (n: number) => num(n || 0, 2)
const signed = (n: number, text: string) => (n > 0 ? '+' : '') + text
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))
const cardPath = (id: number, tab: string) => `${ROUTES.inventoryDetail.replace(':id', String(id))}?tab=${tab}`
const productPath = (id: number) => ROUTES.productDetail.replace(':id', String(id))
const warehousePath = (id: number) => ROUTES.warehouseDetail.replace(':id', String(id))
const today = () => new Date().toISOString().slice(0, 10)

function Card({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h2 className="text-base font-semibold text-text!">{title}</h2>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  )
}

function Empty({ icon, text, children }: { icon: ReactNode; text: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-text-muted">
      {icon}
      <p>{text}</p>
      {children && <div data-keep-visible>{children}</div>}
    </div>
  )
}

// One inventory count as live shows it (product/inventory/list.php#/card/<id>, product/inventory/js/card.js,
// newecuenta 29 Dec 2026): the header with the actions the answer allows, the figures, the Count / Details tabs, the
// scan box, the lines saved while typing, and the Start / Finish / Modify / Add a line / Give lots / Enter many codes
// dialogs. Reads product/inventory/fapi/list.php?id=; changes through card.php and scan.php. "Send mail" opens the
// classic mail page on live and is left out here.
export function InventoryCardPage() {
  const { id } = useParams()
  return <CardScreen key={id} id={Number(id) || 0} />
}

function CardScreen({ id }: { id: number }) {
  const [sp, setSp] = useSearchParams()
  const tab = sp.get('tab') === 'card' ? 'card' : 'inventory'
  const navigate = useNavigate()
  const confirm = useConfirm()
  const qc = useQueryClient()
  const { data: card, isLoading, isError, error, refetch } = useInventoryCard(id)
  const { data: flags = NO_FLAGS } = useInventoryFlags()
  const setCard = useSetCard(id)

  const [edits, setEditsState] = useState<LineEdits>({})
  const editsRef = useRef<LineEdits>({})
  const putEdits = (next: LineEdits) => {
    editsRef.current = next
    setEditsState(next)
  }
  const [saving, setSaving] = useState(false)
  const [failed, setFailedState] = useState('')
  const failedRef = useRef('')
  const setFailed = (t: string) => {
    failedRef.current = t
    setFailedState(t)
  }
  const savingRef = useRef<Promise<boolean> | null>(null)
  const timerRef = useRef<number | undefined>(undefined)
  const queueRef = useRef<Promise<unknown>>(Promise.resolve())

  const [filter, setFilter] = useState<FilterKey>('all')
  const [keep, setKeep] = useState<number[]>([])
  const [find, setFind] = useState('')
  const [only, setOnly] = useState('')
  const [at, setAt] = useState('')
  const [per, setPer] = useState('1')
  const [page, setPage] = useState(0)
  const [flash, setFlash] = useState<number | null>(null)
  const [said, setSaid] = useState<{ text: string; tone: string; newLot?: string }>({ text: '', tone: '' })
  const [notice, setNotice] = useState<{ text: string; tone: 'ok' | 'bad' } | null>(null)
  const [dialog, setDialog] = useState<
    | { kind: 'start' | 'finish' | 'edit' | 'codes' | 'print' }
    | { kind: 'add'; preset: AddPreset }
    | { kind: 'lots'; line: CardLine }
    | null
  >(null)
  const codeRef = useRef<HTMLInputElement>(null)
  const rowsRef = useRef<HTMLDivElement>(null)

  const toast = (text: string, tone: 'ok' | 'bad' = 'ok') => setNotice({ text, tone })
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 4000)
    return () => clearTimeout(t)
  }, [notice])

  /* ---------- server ---------- */
  const current = () => qc.getQueryData<InventoryCardData>(cardKey(id))
  /** Show the count as the server just returned it */
  const show = (d: InventoryCardData, newLine?: number) => {
    if (current()?.inventory.status !== d.inventory.status) putEdits({})
    setCard(d)
    setFlash(newLine || null)
  }
  const schedule = () => {
    window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => void saveRef.current(), 700)
  }
  /** Save what was typed. One request at a time; true when everything is saved. */
  const save = async (): Promise<boolean> => {
    if (savingRef.current) {
      const ok = await savingRef.current
      return Object.keys(editsRef.current).length ? saveRef.current() : ok
    }
    const cur = current()
    if (!cur) return true
    const rows: SaveRow[] = []
    const sent: LineEdits = {}
    let wrong = false
    for (const [k, e] of Object.entries(editsRef.current)) {
      if (!validQty(e.qty ?? '') || !validQty(e.pmp ?? '')) {
        wrong = true
        continue
      }
      const l = cur.lines.find((x) => x.id === Number(k))
      if (!l) continue
      const row: SaveRow = { id: l.id, qty_view: e.qty === undefined ? l.qtyView : parseQty(e.qty) }
      if (e.pmp !== undefined) {
        const p = parseQty(e.pmp)
        row.pmp_real = p === null ? '' : p
      }
      sent[l.id] = { ...e }
      rows.push(row)
    }
    if (!rows.length) return !wrong
    setFailed('')
    setSaving(true)
    const run = (async () => {
      try {
        await saveLines(id, rows)
        const now = current()
        if (now)
          qc.setQueryData<InventoryCardData>(cardKey(id), {
            ...now,
            lines: now.lines.map((l) => {
              const r = rows.find((x) => x.id === l.id)
              if (!r) return l
              return { ...l, qtyView: r.qty_view, ...(r.pmp_real !== undefined && r.pmp_real !== '' ? { pmpRealEffective: r.pmp_real } : {}) }
            }),
          })
        const left = { ...editsRef.current }
        for (const r of rows) {
          const e = left[r.id]
          const was = sent[r.id]
          if (e && e.qty === was.qty && e.pmp === was.pmp) delete left[r.id] // else typed on meanwhile
        }
        putEdits(left)
        return !wrong
      } catch (e) {
        setFailed(errText(e))
        return false
      }
    })()
    savingRef.current = run
    const ok = await run
    savingRef.current = null
    setSaving(false)
    if (ok && Object.keys(editsRef.current).length) schedule()
    return ok
  }
  const saveRef = useRef(save)
  useEffect(() => {
    saveRef.current = save
  })
  /** Everything typed must be saved before the server works with the count */
  const saved = async () => {
    const ok = await saveRef.current()
    if (!ok) toast(failedRef.current ? `Your last counts are not saved: ${failedRef.current}` : 'Correct the quantity marked in red first', 'bad')
    return ok
  }
  // Leaving the page or the window: what was just typed is still sent
  useEffect(() => {
    const unload = (e: BeforeUnloadEvent) => {
      if (Object.keys(editsRef.current).length) {
        void saveRef.current()
        e.preventDefault()
      }
    }
    window.addEventListener('beforeunload', unload)
    const pending = editsRef
    const timer = timerRef
    const saver = saveRef
    return () => {
      window.removeEventListener('beforeunload', unload)
      window.clearTimeout(timer.current)
      if (Object.keys(pending.current).length) void saver.current()
    }
  }, [])

  const goTab = (t: 'inventory' | 'card') => {
    const next = new URLSearchParams(sp)
    next.set('tab', t)
    setSp(next, { replace: true })
  }

  if (isLoading) {
    return (
      <div className="space-y-3" aria-busy="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-20 animate-pulse rounded-lg border border-border bg-surface" />
        ))}
      </div>
    )
  }
  if (isError || !card) {
    return (
      <div className="space-y-3">
        <div role="alert" className="rounded-md border border-danger/40 bg-danger-bg px-3 py-2 text-sm text-danger-fg">
          {errText(error ?? 'Inventory not found')}{' '}
          <button type="button" onClick={() => void refetch()} className="underline">
            Try again
          </button>
        </div>
        <Link to={ROUTES.inventoryList} className={BTN}>
          All inventories
        </Link>
      </div>
    )
  }

  const v = card.inventory
  const a = (k: string) => card.actions[k]?.allowed ?? false
  const counting = v.status === 1 && a('savelines')
  const lotsOn = flags.productbatch || card.lines.some((l) => l.batch)
  const whs = Array.from(new Map(card.lines.map((l) => [l.fkWarehouse, l.warehouse])).values())
  const many = whs.length > 1 || !v.fkWarehouse
  const t = countSums(card.lines, edits)
  const FILTERS: Record<FilterKey, (l: CardLine) => boolean> = {
    all: () => true,
    todo: (l) => countedOf(l, edits) === null,
    done: (l) => countedOf(l, edits) !== null,
    diff: (l) => !!diffOf(l, edits),
    nolot: (l) => lotMissing(l, edits),
  }
  const line = (lid: number) => card.lines.find((l) => l.id === lid)

  const pickFilter = (k: FilterKey) => {
    setFilter(k)
    setPage(0)
    setKeep([])
    setFlash(null)
    if (tab !== 'inventory') goTab('inventory')
  }
  /** After typing: the figures follow at once, the save a moment later */
  const edit = (lid: number, key: 'qty' | 'pmp', value: string) => {
    putEdits({ ...editsRef.current, [lid]: { ...editsRef.current[lid], [key]: value } })
    setFailed('')
    setKeep((k) => (k.includes(lid) ? k : [...k, lid])) // stays on screen when it no longer fits the filter
    schedule()
  }

  /* ---------- scan ---------- */
  const sendCodes = async (data: Record<string, unknown>) => {
    if (!(await saved())) throw new Error('aborted')
    const d = await scanCodes({ id, fk_warehouse: Number(at) || 0, ...data })
    const cur = current()
    let last = 0
    let fresh = false
    const qty = new Map<number, number | null>()
    for (const r of d.results) {
      if (r.status !== 'ok') continue
      last = r.lineId
      if (cur?.lines.some((l) => l.id === r.lineId)) qty.set(r.lineId, r.qtyView)
      else fresh = true
    }
    if (qty.size) setKeep((k) => [...k, ...Array.from(qty.keys()).filter((x) => !k.includes(x))])
    if (fresh) show(await fetchCard(id), last)
    else if (cur && qty.size) {
      qc.setQueryData<InventoryCardData>(cardKey(id), { ...cur, lines: cur.lines.map((l) => (qty.has(l.id) ? { ...l, qtyView: qty.get(l.id) ?? null } : l)) })
      setFlash(last)
    }
    return d
  }
  /** Scans are counted in the order they come in, also when the scanner is faster than the server */
  const scan = (code: string) => {
    const q = parseQty(per)
    if (!(q !== null && q > 0)) {
      setSaid({ text: 'The quantity per scan must be above zero', tone: 'bad' })
      return
    }
    setSaid({ text: `Counting ${code}…`, tone: '' })
    queueRef.current = queueRef.current
      .then(() => sendCodes({ codes: [code], qty_per_scan: q }))
      .then((d) => {
        const r = d.results[0]
        if (!r) return
        setSaid({ text: (r.status === 'ok' ? '' : `${code}: `) + r.message, tone: r.status === 'ok' ? 'ok' : 'bad', newLot: r.status === 'not_found' && flags.productbatch ? code : undefined })
        if (r.status === 'choose_lot') setDialog({ kind: 'add', preset: { product: r.productId, warehouse: r.warehouseId, qty: per } })
      })
      .catch((e) => setSaid({ text: e instanceof Error && e.message === 'aborted' ? `${code} was not counted` : `${code}: ${errText(e)}`, tone: 'bad' }))
  }
  const countIn = (x: string) => {
    setAt(x)
    setOnly(x)
    setPage(0)
    document.getElementById('ivCode')?.focus()
  }
  const onScan = (e: FormEvent) => {
    e.preventDefault()
    const code = codeRef.current?.value.trim() ?? ''
    if (codeRef.current) {
      codeRef.current.value = ''
      codeRef.current.focus()
    }
    if (code) scan(code)
  }

  /* ---------- actions ---------- */
  /** Ask, do it, show the result */
  const change = async (title: string, message: string, label: string, danger: boolean, action: string, data?: Record<string, unknown>, done?: (d: any) => void) => {
    if (!(await confirm({ title, message, confirmLabel: label, variant: danger ? 'danger' : 'default' }))) return
    try {
      const d = await postCard(action, id, data)
      if (done) done(d)
      else show(mapCard(d))
    } catch (e) {
      toast(errText(e), 'bad')
    }
  }
  const fill = () => {
    const rest = card.lines.filter((l) => countedOf(l, edits) === null)
    if (!rest.length) {
      toast('Every line is counted already')
      return
    }
    const next = { ...editsRef.current }
    for (const l of rest) next[l.id] = { ...next[l.id], qty: String(Math.max(0, l.expected)) }
    putEdits(next)
    void saveRef.current().then((ok) => ok && toast(`${num(rest.length, 0)} lines filled with the expected stock`))
  }
  const clear = async () => {
    if (!(await confirm({ title: 'Clear counts', message: 'Remove the counted quantity of all lines?', confirmLabel: 'Clear', variant: 'danger' }))) return
    const next = { ...editsRef.current }
    for (const l of card.lines) if (countedOf(l, next) !== null || next[l.id]) next[l.id] = { ...next[l.id], qty: '' }
    putEdits(next)
    void saveRef.current()
  }
  const removeLine = (l: CardLine) =>
    void change('Remove line', `Remove ${lineName(l)} from this count? Its stock stays as it is.`, 'Remove', true, 'deleteline', { lineid: l.id }, (d) => {
      const next = { ...editsRef.current }
      delete next[l.id]
      putEdits(next)
      show(mapCard(d))
    })

  /* ---------- header ---------- */
  const go = (to: number, label: string, icon: ReactNode) =>
    to ? (
      <Link to={cardPath(to, tab)} aria-label={label} className={BTN}>
        {icon}
      </Link>
    ) : null
  const scope = v.product ? (
    <Link to={productPath(v.product.id)} className="text-brand hover:underline">
      {v.product.ref}
      {v.product.label ? ` - ${v.product.label}` : ''}
    </Link>
  ) : v.categories.length ? (
    <span className="inline-flex flex-wrap gap-1">
      {v.categories.map((c) => (
        <span key={c.id} className="rounded-full bg-neutral-bg px-2 py-0.5 text-xs text-neutral-fg">
          {c.label}
        </span>
      ))}
    </span>
  ) : (
    <span className="text-text-muted">All products</span>
  )
  const whLink = v.warehouse?.id ? (
    <Link to={warehousePath(v.warehouse.id)} className="text-brand hover:underline">
      {v.warehouse.ref}
      {v.warehouse.label ? ` · ${v.warehouse.label}` : ''}
    </Link>
  ) : (
    'All warehouses'
  )
  const [statusLabel, statusTone] = STATUS[v.status] ?? [String(v.status), STATUS[0][1]]

  const tile = (k: FilterKey, label: string, value: string, note: string, tone = '') => (
    <button
      type="button"
      aria-pressed={filter === k && tab === 'inventory'}
      onClick={() => pickFilter(k)}
      className={`rounded-lg border bg-surface p-3 text-left hover:bg-surface-hover ${filter === k && tab === 'inventory' ? 'border-brand ring-2 ring-brand' : 'border-border'}`}
    >
      <span className="block text-xs font-medium uppercase tracking-wide text-text-muted">{label}</span>
      <span className={`block text-xl font-semibold ${tone || 'text-text'}`}>{value}</span>
      <span className="block text-xs text-text-muted">{note}&nbsp;</span>
    </button>
  )
  const part = t.lines ? Math.floor((t.done / t.lines) * 100) : 0
  const segCount = (k: FilterKey) => card.lines.filter(FILTERS[k]).length
  const segKeys = (Object.keys(FILTER_LABEL) as FilterKey[]).filter((k) => k !== 'nolot' || card.lines.some(noLot))

  /* ---------- lines ---------- */
  const lotCell = (l: CardLine) => {
    if (l.batch) {
      const now = today()
      const eat = l.lot?.eatby
      const sell = l.lot?.sellby
      const text = (
        <>
          <Tag size={12} className="inline" aria-hidden="true" /> {l.batch}
        </>
      )
      return (
        <>
          <span>
            {l.lot ? (
              <Link to={ROUTES.productLotSerialDetail.replace(':id', String(l.lot.id))} className="text-brand hover:underline">
                {text}
              </Link>
            ) : (
              text
            )}
          </span>
          {eat && <div className={`text-xs ${eat < now ? 'text-danger-fg' : 'text-text-muted'}`}>{`${eat < now ? 'Expired ' : 'Eat by '}${shortDay(eat)}`}</div>}
          {sell && <div className={`text-xs ${sell < now ? 'text-warning-fg' : 'text-text-muted'}`}>{`Sell by ${shortDay(sell)}`}</div>}
          {!l.lot && <div className="text-xs text-text-muted">New lot</div>}
        </>
      )
    }
    if (!l.usesLots) return <span className="text-xs text-text-muted">Not tracked by lot</span>
    const missing = lotMissing(l, edits)
    return (
      <span className="inline-flex flex-wrap items-center gap-1">
        <span className={`rounded-full px-2 py-0.5 text-xs ${missing ? 'bg-warning-bg text-warning-fg' : 'bg-neutral-bg text-neutral-fg'}`}>No lot</span>
        {counting && missing && (
          <button type="button" aria-label={`Give lots to ${l.product.ref}`} onClick={() => setDialog({ kind: 'lots', line: l })} className={BTN}>
            Give lots
          </button>
        )}
      </span>
    )
  }
  const diffCell = (l: CardLine) => {
    const x = diffOf(l, edits)
    if (x === null) return <span className="text-xs text-text-muted">Not counted</span>
    return <span className={x > 0 ? 'font-medium text-success-fg' : x < 0 ? 'font-medium text-danger-fg' : ''}>{signed(x, num(x))}</span>
  }
  const qtyKeys = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!['Enter', 'ArrowDown', 'ArrowUp'].includes(e.key)) return
    e.preventDefault()
    const all = Array.from(rowsRef.current?.querySelectorAll<HTMLInputElement>('[data-qty]') ?? [])
    const next = all[all.indexOf(e.currentTarget) + (e.key === 'ArrowUp' ? -1 : 1)]
    if (next) {
      next.focus()
      next.select()
    }
  }

  const needle = find.trim().toLowerCase()
  const list = card.lines.filter((l) => {
    if (only && String(l.fkWarehouse) !== only) return false
    if (!keep.includes(l.id) && !FILTERS[filter](l)) return false
    return !needle || [l.product.ref, l.product.label, l.product.barcode, l.batch].join('\n').toLowerCase().includes(needle)
  })
  const pages = Math.max(1, Math.ceil(list.length / PAGE))
  const flashAt = flash ? list.findIndex((l) => l.id === flash) : -1
  const pageNow = flashAt > -1 ? Math.floor(flashAt / PAGE) : Math.min(page, pages - 1)
  const pmp = flags.manageRealPmp

  const rowsView = !list.length ? (
    <Empty icon={<Filter size={22} />} text={card.lines.length ? 'No line fits what you chose.' : 'No lines yet. Scan a code or add a line.'}>
      {card.lines.length > 0 && (
        <button
          type="button"
          onClick={() => {
            setFind('')
            setOnly('')
            pickFilter('all')
          }}
          className={BTN}
        >
          <List size={14} /> Show all lines
        </button>
      )}
    </Empty>
  ) : (
    <>
      <div className="overflow-x-auto">
        <table aria-label="Lines to count" data-no-autopage data-no-sort className="w-full text-sm">
          <thead className="bg-surface-alt text-left text-xs uppercase tracking-wide text-text-muted">
            <tr>
              <th scope="col" className="px-3 py-2">Product</th>
              {many && <th scope="col" className="px-3 py-2">Warehouse</th>}
              {lotsOn && <th scope="col" className="px-3 py-2">Lot</th>}
              <th scope="col" className="px-3 py-2 text-right">{v.status === 2 ? 'Was in stock' : 'Expected'}</th>
              <th scope="col" className="px-3 py-2 text-right">Counted</th>
              <th scope="col" className="px-3 py-2 text-right">Difference</th>
              {pmp && (
                <>
                  <th scope="col" className="px-3 py-2 text-right">Expected value</th>
                  <th scope="col" className="px-3 py-2 text-right">Cost</th>
                  <th scope="col" className="px-3 py-2 text-right">Counted value</th>
                </>
              )}
              <th scope="col" className="px-3 py-2">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {list.slice(pageNow * PAGE, (pageNow + 1) * PAGE).map((l) => {
              const e = edits[l.id] ?? {}
              const q = e.qty !== undefined ? e.qty : l.qtyView === null ? '' : String(l.qtyView)
              const who = lineName(l) + (many ? ` in ${l.warehouse.ref}` : '')
              const c = countedOf(l, edits)
              return (
                <tr key={l.id} data-line={l.id} className={`border-t border-border ${flash === l.id ? 'bg-brand/10' : ''}`}>
                  <td className="px-3 py-2">
                    <Link to={productPath(l.product.id)} className="font-medium text-brand hover:underline">
                      {l.product.ref}
                    </Link>
                    <div className="text-xs text-text-muted">
                      {l.product.label}
                      {l.product.barcode ? ` · ${l.product.barcode}` : ''}
                    </div>
                  </td>
                  {many && (
                    <td className="px-3 py-2">
                      <Link to={warehousePath(l.warehouse.id)} className="text-brand hover:underline">
                        {l.warehouse.ref}
                      </Link>
                    </td>
                  )}
                  {lotsOn && <td className="px-3 py-2">{lotCell(l)}</td>}
                  <td className="px-3 py-2 text-right">{num(l.expected || 0)}</td>
                  <td className="px-3 py-2 text-right">
                    {counting ? (
                      <span className="inline-flex items-center gap-1">
                        <button type="button" aria-label={`One less of ${who}`} onClick={() => edit(l.id, 'qty', String(Math.max(0, round6((c || 0) - 1))))} className="h-8 w-8 rounded-md border border-border hover:bg-surface-hover">
                          −
                        </button>
                        <input
                          data-qty
                          inputMode="decimal"
                          autoComplete="off"
                          value={q}
                          aria-label={`Counted ${who}`}
                          aria-invalid={!validQty(q)}
                          onChange={(ev) => edit(l.id, 'qty', ev.target.value.trim())}
                          onKeyDown={qtyKeys}
                          className={`${INPUT} w-24 text-right ${validQty(q) ? '' : 'border-danger ring-2 ring-danger/30'}`}
                        />
                        <button type="button" aria-label={`One more of ${who}`} onClick={() => edit(l.id, 'qty', String(Math.max(0, round6((c || 0) + 1))))} className="h-8 w-8 rounded-md border border-border hover:bg-surface-hover">
                          +
                        </button>
                      </span>
                    ) : l.qtyView === null ? (
                      ''
                    ) : (
                      num(l.qtyView)
                    )}
                  </td>
                  <td className="px-3 py-2 text-right">{diffCell(l)}</td>
                  {pmp && (
                    <>
                      <td className="px-3 py-2 text-right">{money(l.expectedValuation)}</td>
                      <td className="px-3 py-2 text-right">
                        {counting ? (
                          <input
                            inputMode="decimal"
                            value={e.pmp !== undefined ? e.pmp : l.pmpRealEffective === null ? '' : String(l.pmpRealEffective)}
                            aria-label={`Cost of ${who}`}
                            onChange={(ev) => edit(l.id, 'pmp', ev.target.value.trim())}
                            className={`${INPUT} w-[100px] text-right`}
                          />
                        ) : (
                          money(l.pmpRealEffective ?? 0)
                        )}
                      </td>
                      <td className="px-3 py-2 text-right">{c === null ? '' : money(c * costOf(l, edits))}</td>
                    </>
                  )}
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    {l.movementId > 0 && (
                      <Link to={`${ROUTES.stockMovementsList}?product=${l.product.id}&warehouse=${l.fkWarehouse}`} aria-label={`Stock movement of ${who}`} className={`${BTN} mr-1`}>
                        <ArrowLeftRight size={14} />
                      </Link>
                    )}
                    {counting && (
                      <button type="button" aria-label={`Remove ${who}`} onClick={() => removeLine(l)} className={GHOST}>
                        <Trash2 size={14} />
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <span className="text-xs text-text-muted">{`Page ${pageNow + 1} of ${pages} · ${num(list.length, 0)} lines`}</span>
          <div className="flex gap-2">
            <button type="button" disabled={!pageNow} onClick={() => (setFlash(null), setPage(pageNow - 1))} className={BTN}>
              Previous
            </button>
            <button type="button" disabled={pageNow >= pages - 1} onClick={() => (setFlash(null), setPage(pageNow + 1))} className={BTN}>
              Next
            </button>
          </div>
        </div>
      )}
    </>
  )

  const wrong = Object.values(edits).some((e) => !validQty(e.qty ?? '') || !validQty(e.pmp ?? ''))
  const state = failed ? (
    <span role="status" className="text-sm text-danger-fg">
      Not saved: {failed}{' '}
      <button type="button" onClick={() => void saveRef.current()} className={BTN}>
        Try again
      </button>
    </span>
  ) : (
    <span role="status" className={`text-sm ${wrong ? 'text-danger-fg' : 'text-text-muted'}`}>
      {wrong ? 'Correct the quantity marked in red' : saving || Object.keys(edits).length ? 'Saving…' : 'All counts saved'}
    </span>
  )
  const whPick = (elId: string, label: string, value: string, onChange: (x: string) => void, first: string) => (
    <select id={elId} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={INPUT}>
      <option value="">{first}</option>
      {whs.map((w) => (
        <option key={w.id} value={w.id}>
          {w.ref}
        </option>
      ))}
    </select>
  )

  let countPanel: ReactNode
  if (!card.lines.length && !counting) {
    countPanel = (
      <Card title="Count">
        <Empty icon={<ClipboardList size={22} />} text={v.status === 0 ? `Nothing to count yet. Starting makes a line for every product in stock${flags.productbatch ? ', and one for every lot.' : '.'}` : 'This count has no lines.'}>
          {a('validate') && (
            <button type="button" onClick={() => setDialog({ kind: 'start' })} className={PRIMARY}>
              <Play size={14} /> Start counting
            </button>
          )}
        </Empty>
      </Card>
    )
  } else {
    let note: ReactNode = null
    if (flags.productbatch && card.lines.length && !card.lines.some((l) => l.usesLots || l.batch))
      note = 'None of these products is tracked by lot, so there are no lots to show. Turn on lots in the settings of a product to count it per lot.'
    if (v.status === 0) note = 'This is a draft. Starting the count replaces these lines with the stock of that moment.'
    countPanel = (
      <>
        {counting && flags.barcode && (
          <Card
            title="Scan"
            actions={
              <button type="button" onClick={() => setDialog({ kind: 'codes' })} className={BTN}>
                <ListOrdered size={14} /> Enter many codes
              </button>
            }
          >
            <form autoComplete="off" onSubmit={onScan} className="flex flex-wrap items-end gap-3 p-4">
              <div className="min-w-[240px] flex-1">
                <label htmlFor="ivCode" className="mb-1 block text-sm font-medium text-text">
                  {`Barcode${flags.productbatch ? ', lot number' : ''} or product reference`}
                </label>
                <input ref={codeRef} id="ivCode" enterKeyHint="done" autoCapitalize="off" spellCheck={false} placeholder="Scan or type, then Enter" className={`${INPUT} w-full`} />
              </div>
              {whs.length > 1 && !v.fkWarehouse && (
                <div>
                  <label htmlFor="ivWh" className="mb-1 block text-sm font-medium text-text">
                    You are counting in
                  </label>
                  {whPick('ivWh', 'You are counting in', at, countIn, 'Choose a warehouse')}
                </div>
              )}
              <div>
                <label htmlFor="ivPer" className="mb-1 block text-sm font-medium text-text">
                  Quantity per scan
                </label>
                <input id="ivPer" inputMode="decimal" value={per} onChange={(e) => setPer(e.target.value)} className={`${INPUT} max-w-[120px]`} />
              </div>
              <button type="submit" className={PRIMARY}>
                Count it
              </button>
              <div role="status" className={`basis-full text-sm ${said.tone === 'bad' ? 'text-danger-fg' : said.tone === 'ok' ? 'text-success-fg' : 'text-text-muted'}`}>
                {said.text}
                {said.newLot && (
                  <button type="button" onClick={() => setDialog({ kind: 'add', preset: { batch: said.newLot, qty: per } })} className={`${BTN} ml-2`}>
                    Add it as a new lot
                  </button>
                )}
              </div>
            </form>
          </Card>
        )}
        <Card
          title="Lines"
          actions={
            counting ? (
              <>
                {a('addline') && (
                  <button type="button" onClick={() => setDialog({ kind: 'add', preset: {} })} className={BTN}>
                    <Plus size={14} /> Add a line
                  </button>
                )}
                <button type="button" onClick={fill} className={BTN}>
                  <PaintBucket size={14} /> Fill the rest as expected
                </button>
                <button type="button" onClick={() => void clear()} className={BTN}>
                  <Eraser size={14} /> Clear counts
                </button>
              </>
            ) : undefined
          }
        >
          {note && (
            <div className="mx-4 mt-3 flex items-start gap-2 rounded-md bg-info-bg px-3 py-2 text-sm text-info-fg">
              <Info size={14} className="mt-0.5 shrink-0" aria-hidden="true" /> {note}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2 px-4 py-3">
            <div role="group" aria-label="Show lines" className="inline-flex flex-wrap overflow-hidden rounded-md border border-border">
              {segKeys.map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={filter === k}
                  onClick={() => pickFilter(k)}
                  className={`px-3 py-1.5 text-sm ${filter === k ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`}
                >
                  {`${FILTER_LABEL[k]} (${num(segCount(k), 0)})`}
                </button>
              ))}
            </div>
            <input
              type="search"
              aria-label="Find a line"
              placeholder={`Product${lotsOn ? ', lot' : ''} or barcode`}
              value={find}
              onChange={(e) => {
                setFind(e.target.value)
                setPage(0)
                setFlash(null)
              }}
              className={`${INPUT} min-w-[200px] flex-1`}
            />
            {whs.length > 1 &&
              whPick('ivOnly', 'Warehouse', only, (x) => {
                setOnly(x)
                setPage(0)
                setFlash(null)
              }, 'All warehouses')}
            {counting && <span className="ml-auto">{state}</span>}
          </div>
          <div ref={rowsRef}>{rowsView}</div>
        </Card>
      </>
    )
  }

  const by = (day: string, who: CardUser | null) => (day ? `${shortDay(day.slice(0, 10))}${who ? ` by ${who.name}` : ''}` : '')
  const facts: [string, ReactNode][] = [
    ['Label', v.title],
    ['Warehouse', whLink],
    ['Products', scope],
    ['Value date', shortDay(v.dateInventory)],
    ['Created', by(v.dateCreation, v.author)],
    ['Started', by(v.dateValidation, v.validator)],
    ['Last changed', by(v.dateModification, v.modifiedBy)],
  ]
  const details = (
    <>
      <Card title="Details">
        <dl className="grid grid-cols-[minmax(120px,1fr)_3fr] gap-x-4 gap-y-2 p-4 text-sm">
          {facts.map(([k, val]) => (
            <div key={k} className="contents">
              <dt className="text-text-muted">{k}</dt>
              <dd className="text-text">{val || '—'}</dd>
            </div>
          ))}
        </dl>
      </Card>
      {card.linked.length > 0 && (
        <Card title="Linked objects">
          <ul className="p-4 text-sm">
            {card.linked.map((o, i) => (
              <li key={i}>{`${o.type} #${o.id}`}</li>
            ))}
          </ul>
        </Card>
      )}
    </>
  )

  return (
    <div className="flex flex-col gap-3">
      <section className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border bg-surface p-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-text!">{v.ref}</h2>
            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusTone}`}>{statusLabel}</span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-text-muted">
            {v.title && <b className="text-text">{v.title}</b>}
            <span>{whLink}</span>
            <span>{scope}</span>
            <span>{shortDay(v.dateInventory)}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {v.status === 0 && a('validate') && (
            <button type="button" onClick={() => setDialog({ kind: 'start' })} className={PRIMARY}>
              <Play size={14} /> Start counting
            </button>
          )}
          {v.status === 1 && a('record') && (
            <button type="button" onClick={() => void saved().then((ok) => ok && setDialog({ kind: 'finish' }))} className={PRIMARY}>
              <Flag size={14} /> Finish count
            </button>
          )}
          {card.lineCount > 0 && (
            <button type="button" onClick={() => setDialog({ kind: 'print' })} className={BTN}>
              <Printer size={14} /> Count sheet
            </button>
          )}
          {a('edit') && (
            <button type="button" onClick={() => setDialog({ kind: 'edit' })} className={BTN}>
              <Pencil size={14} /> Modify
            </button>
          )}
          {a('reopen') && (
            <button type="button" onClick={() => void change('Reopen inventory', 'You can count again and record new corrections. The corrections already made stay.', 'Reopen', false, 'validate')} className={BTN}>
              <Redo2 size={14} /> Reopen
            </button>
          )}
          {a('clone') && (
            <button
              type="button"
              onClick={() =>
                void change('Clone inventory', 'Make a new draft with the same warehouse and products?', 'Clone', false, 'clone', undefined, (d) => {
                  toast(`Created ${d?.inventory?.ref ?? ''}`)
                  navigate(cardPath(Number(d?.inventory?.id), 'card'))
                })
              }
              className={BTN}
            >
              <Copy size={14} /> Clone
            </button>
          )}
          {a('setdraft') && (
            <button type="button" onClick={() => void change('Back to draft', 'All lines and everything counted so far are removed.', 'Back to draft', true, 'setdraft')} className={BTN}>
              <Undo2 size={14} /> Back to draft
            </button>
          )}
          {a('cancel') && (
            <button type="button" onClick={() => void change('Cancel count', 'The count is closed without correcting stock. Its lines stay readable.', 'Cancel count', true, 'cancel')} className={DANGER}>
              <Ban size={14} /> Cancel count
            </button>
          )}
          {a('delete') && (
            <button
              type="button"
              onClick={() =>
                void change('Delete inventory', `Delete ${v.ref} and its lines?`, 'Delete', true, 'delete', undefined, () => {
                  void qc.invalidateQueries({ queryKey: ['warehouses', 'inventoryList'] })
                  navigate(ROUTES.inventoryList)
                })
              }
              className={DANGER}
            >
              <Trash2 size={14} /> Delete
            </button>
          )}
          {go(card.prevId, 'Previous inventory', <ChevronLeft size={14} />)}
          {go(card.nextId, 'Next inventory', <ChevronRight size={14} />)}
          <Link to={ROUTES.inventoryList} className={GHOST}>
            <List size={14} /> All inventories
          </Link>
        </div>
      </section>

      {notice && (
        <div role="status" className={`rounded-md px-3 py-2 text-sm ${notice.tone === 'bad' ? 'bg-danger-bg text-danger-fg' : 'bg-success-bg text-success-fg'}`}>
          {notice.text}
        </div>
      )}

      {t.lines > 0 && (
        <div role="group" aria-label="Figures of this count" className={`grid grid-cols-2 gap-3 ${lotsOn ? 'lg:grid-cols-5' : 'lg:grid-cols-4'}`}>
          {tile('done', 'Counted', `${num(t.done, 0)} / ${num(t.lines, 0)}`, `${part}% of the lines`, t.done === t.lines ? 'text-success-fg' : '')}
          {tile('todo', 'Not counted', num(t.lines - t.done, 0), 'their stock stays as it is')}
          {tile(
            'diff',
            'Differences',
            num(t.diff, 0),
            t.diff ? `${t.up ? '+' + num(t.up) : ''}${t.up && t.down ? ' / ' : ''}${t.down ? num(t.down) : ''} units` : 'counted as expected',
            t.diff ? 'text-warning-fg' : '',
          )}
          {tile('diff', 'Difference in value', `${signed(t.value, money(t.value))} ${card.currency}`, 'at the average cost', t.value < 0 ? 'text-danger-fg' : '')}
          {lotsOn &&
            tile(t.nolot ? 'nolot' : 'all', 'Lots', num(t.lots, 0), t.nolot ? `${num(t.nolot, 0)} with stock in no lot` : 'every lot has its own line', t.nolot ? 'text-warning-fg' : '')}
        </div>
      )}

      <nav aria-label="Inventory" className="inline-flex w-fit overflow-hidden rounded-md border border-border">
        {(
          [
            ['inventory', 'Count'],
            ['card', 'Details'],
          ] as const
        ).map(([k, label]) => (
          <Link
            key={k}
            to={cardPath(id, k)}
            replace
            aria-current={tab === k ? 'page' : undefined}
            className={`px-4 py-1.5 text-sm ${tab === k ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`}
          >
            {label}
          </Link>
        ))}
      </nav>

      {tab === 'card' ? details : countPanel}

      {dialog?.kind === 'start' && (
        <StartDialog
          card={card}
          flags={flags}
          onClose={() => setDialog(null)}
          onDone={(d) => {
            goTab('inventory')
            show(d)
            toast(`${v.ref} started`)
          }}
        />
      )}
      {dialog?.kind === 'finish' && (
        <FinishDialog
          card={card}
          edits={edits}
          onClose={() => setDialog(null)}
          onDone={(d) => {
            show(d)
            toast(`${d.inventory.ref} is recorded`)
          }}
        />
      )}
      {dialog?.kind === 'edit' && (
        <ModifyDialog
          card={card}
          onClose={() => setDialog(null)}
          onDone={(d) => {
            show(d)
            toast('Saved')
          }}
        />
      )}
      {dialog?.kind === 'print' && <InventoryPrintDialog id={id} refText={v.ref} title={v.title} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'codes' && (
        <CodesDialog
          flags={flags}
          send={async (body) => {
            const d = await sendCodes(body)
            toast(`${d.changed} of ${d.scanned} counted`, d.changed ? 'ok' : 'bad')
            return d
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'add' && (
        <AddLineDialog
          card={card}
          flags={flags}
          preset={dialog.preset}
          at={at}
          saved={saved}
          onClose={() => setDialog(null)}
          onDone={(d, made) => {
            if (made) setKeep((k) => [...k, made])
            show(d, made)
            setSaid({ text: '', tone: '' })
            toast('Line added')
          }}
        />
      )}
      {dialog?.kind === 'lots' && line(dialog.line.id) && (
        <GiveLotsDialog
          card={card}
          line={dialog.line}
          edits={edits}
          flags={flags}
          saved={saved}
          onClose={() => setDialog(null)}
          onDone={(d) => {
            setFilter('all')
            setFind('')
            show(d, dialog.line.id)
            toast(`Lots given to ${dialog.line.product.ref}`)
          }}
        />
      )}
    </div>
  )
}
