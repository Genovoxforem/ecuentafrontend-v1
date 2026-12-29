import { useState } from 'react'
import { fetchCountSheet, shortDay } from '../inventoryList.data'

const BTN = 'inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 text-sm text-text hover:bg-surface-hover disabled:opacity-60'
const PRIMARY = 'inline-flex h-8 items-center gap-1.5 rounded-md bg-brand px-3 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60'

const num = (n: number) => n.toLocaleString('en-US')
const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string)

// The printable count sheet of live app.js countSheet(): one window, the lines, blank "Counted" boxes, signatures.
async function printCountSheet(id: number, blind: boolean) {
  const w = window.open('', '_blank')
  if (!w) return
  try {
    const d = await fetchCountSheet(id)
    const lots = d.lines.some((l) => l.batch || l.usesLots)
    w.document.write(
      '<!doctype html><html><head><meta charset="utf-8"><title>Count sheet ' + esc(d.ref) + '</title><style>body{font:12px Arial,sans-serif;margin:16px;color:#000}h1{font-size:18px;margin:0 0 4px}table{width:100%;border-collapse:collapse;margin-top:12px}th,td{border:1px solid #888;padding:5px 6px;text-align:left}td.n,th.n{text-align:right}td.w{width:110px}thead{display:table-header-group}tr{break-inside:avoid}.s{margin-top:28px;display:flex;gap:48px}</style></head><body>' +
        '<h1>Count sheet ' + esc(d.ref) + '</h1><div>' + esc(d.title) + (d.warehouse ? ' · ' + esc(d.warehouse) : ' · All warehouses') + ' · ' + esc(shortDay(d.dateInventory)) + ' · ' + d.lines.length + ' lines</div>' +
        '<table><thead><tr><th>Warehouse</th><th>Ref</th><th>Product</th><th>Barcode</th>' + (lots ? '<th>Lot</th><th>Eat by</th>' : '') + (blind ? '' : '<th class="n">Expected</th>') + '<th>Counted</th></tr></thead><tbody>' +
        d.lines
          .map((l) => '<tr><td>' + esc(l.warehouse) + '</td><td>' + esc(l.ref) + '</td><td>' + esc(l.label) + '</td><td>' + esc(l.barcode) + '</td>' + (lots ? '<td>' + esc(l.batch || (l.usesLots ? 'No lot' : '')) + '</td><td>' + esc(shortDay(l.eatby)) + '</td>' : '') + (blind ? '' : '<td class="n">' + num(l.expected) + '</td>') + '<td class="w"></td></tr>')
          .join('') +
        '</tbody></table><div class="s"><div>Counted by: ______________________</div><div>Date: ______________</div><div>Signature: ______________________</div></div></body></html>',
    )
    w.document.close()
    w.focus()
    w.print()
  } catch {
    w.close()
  }
}

// live app.js printDialog: "Print count sheet", the ref and title, "Hide the expected quantity (blind count)".
export function InventoryPrintDialog({ id, refText, title, onClose }: { id: number; refText: string; title: string; onClose: () => void }) {
  const [blind, setBlind] = useState(true)
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="inv-print-t" className="w-full max-w-md rounded-lg border border-border bg-surface shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h2 id="inv-print-t" className="border-b border-border p-4 text-base font-semibold text-text!">Print count sheet</h2>
        <div className="space-y-3 p-4 text-sm text-text">
          <p>
            {refText}
            {title ? ` — ${title}` : ''}
          </p>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={blind} onChange={(e) => setBlind(e.target.checked)} /> Hide the expected quantity (blind count)
          </label>
        </div>
        <div className="flex justify-end gap-2 border-t border-border p-4">
          <button type="button" onClick={onClose} className={BTN}>Cancel</button>
          <button
            type="button"
            onClick={() => {
              void printCountSheet(id, blind)
              onClose()
            }}
            className={PRIMARY}
          >
            Print
          </button>
        </div>
      </div>
    </div>
  )
}
