import { useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Download, FileInput, Loader2, Package, Plus, Trash2 } from 'lucide-react'
import { useCorrectStock, useProductOptions, useTransferStock } from '../../products/products.queries'
import { useWarehousePickerOptions } from '../warehouseExtras.queries'
import { readTransferFile, useMassTransferImportSpec } from '../massTransferImport.data'

// The "Mass transfer" tab of the live Warehouse Workspace (product/stock/workspace/index.php#/transfer): one line form, the list of lines, then
// the label and the buttons. A line with a source is a transfer and one without is an input, saved with the same calls the product's Stock tab
// makes, one line after another (the live screen records all or nothing). Unit, inventory code and movement date are not accepted by those
// calls, so they are shown switched off.
const INPUT = 'h-[32px] w-full rounded-md border border-input-border bg-input-bg px-3 text-sm text-text outline-none focus:ring-2 focus:ring-brand/30 disabled:opacity-60'
const PLAIN = 'inline-flex h-[32px] items-center justify-center gap-1.5 rounded-md border border-input-border px-3 text-sm font-medium text-text-muted hover:bg-surface-hover disabled:opacity-50'
const NOT_SENT = 'Not available in the API'
const TODAY = () => new Date().toISOString().slice(0, 10)

interface Line {
  id: number
  sourceWarehouseId: string
  targetWarehouseId: string
  productId: string
  lotSerial: string
  qty: string
}

let nextLineId = 1
const EMPTY = { sourceWarehouseId: '', targetWarehouseId: '', productId: '', lotSerial: '', qty: '' }

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block min-w-0 text-xs font-semibold uppercase tracking-wide text-text-muted">
      <span className="mb-1 block">{label}</span>
      {children}
      {hint && <span className="mt-1 block font-normal normal-case">{hint}</span>}
    </label>
  )
}

