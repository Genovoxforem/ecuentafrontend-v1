import { useState } from 'react'
import { Boxes, Loader2, UploadCloud } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { InBanner } from '../../../shared/components/layout/bannerSlot'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { JsonListPage } from '../../generalLedger/components/JsonListPage'
import { loadUnuploadedMovements } from '../unuploadedStock.data'
import { useUploadStockMovements } from '../zraActions.queries'

const idOf = (href: string | null) => new URLSearchParams((href ?? '').split('?')[1] ?? '').get('id') ?? ''
const inputCls = 'h-9 px-3 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30'

// product/stock/fapi/movement_listunuploaded.php — stock movements the ZRA gateway has not accepted (unuploadedStock.data.ts), with date, warehouse, lot and text filters.
// Product and warehouse cells open the native pages.
//
// Tick movements and press "Upload TO ZRA": that posts the ticked ids to
// product/stock/zraallupdatestock.php, which sends them to the live ZRA gateway
// and answers with a status message (shown below), exactly like the backend page.
export function UnuploadedStockList() {
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [result, setResult] = useState<string | null>(null)
  const [dateDraft, setDateDraft] = useState({ date_from: '', date_to: '' })
  const [dates, setDates] = useState({ date_from: '', date_to: '' })
  const upload = useUploadStockMovements()
  const confirm = useConfirm()
  const invalidDateRange = Boolean(dateDraft.date_from && dateDraft.date_to && dateDraft.date_from > dateDraft.date_to)

  const send = async () => {
    setResult(null)
    if (selected.size === 0) {
      setResult('Please select at least one stock movement to upload.')
      return
    }
    const ok = await confirm({
      title: 'Upload stock movements to ZRA?',
      message: `Send ${selected.size} stock movement${selected.size === 1 ? '' : 's'} to the ZRA gateway now?`,
      warningTitle: 'This submits to the live ZRA gateway.',
      warningMessage: 'The gateway records what it accepts; it cannot be undone from here.',
      variant: 'default',
      confirmLabel: 'Upload TO ZRA',
    })
    if (!ok) return
    upload.mutate([...selected], {
      onSuccess: (message) => {
        setResult(message)
        setSelected(new Set())
      },
    })
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      {/* The upload button sits in the page banner, like the other ZRA upload pages. */}
      <InBanner>
        <button
          type="button"
          onClick={send}
          disabled={upload.isPending}
          className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
        >
          {upload.isPending ? <Loader2 size={14} className="animate-spin" /> : <UploadCloud size={14} />}
          {upload.isPending ? 'Updating to ZRA…' : `Upload TO ZRA${selected.size ? ` (${selected.size})` : ''}`}
        </button>
      </InBanner>
      {result && <div className="whitespace-pre-line rounded-lg border border-success/40 bg-success-bg/50 px-4 py-3 text-sm text-success-fg">{result}</div>}
      {upload.isError && (
        <div className="whitespace-pre-line rounded-lg border border-danger/40 bg-danger-bg/50 px-4 py-3 text-sm text-danger">
          {upload.error instanceof Error ? upload.error.message : 'The upload failed.'}
        </div>
      )}
      <JsonListPage
        icon={Boxes}
        title="Un-uploaded Stock Movements"
        load={loadUnuploadedMovements}
        queryKey="/product/stock/fapi/movement_listunuploaded.php"
        key={`${dates.date_from}|${dates.date_to}`}
        fixedParams={dates}
        emptyText="No un-uploaded stock movements."
        rowSelect={{ selected, onChange: setSelected }}
        toolbar={
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (invalidDateRange) return
              setSelected(new Set())
              setDates(dateDraft)
            }}
          >
            <label className="text-xs font-medium text-text">
              <span className="mb-0.5 block">From</span>
              <input type="date" value={dateDraft.date_from} onChange={(e) => setDateDraft((current) => ({ ...current, date_from: e.target.value }))} className={inputCls} />
            </label>
            <label className="text-xs font-medium text-text">
              <span className="mb-0.5 block">To</span>
              <input type="date" value={dateDraft.date_to} onChange={(e) => setDateDraft((current) => ({ ...current, date_to: e.target.value }))} className={inputCls} />
            </label>
            <button type="submit" disabled={invalidDateRange} className="h-9 rounded-md bg-brand px-4 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50">
              Apply dates
            </button>
            <button
              type="button"
              onClick={() => {
                const cleared = { date_from: '', date_to: '' }
                setDateDraft(cleared)
                setDates(cleared)
                setSelected(new Set())
              }}
              className="h-9 rounded-md border border-border px-4 text-sm text-text hover:bg-surface-hover"
            >
              Clear dates
            </button>
            {invalidDateRange && <p className="basis-full text-xs text-danger-fg">The start date is after the end date.</p>}
          </form>
        }
        linkFor={(header, cell) => {
          const id = idOf(cell.href)
          if (!id) return null
          if (/^Product ref/i.test(header) && cell.href?.includes('/product/stock/product.php')) return ROUTES.productDetail.replace(':id', id)
          if (/^Warehouse/i.test(header) && cell.href?.includes('/product/stock/card.php')) return ROUTES.warehouseDetail.replace(':id', id)
          return null
        }}
      />
    </div>
  )
}
