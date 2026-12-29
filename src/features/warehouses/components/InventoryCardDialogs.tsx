import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Plus, X } from 'lucide-react'
import { InventoryProductPicker } from './InventoryProductPicker'
import { useInventoryCategories, useInventoryWarehouses, type InventoryProductOption } from '../inventoryList.data'
import {
  countSums,
  countedOf,
  diffOf,
  fetchKnownLots,
  fetchProductOption,
  lineName,
  noLot,
  parseQty,
  postCard,
  round6,
  validQty,
  mapCard,
  type CardLine,
  type InventoryCardData,
  type InventoryFlags,
  type KnownLot,
  type LineEdits,
  type PickedProduct,
  type ScanResult,
} from '../inventoryCard.data'

const BTN = 'inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 text-sm text-text hover:bg-surface-hover disabled:opacity-60'
const PRIMARY = 'inline-flex h-8 items-center gap-1.5 rounded-md bg-brand px-3 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60'
const INPUT = 'h-9 w-full rounded-md border border-input-border bg-input-bg px-3 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'
const LABEL = 'mb-1 block text-sm font-medium text-text'

const num = (n: number, digits?: number) => n.toLocaleString('en-US', digits === undefined ? undefined : { minimumFractionDigits: digits, maximumFractionDigits: digits })
const money = (n: number) => num(n, 2)
const signed = (n: number, text: string) => (n > 0 ? '+' : '') + text
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))

function ErrorBox({ text }: { text: string }) {
  if (!text) return null
  return (
    <div role="alert" className="mb-3 rounded-md border border-danger/40 bg-danger-bg px-3 py-2 text-sm text-danger-fg">
      {text}
    </div>
  )
}