export function MassStockTransferPage() {
  const queryClient = useQueryClient()
  const { data: productRows } = useProductOptions()
  const products = (productRows ?? []).filter((p) => p.type === 'product')
  const { data: warehouses = [] } = useWarehousePickerOptions()
  const transfer = useTransferStock()
  const correct = useCorrectStock()
  const importSpec = useMassTransferImportSpec().data
  const fileInput = useRef<HTMLInputElement>(null)

  const [draft, setDraft] = useState(EMPTY)
  const [lines, setLines] = useState<Line[]>([])
  const [label, setLabel] = useState('Mass stock transfer')
  const [running, setRunning] = useState(false)
  const [recorded, setRecorded] = useState(0)
  const [lineErrors, setLineErrors] = useState<Record<number, string>>({})
  const [error, setError] = useState('')

  const set = (patch: Partial<typeof EMPTY>) => setDraft((d) => ({ ...d, ...patch }))
  const warehouseName = (id: string) => warehouses.find((w) => String(w.id) === id)?.label ?? id
  const productName = (id: string) => {
    const p = products.find((x) => String(x.id) === id)
    return p ? `${p.ref} — ${p.label}` : id
  }
  const problemOf = (l: Omit<Line, 'id'>) =>
    !l.targetWarehouseId ? 'Target warehouse is required.' : !l.productId ? 'Product is required.' : !(Number(l.qty) > 0) ? 'Quantity must be a positive number.' : l.sourceWarehouseId === l.targetWarehouseId ? 'Source and target warehouses must differ.' : ''

  function addLine() {
    const problem = problemOf(draft)
    if (problem) return setError(problem)
    setError('')
    setLines((cur) => [...cur, { ...draft, id: nextLineId++ }])
    // The warehouses stay chosen for the next line.
    setDraft((d) => ({ ...d, productId: '', lotSerial: '', qty: '' }))
  }

  // The file's lines are only listed (nothing is recorded yet): a line whose warehouse, product or quantity is not found shows why.
  async function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const spec = importSpec ?? { separator: ',', has_header: true }
    const imported = readTransferFile(await file.text(), spec, products, warehouses.map((w) => String(w.id)))
    if (imported.length === 0) return setError('The file has no lines to import.')
    setError('')
    const next = imported.map((r) => ({ line: { id: nextLineId++, sourceWarehouseId: r.sourceWarehouseId, targetWarehouseId: r.targetWarehouseId, productId: r.productId, lotSerial: r.lotSerial, qty: r.qty }, problem: r.problem }))
    setLines((cur) => [...cur, ...next.map((n) => n.line)])
    setLineErrors((cur) => ({ ...cur, ...Object.fromEntries(next.filter((n) => n.problem).map((n) => [n.line.id, n.problem])) }))
  }

  function downloadTemplate() {
    const csv = importSpec?.template_csv
    if (!csv) return
    const url = URL.createObjectURL(new Blob([`${csv}\n`], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'stock_transfer_template.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  async function record() {
    if (lines.length === 0) return setError('Add at least one line before recording.')
    if (!label.trim()) return setError('Movement label is required.')
    setError('')
    setRunning(true)
    const failed: Record<number, string> = {}
    const done = new Set<number>()
    for (const l of lines) {
      const problem = problemOf(l)
      if (problem) {
        failed[l.id] = problem
        continue
      }
      try {
        if (l.sourceWarehouseId) {
          await transfer.mutateAsync({ id: l.productId, warehouseFrom: l.sourceWarehouseId, warehouseTo: l.targetWarehouseId, qty: l.qty, label: label.trim(), batchNumber: l.lotSerial.trim() })
        } else {
          await correct.mutateAsync({ id: l.productId, warehouseId: l.targetWarehouseId, qty: l.qty, mouvement: '0', label: label.trim(), unitPrice: '', batchNumber: l.lotSerial.trim(), inventoryCode: '' })
        }
        done.add(l.id)
      } catch (err) {
        failed[l.id] = err instanceof Error ? err.message : 'The movement failed.'
      }
    }
    setRunning(false)
    setRecorded((n) => n + done.size)
    setLineErrors(failed)
    setLines((cur) => cur.filter((l) => !done.has(l.id)))
    if (done.size > 0) {
      queryClient.invalidateQueries({ queryKey: ['warehouses'] })
      queryClient.invalidateQueries({ queryKey: ['products'] })
    }
  }

  const warehouseOptions = (list: typeof warehouses) => list.map((w) => <option key={w.id} value={String(w.id)}>{w.label}</option>)

  return (
    <section aria-label="Mass stock transfer" className="space-y-3 rounded-xl border border-border bg-surface-alt p-4">
      <h3 className="text-sm font-bold text-text">Mass stock transfer</h3>
      <p className="text-sm text-text-muted">Add lines (or import a CSV), then record the movements. Lines are recorded one by one; a line the server refuses stays in the list.</p>
      {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
      {recorded > 0 && <p role="status" className="text-sm font-medium text-success">{recorded} movement{recorded === 1 ? '' : 's'} recorded.</p>}

      <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2 xl:grid-cols-7">
        <Field label="Source warehouse">
          <select value={draft.sourceWarehouseId} onChange={(e) => set({ sourceWarehouseId: e.target.value })} className={INPUT}>
            <option value="">— none (input only) —</option>
            {warehouseOptions(warehouses)}
          </select>
        </Field>
        <Field label="Target warehouse *">
          <select value={draft.targetWarehouseId} onChange={(e) => set({ targetWarehouseId: e.target.value })} className={INPUT}>
            <option value="">— select —</option>
            {warehouseOptions(warehouses.filter((w) => w.open))}
          </select>
        </Field>
        <Field label="Product *">
          <select value={draft.productId} onChange={(e) => set({ productId: e.target.value })} className={INPUT}>
            <option value="">— select —</option>
            {products.map((p) => <option key={p.id} value={String(p.id)}>{p.ref} — {p.label}</option>)}
          </select>
        </Field>
        <Field label="Lot / serial">
          <input value={draft.lotSerial} onChange={(e) => set({ lotSerial: e.target.value })} className={INPUT} />
        </Field>
        <Field label="Quantity *">
          <input type="number" min={0} step="any" value={draft.qty} onChange={(e) => set({ qty: e.target.value })} className={INPUT} />
        </Field>
        <Field label="Unit" hint={NOT_SENT}>
          <select disabled className={INPUT}><option>Base unit</option></select>
        </Field>
        <div className="min-w-0 sm:col-span-2 xl:col-span-1">
          <span aria-hidden="true" className="mb-1 block text-xs">&nbsp;</span>
          <button type="button" onClick={addLine} className={`${PLAIN} w-full`}>
            <Plus size={14} /> Add line
          </button>
        </div>
      </div>

      {lines.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border py-6 text-center text-text-muted">
          <Package size={24} className="mx-auto mb-2" />
          <p className="text-sm font-semibold">No lines yet</p>
          <p className="text-sm">Add a line above or import a CSV file.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase text-text-muted">
                {['Source warehouse', 'Target warehouse', 'Product', 'Lot / serial', 'Quantity', ''].map((h) => <th key={h} className="px-2 py-2">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.id} className="border-b border-border align-top">
                  <td className="px-2 py-2">{l.sourceWarehouseId ? warehouseName(l.sourceWarehouseId) : '— none (input only) —'}</td>
                  <td className="px-2 py-2">{l.targetWarehouseId && warehouseName(l.targetWarehouseId)}</td>
                  <td className="px-2 py-2">
                    {l.productId && productName(l.productId)}
                    {lineErrors[l.id] && <p className="text-xs font-medium text-danger">{lineErrors[l.id]}</p>}
                  </td>
                  <td className="px-2 py-2">{l.lotSerial}</td>
                  <td className="px-2 py-2 tabular-nums">{l.qty}</td>
                  <td className="px-2 py-2 text-right">
                    <button type="button" aria-label="Remove line" onClick={() => setLines((cur) => cur.filter((x) => x.id !== l.id))} className="rounded-md p-1.5 text-text-faint hover:bg-danger/10 hover:text-danger">
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-3">
        <Field label="Movement label *">
          <input value={label} onChange={(e) => setLabel(e.target.value)} className={INPUT} />
        </Field>
        <Field label="Inventory code" hint={NOT_SENT}>
          <input disabled className={INPUT} />
        </Field>
        <Field label="Movement date" hint={NOT_SENT}>
          <input type="date" disabled value={TODAY()} className={INPUT} />
        </Field>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input ref={fileInput} type="file" accept=".csv,text/csv,text/plain" onChange={handleFile} className="hidden" aria-label="Stock movement file" />
        <button type="button" onClick={() => fileInput.current?.click()} className={PLAIN}>
          <FileInput size={14} /> Import CSV
        </button>
        <button type="button" onClick={downloadTemplate} disabled={!importSpec?.template_csv} className={PLAIN}>
          <Download size={14} /> Download template
        </button>
        <button type="button" onClick={() => { setLines([]); setLineErrors({}) }} className={PLAIN}>
          Clear lines
        </button>
        <button type="button" onClick={() => void record()} disabled={running} className="ml-auto inline-flex h-[32px] items-center gap-1.5 rounded-md bg-brand px-4 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60">
          {running && <Loader2 size={14} className="animate-spin" />}
          {running ? 'Recording…' : 'Record movements'}
        </button>
      </div>
    </section>
  )
}
