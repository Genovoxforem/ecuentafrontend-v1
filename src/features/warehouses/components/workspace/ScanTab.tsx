import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ROUTES } from '../../../../routes'
import { formatMoney, formatNumber } from '../../../../utils/format'
import { useWarehousePickerOptions } from '../../warehouseExtras.queries'
import { useBarcodeMatch } from '../../workspaceStock.data'
import { KpiStrip } from './KpiStrip'
import { CONTROL, ROW_LINK } from './controls'

// The live Barcode scan tab: a product barcode or a lot / serial number, then Enter (barcode.php).
export function ScanTab() {
  const [typed, setTyped] = useState('')
  const [code, setCode] = useState('')
  const [warehouse, setWarehouse] = useState('')
  const { data: warehouses = [] } = useWarehousePickerOptions()
  const { data, isFetching, error } = useBarcodeMatch(code, warehouse)
  const p = data?.product

  return (
    <div className="flex flex-col gap-3">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          setCode(typed.trim())
        }}
        className="rounded-xl border border-border bg-surface-alt p-4"
      >
        <h3 className="text-sm font-bold text-text">Barcode scan</h3>
        <p className="mb-3 text-sm text-text-muted">Scan or type a product barcode or a lot/serial number, then press Enter.</p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs text-text-muted">
            <span className="mb-1 block">Barcode</span>
            <input autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Scan…" className={`${CONTROL} w-72`} />
          </label>
          <label className="text-xs text-text-muted">
            <span className="mb-1 block">Warehouse (shows the on-hand there)</span>
            <select value={warehouse} onChange={(e) => setWarehouse(e.target.value)} className={`${CONTROL} w-56`}>
              <option value="">— any —</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.label}</option>)}
            </select>
          </label>
        </div>
      </form>

      {isFetching && <p className="text-sm text-text-muted">Looking up…</p>}
      {error && !isFetching && <p role="alert" className="text-sm font-medium text-danger">{(error as Error).message}</p>}
      {data && p && !isFetching && (
        <section aria-label="Scan result" className="flex flex-col gap-3 rounded-xl border border-border bg-surface-alt p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-text">{p.ref} — {p.label}</h3>
            <span className="rounded-full bg-success-bg px-2 py-0.5 text-xs font-medium text-success-fg">{data.matchType === 'lot' ? 'Lot match' : 'Product barcode'}</span>
            <span className="text-xs text-text-muted">{data.barcode}</span>
          </div>
          <KpiStrip
            tiles={[
              { label: 'Stock (all warehouses)', value: formatNumber(p.stock) },
              ...(data.warehouse ? [{ label: `In ${data.warehouse.ref}`, value: formatNumber(data.warehouse.qty) }] : []),
              { label: 'PMP', value: formatMoney(p.pmp) },
              { label: 'Price', value: formatMoney(p.price) },
              { label: 'Type', value: p.typeLabel, note: p.hasBatch ? 'lot-tracked' : undefined },
            ]}
          />
          {data.lot && <p className="text-sm text-text">Lot <b>{data.lot.batch}</b>{data.lot.eatby && ` · eat-by ${data.lot.eatby}`}{data.lot.sellby && ` · sell-by ${data.lot.sellby}`}</p>}
          {data.warehouse && data.warehouse.batches.length > 0 && (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-text-muted">
                  <th className="py-1.5">Lot</th>
                  <th className="py-1.5 text-right">Qty</th>
                  <th className="py-1.5">Eat-by</th>
                  <th className="py-1.5">Sell-by</th>
                </tr>
              </thead>
              <tbody>
                {data.warehouse.batches.map((b) => (
                  <tr key={b.batch} className="border-b border-border last:border-0">
                    <td className="py-1.5">{b.batch}</td>
                    <td className="py-1.5 text-right">{formatNumber(b.qty)}</td>
                    <td className="py-1.5">{b.eatby}</td>
                    <td className="py-1.5">{b.sellby}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div className="flex flex-wrap gap-2">
            <Link to={`${ROUTES.stockMovementReport}?product=${p.id}`} className={ROW_LINK}>Stock card</Link>
            <Link to={`${ROUTES.stockMovementsList}?product=${p.id}`} className={ROW_LINK}>Movements</Link>
            <Link to={`${ROUTES.stockCorrection}?product=${p.id}${warehouse ? `&warehouse=${warehouse}` : ''}`} className={ROW_LINK}>Correct stock</Link>
          </div>
        </section>
      )}
    </div>
  )
}