/** The dialog frame of the live pages (X.dialog): a title, the body, Cancel / the main button. */
export function CardModal({
  title,
  children,
  onClose,
  cancelLabel = 'Cancel',
  runLabel,
  onRun,
  width = 'max-w-lg',
}: {
  title: string
  children: ReactNode
  onClose: () => void
  cancelLabel?: string
  runLabel?: string
  onRun?: () => Promise<boolean> | boolean
  width?: string
}) {
  const id = useId()
  const [busy, setBusy] = useState(false)
  const run = async () => {
    if (!onRun || busy) return
    setBusy(true)
    try {
      if (await onRun()) onClose()
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby={id} className={`flex max-h-[92vh] w-full ${width} flex-col rounded-lg border border-border bg-surface shadow-xl`} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-border p-4">
          <h2 id={id} className="text-base font-semibold text-text!">{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="text-text-faint hover:text-text">
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-4 text-sm text-text">{children}</div>
        <div className="flex justify-end gap-2 border-t border-border p-4">
          <button type="button" onClick={onClose} className={BTN}>{cancelLabel}</button>
          {runLabel && (
            <button type="button" disabled={busy} onClick={() => void run()} className={PRIMARY}>
              {runLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/* ---------- Start counting ---------- */
export function StartDialog({ card, flags, onClose, onDone }: { card: InventoryCardData; flags: InventoryFlags; onClose: () => void; onDone: (d: InventoryCardData) => void }) {
  const sub = card.actions.validate?.subWarehouseQuestion ?? false
  const [inside, setInside] = useState(true)
  const [err, setErr] = useState('')
  return (
    <CardModal
      title="Start counting"
      width="max-w-md"
      onClose={onClose}
      runLabel="Start"
      onRun={async () => {
        try {
          onDone(mapCard(await postCard('validate', card.inventory.id, { include_sub_warehouse: sub && inside })))
          return true
        } catch (e) {
          setErr(errText(e))
          return false
        }
      }}
    >
      <ErrorBox text={err} />
      <p>{card.lines.length ? 'The lines of this draft are replaced by the stock of this moment.' : `A line is made for every product in stock${flags.productbatch ? ', and one for every lot.' : '.'}`}</p>
      {sub && (
        <label className="mt-3 flex items-center gap-2">
          <input type="checkbox" checked={inside} onChange={(e) => setInside(e.target.checked)} /> Include the warehouses inside {card.inventory.warehouse?.ref}
        </label>
      )}
    </CardModal>
  )
}

/* ---------- Finish the count ---------- */
export function FinishDialog({ card, edits, onClose, onDone }: { card: InventoryCardData; edits: LineEdits; onClose: () => void; onDone: (d: InventoryCardData) => void }) {
  const t = countSums(card.lines, edits)
  const rest = t.lines - t.done
  const worth = (l: CardLine) => Math.abs((diffOf(l, edits) ?? 0) * (l.pmpExpectedEffective || 0))
  const list = card.lines.filter((l) => diffOf(l, edits)).sort((a, b) => worth(b) - worth(a))
  const loose = card.lines.filter((l) => noLot(l) && (countedOf(l, edits) ?? 0) > 0)
  const [zero, setZero] = useState(false)
  const [err, setErr] = useState('')
  return (
    <CardModal
      title="Finish the count"
      width="max-w-2xl"
      onClose={onClose}
      cancelLabel="Keep counting"
      runLabel="Correct stock and close"
      onRun={async () => {
        try {
          onDone(mapCard(await postCard('record', card.inventory.id, { uncounted_as_zero: rest > 0 && zero })))
          return true
        } catch (e) {
          setErr(errText(e))
          return false
        }
      }}
    >
      <ErrorBox text={err} />
      <p>
        {list.length ? (
          <>
            Stock is corrected on <strong>{num(list.length, 0)}</strong> of {num(t.done, 0)} counted lines ({signed(t.value, money(t.value))} {card.currency}).
          </>
        ) : t.done ? (
          'Everything you counted is as expected, so no stock changes.'
        ) : (
          'Nothing is counted yet.'
        )}
      </p>
      {list.length > 0 && (
        <>
          <table aria-label="Corrections" className="mt-3 w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-text-muted">
                <th scope="col" className="py-1">Line</th>
                <th scope="col" className="py-1 text-right">Expected</th>
                <th scope="col" className="py-1 text-right">Counted</th>
                <th scope="col" className="py-1 text-right">Correction</th>
              </tr>
            </thead>
            <tbody>
              {list.slice(0, 8).map((l) => {
                const x = diffOf(l, edits) ?? 0
                return (
                  <tr key={l.id} className="border-b border-border/60">
                    <td className="py-1">{lineName(l)}</td>
                    <td className="py-1 text-right">{num(l.expected)}</td>
                    <td className="py-1 text-right">{num(countedOf(l, edits) ?? 0)}</td>
                    <td className={`py-1 text-right ${x > 0 ? 'text-success-fg' : 'text-danger-fg'}`}>{signed(x, num(x))}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {list.length > 8 && <p className="mt-1 text-xs text-text-muted">and {num(list.length - 8, 0)} more</p>}
        </>
      )}
      {loose.length > 0 && (
        <div className="mt-3 rounded-md border border-warning-border bg-warning-bg px-3 py-2 text-warning-fg">
          {loose.map((l) => l.product.ref).slice(0, 5).join(', ')}: still has stock in no lot. You can finish, and that stock stays without a lot.
        </div>
      )}
      {rest > 0 && (
        <fieldset className="mt-3">
          <legend className="font-medium">{num(rest, 0)} lines are not counted</legend>
          <label className="mt-1 flex items-center gap-2">
            <input type="radio" name="fiRest" checked={!zero} onChange={() => setZero(false)} /> Leave their stock as it is
          </label>
          <label className="mt-1 flex items-center gap-2">
            <input type="radio" name="fiRest" checked={zero} onChange={() => setZero(true)} /> They are not there: set their stock to zero
          </label>
        </fieldset>
      )}
    </CardModal>
  )
}

/* ---------- Modify ---------- */
export function ModifyDialog({ card, onClose, onDone }: { card: InventoryCardData; onClose: () => void; onDone: (d: InventoryCardData) => void }) {
  const v = card.inventory
  const { data: warehouses = [] } = useInventoryWarehouses()
  const { data: cats = [] } = useInventoryCategories()
  const [title, setTitle] = useState(v.title)
  const [wh, setWh] = useState(String(v.fkWarehouse || 0))
  const [product, setProduct] = useState<InventoryProductOption | null>(v.product ? { ...v.product, barcode: '' } : null)
  const [mine, setMine] = useState<number[]>(v.categories.map((c) => c.id))
  const [date, setDate] = useState(v.dateInventory)
  const [err, setErr] = useState('')
  return (
    <CardModal
      title={`Modify ${v.ref}`}
      onClose={onClose}
      runLabel="Save"
      onRun={async () => {
        try {
          const data: Record<string, unknown> = { title: title.trim(), fk_warehouse: wh, fk_product: product?.id ?? 0, date_inventory: date }
          if (cats.length) data.categories = mine
          onDone(mapCard(await postCard('update', v.id, data)))
          return true
        } catch (e) {
          setErr(errText(e))
          return false
        }
      }}
    >
      <ErrorBox text={err} />
      <div className="space-y-3">
        <div>
          <label htmlFor="edTitle" className={LABEL}>Label</label>
          <input id="edTitle" maxLength={255} value={title} onChange={(e) => setTitle(e.target.value)} className={INPUT} />
        </div>
        <div>
          <label htmlFor="edWh" className={LABEL}>Warehouse</label>
          <select id="edWh" value={wh} onChange={(e) => setWh(e.target.value)} className={INPUT}>
            <option value="0">All warehouses</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>{w.ref}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="edProduct" className={LABEL}>Single product</label>
          <InventoryProductPicker id="edProduct" value={product} onChange={setProduct} placeholder="All products, or search for one" />
        </div>
        {cats.length > 0 && (
          <fieldset>
            <legend className={LABEL}>Product categories</legend>
            <div className="flex max-h-[140px] flex-wrap gap-x-4 gap-y-1 overflow-auto">
              {cats.map((c) => (
                <label key={c.id} className="flex items-center gap-1.5">
                  <input type="checkbox" checked={mine.includes(c.id)} onChange={(e) => setMine((m) => (e.target.checked ? [...m, c.id] : m.filter((x) => x !== c.id)))} /> {c.label}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <div>
          <label htmlFor="edDate" className={LABEL}>Value date</label>
          <input id="edDate" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={INPUT} />
        </div>
      </div>
    </CardModal>
  )
}

/* ---------- lot helpers ---------- */
const isKnown = (lots: KnownLot[], batch: string) => lots.some((b) => b.batch.toLowerCase() === batch.trim().toLowerCase())
function LotList({ id, lots }: { id: string; lots: KnownLot[] }) {
  return (
    <datalist id={id}>
      {lots.map((b) => (
        <option key={b.batch} value={b.batch}>{`${num(b.qty)} in stock${b.eatby ? `, eat by ${b.eatby}` : ''}`}</option>
      ))}
    </datalist>
  )
}
function LotDates({ flags, prefix, sell, eat, onSell, onEat }: { flags: InventoryFlags; prefix: string; sell: string; eat: string; onSell: (v: string) => void; onEat: (v: string) => void }) {
  return (
    <>
      {flags.sellby && (
        <div>
          <label htmlFor={`${prefix}Sell`} className={LABEL}>Sell by</label>
          <input id={`${prefix}Sell`} type="date" value={sell} onChange={(e) => onSell(e.target.value)} className={INPUT} />
        </div>
      )}
      {flags.eatby && (
        <div>
          <label htmlFor={`${prefix}Eat`} className={LABEL}>Eat by</label>
          <input id={`${prefix}Eat`} type="date" value={eat} onChange={(e) => onEat(e.target.value)} className={INPUT} />
        </div>
      )}
    </>
  )
}

/* ---------- Add a line ---------- */
export interface AddPreset {
  product?: number
  warehouse?: number
  batch?: string
  qty?: string
}
export function AddLineDialog({
  card,
  flags,
  preset,
  at,
  saved,
  onClose,
  onDone,
}: {
  card: InventoryCardData
  flags: InventoryFlags
  preset: AddPreset
  at: string
  saved: () => Promise<boolean>
  onClose: () => void
  onDone: (d: InventoryCardData, newLine: number) => void
}) {
  const v = card.inventory
  const { data: warehouses } = useInventoryWarehouses()
  const [product, setProduct] = useState<PickedProduct | null>(null)
  const [wh, setWh] = useState('')
  const [lot, setLot] = useState(preset.batch ?? '')
  const [qty, setQty] = useState(preset.qty ?? '')
  const [sell, setSell] = useState('')
  const [eat, setEat] = useState('')
  const [lots, setLots] = useState<KnownLot[]>([])
  const [err, setErr] = useState('')
  const started = useRef(false)
  // The product of the preset (a scan that needs a lot) or of the count, and the warehouse to start with
  useEffect(() => {
    if (started.current || !warehouses) return
    started.current = true
    const w = preset.warehouse || v.fkWarehouse || Number(at) || (warehouses.length === 1 ? warehouses[0].id : 0)
    setWh(w ? String(w) : '')
    const pid = preset.product || v.product?.id || 0
    if (pid) void fetchProductOption(pid).then((p) => setProduct(p)).catch(() => undefined)
  }, [warehouses, preset.warehouse, preset.product, v.fkWarehouse, v.product, at])
  useEffect(() => {
    if (!product?.usesLots) return
    let live = true
    void fetchKnownLots(product.id, wh).then((b) => {
      if (live) setLots(b)
    })
    return () => {
      live = false
    }
  }, [product, wh])
  const shownLots = product?.usesLots ? lots : []
  const fresh = !!product?.usesLots && !!lot.trim() && !isKnown(shownLots, lot)
  return (
    <CardModal
      title="Add a line"
      onClose={onClose}
      runLabel="Add"
      onRun={async () => {
        const batch = product?.usesLots ? lot.trim() : ''
        if (!product) return (setErr('Choose a product from the list.'), false)
        if (!wh) return (setErr('Choose the warehouse.'), false)
        if (product.usesLots && !batch) return (setErr(`${product.ref} is tracked by lot: fill in the lot number.`), false)
        if (!validQty(qty)) return (setErr('The quantity must be a number, not below zero.'), false)
        const there = card.lines.map((l) => l.id)
        try {
          if (!(await saved())) return false
          const d = mapCard(await postCard('addline', v.id, { fk_product: product.id, fk_warehouse: wh, batch, qty: parseQty(qty), eatby: fresh ? eat : '', sellby: fresh ? sell : '' }))
          const made = d.lines.find((l) => !there.includes(l.id))
          onDone(d, made?.id ?? 0)
          return true
        } catch (e) {
          setErr(errText(e))
          return false
        }
      }}
    >
      <ErrorBox text={err} />
      <div className="space-y-3">
        <div>
          <label htmlFor="alProduct" className={LABEL}>Product</label>
          <InventoryProductPicker
            id="alProduct"
            value={product}
            onChange={(p) => {
              setLots([])
              setProduct(p ? { id: p.id, ref: p.ref, label: p.label, barcode: p.barcode, usesLots: !!p.usesLots } : null)
            }}
            placeholder="Search product…"
          />
        </div>
        <div>
          <label htmlFor="alWh" className={LABEL}>Warehouse</label>
          <select id="alWh" value={wh} onChange={(e) => setWh(e.target.value)} className={INPUT}>
            <option value="">Choose…</option>
            {(warehouses ?? []).map((w) => (
              <option key={w.id} value={w.id}>{w.ref}</option>
            ))}
          </select>
        </div>
        {product?.usesLots && (
          <div>
            <label htmlFor="alLot" className={LABEL}>Lot number</label>
            <input id="alLot" list="alLots" maxLength={128} autoComplete="off" value={lot} onChange={(e) => setLot(e.target.value)} className={INPUT} />
            <LotList id="alLots" lots={shownLots} />
          </div>
        )}
        {fresh && (flags.eatby || flags.sellby) && (
          <div>
            <div className="mb-2 text-xs text-text-muted">This lot is new. Its dates are optional.</div>
            <div className="grid grid-cols-2 gap-3">
              <LotDates flags={flags} prefix="al" sell={sell} eat={eat} onSell={setSell} onEat={setEat} />
            </div>
          </div>
        )}
        <div>
          <label htmlFor="alQty" className={LABEL}>Counted quantity</label>
          <input id="alQty" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Empty = count it later" className={INPUT} />
        </div>
      </div>
    </CardModal>
  )
}

/* ---------- Give lots ---------- */
interface LotRow {
  key: number
  batch: string
  qty: string
  sell: string
  eat: string
}
export function GiveLotsDialog({
  card,
  line,
  edits,
  flags,
  saved,
  onClose,
  onDone,
}: {
  card: InventoryCardData
  line: CardLine
  edits: LineEdits
  flags: InventoryFlags
  saved: () => Promise<boolean>
  onClose: () => void
  onDone: (d: InventoryCardData) => void
}) {
  const have = countedOf(line, edits) ?? line.expected
  const [known, setKnown] = useState<KnownLot[]>([])
  const [rows, setRows] = useState<LotRow[]>([{ key: 1, batch: '', qty: have ? String(have) : '', sell: '', eat: '' }])
  const [err, setErr] = useState('')
  useEffect(() => {
    void fetchKnownLots(line.fkProduct, line.fkWarehouse).then(setKnown)
  }, [line.fkProduct, line.fkWarehouse])
  const left = round6(rows.reduce((sum, r) => sum - (validQty(r.qty) ? parseQty(r.qty) || 0 : 0), have))
  const put = (key: number, patch: Partial<LotRow>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  const add = () => setRows((rs) => [...rs, { key: Math.max(...rs.map((r) => r.key)) + 1, batch: '', qty: left > 0 ? String(left) : '', sell: '', eat: '' }])
  return (
    <CardModal
      title={`Give lots to ${line.product.ref}`}
      width="max-w-3xl"
      onClose={onClose}
      runLabel="Give lots"
      onRun={async () => {
        const lots = rows.map((r) => ({ batch: r.batch.trim(), qty: parseQty(r.qty), eatby: r.eat, sellby: r.sell }))
        if (lots.some((x) => !x.batch || !((x.qty ?? 0) > 0))) return (setErr('Every lot needs a number and a quantity above zero.'), false)
        for (const x of lots) if (isKnown(known, x.batch)) x.eatby = x.sellby = ''
        try {
          if (!(await saved())) return false
          onDone(mapCard(await postCard('assignlots', card.inventory.id, { lineid: line.id, lots })))
          return true
        } catch (e) {
          setErr(errText(e))
          return false
        }
      }}
    >
      <p>
        {num(have)} in {line.warehouse.ref} are in no lot. Say how many belong to which lot. Nothing changes in stock until you finish the count.
      </p>
      <div className="mt-3">
        <ErrorBox text={err} />
      </div>
      <LotList id="glKnown" lots={known} />
      <div className="space-y-2">
        {rows.map((r, i) => (
          <div key={r.key} role="group" aria-label={`Lot ${i + 1}`} className="flex flex-wrap items-end gap-2">
            <div className="min-w-[160px] flex-1">
              <label htmlFor={`gl${r.key}Lot`} className={LABEL}>Lot number</label>
              <input id={`gl${r.key}Lot`} list="glKnown" maxLength={128} autoComplete="off" value={r.batch} onChange={(e) => put(r.key, { batch: e.target.value })} className={INPUT} />
            </div>
            <div className="w-28">
              <label htmlFor={`gl${r.key}Qty`} className={LABEL}>Quantity</label>
              <input id={`gl${r.key}Qty`} inputMode="decimal" value={r.qty} onChange={(e) => put(r.key, { qty: e.target.value })} className={INPUT} />
            </div>
            <LotDates flags={flags} prefix={`gl${r.key}`} sell={r.sell} eat={r.eat} onSell={(x) => put(r.key, { sell: x })} onEat={(x) => put(r.key, { eat: x })} />
            <button
              type="button"
              aria-label={`Remove lot ${i + 1}`}
              onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((x) => x.key !== r.key) : [{ key: r.key + 1, batch: '', qty: '', sell: '', eat: '' }]))}
              className="h-9 rounded-md px-2 text-text-muted hover:bg-surface-hover"
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2">
        <button type="button" onClick={add} className={BTN}>
          <Plus size={14} /> Another lot
        </button>
        <strong role="status" className="ml-auto">
          {left < 0 ? `${num(-left)} more than expected` : `${num(left)} left without a lot`}
        </strong>
      </div>
    </CardModal>
  )
}

/* ---------- Enter many codes ---------- */
export function CodesDialog({
  flags,
  send,
  onClose,
}: {
  flags: InventoryFlags
  send: (body: Record<string, unknown>) => Promise<{ changed: number; scanned: number; results: ScanResult[] }>
  onClose: () => void
}) {
  const [codes, setCodes] = useState('')
  const [as, setAs] = useState('auto')
  const [mode, setMode] = useState('add')
  const [qty, setQty] = useState('1')
  const [err, setErr] = useState('')
  const [bad, setBad] = useState<ScanResult[]>([])
  const [said, setSaid] = useState('')
  return (
    <CardModal
      title="Enter many codes"
      width="max-w-2xl"
      onClose={onClose}
      cancelLabel="Close"
      runLabel="Count them"
      onRun={async () => {
        const list = codes.split(/[\n\t,;]+/).map((c) => c.trim()).filter(Boolean)
        setErr('')
        if (!list.length) return (setErr('Enter at least one code.'), false)
        try {
          const d = await send({ codes: list, mode, qty_per_scan: qty, barcodemode: as })
          setSaid(`${d.changed} of ${d.scanned} counted`)
          const wrong = d.results.filter((r) => r.status !== 'ok')
          setBad(wrong)
          if (!wrong.length) return true
          setCodes(wrong.map((r) => r.code).join('\n')) // what is left to solve
          return false
        } catch (e) {
          if (!(e instanceof Error && e.message === 'aborted')) setErr(errText(e))
          return false
        }
      }}
    >
      <ErrorBox text={err} />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="md:col-span-3">
          <label htmlFor="scCodes" className={LABEL}>Codes, one per line</label>
          <textarea id="scCodes" rows={7} value={codes} onChange={(e) => setCodes(e.target.value)} className="w-full rounded-md border border-input-border bg-input-bg p-2 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30" />
        </div>
        <div>
          <label htmlFor="scAs" className={LABEL}>The codes are</label>
          <select id="scAs" value={as} onChange={(e) => setAs(e.target.value)} className={INPUT}>
            <option value="auto">Any kind</option>
            <option value="product">Barcodes or references</option>
            {flags.productbatch && <option value="lotserial">Lot numbers</option>}
          </select>
        </div>
        <div>
          <label htmlFor="scMode" className={LABEL}>What to do</label>
          <select id="scMode" value={mode} onChange={(e) => setMode(e.target.value)} className={INPUT}>
            <option value="add">Add to the count</option>
            <option value="replace">Start again from zero</option>
          </select>
        </div>
        <div>
          <label htmlFor="scQty" className={LABEL}>Quantity per code</label>
          <input id="scQty" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} className={INPUT} />
        </div>
        <div role="status" className="md:col-span-3">
          {said && <p className="mb-2">{said}</p>}
          {bad.length > 0 && (
            <div className="rounded-md border border-warning-border bg-warning-bg px-3 py-2 text-warning-fg">
              <strong>Not counted, still in the box:</strong>
              <ul className="mb-0 list-disc pl-5">
                {bad.slice(0, 20).map((r, i) => (
                  <li key={i}>{`${r.code}: ${r.message}`}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </CardModal>
  )
}
