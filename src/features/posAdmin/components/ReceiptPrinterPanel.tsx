import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { fapiGet } from '../../../api/fapiEnvelope'

// The "Ecuenta Receipt Printer" setup of the Receipt tab, on admin/fapi/receiptprinter.php (API #477, admin only; POS-3): the two classic tabs
// "List of Printers" (Name | Type | Profile | Parameters) and "Template Setup" (Name | Template), with the classic column headers, instead of a link
// to the classic /admin/receiptprinter.php. Read only for now: adding / changing printers and templates and the test prints (POST addprinter,
// updateprinter, ..., testprinter) are not built here yet. newecuenta has 0 printers and 0 templates.
interface ReceiptPrinterData {
  printers: Array<Record<string, unknown>>
  templates: Array<Record<string, unknown>>
  columns: Record<'printers' | 'templates', Array<{ key: string; label: string }>>
  tabs: Array<{ key: string; label: string }>
  options: { server_point_of_view?: string }
}

export function ReceiptPrinterPanel({ onClose }: { onClose: () => void }) {
  const q = useQuery({ queryKey: ['pos-admin', 'receipt-printers'], queryFn: () => fapiGet<ReceiptPrinterData>('/admin/fapi/receiptprinter.php'), staleTime: 1000 * 30 })
  const [tab, setTab] = useState<'printers' | 'templates'>('printers')
  const d = q.data
  const rows = tab === 'printers' ? d?.printers : d?.templates
  const cols = d?.columns[tab] ?? []
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div role="dialog" aria-label="Receipt printer setup" className="w-full max-w-3xl rounded-lg border border-border bg-surface shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-border p-4">
          <h3 className="text-sm font-semibold text-text!">Receipt printer setup</h3>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-md p-1 text-text-faint hover:bg-surface-hover">
            <X size={16} />
          </button>
        </div>
        <div className="space-y-3 p-4">
          <div className="flex gap-4 border-b border-border">
            {(d?.tabs ?? []).map((t) => {
              const key = t.key === 'config' ? 'printers' : 'templates'
              return (
                <button key={t.key} type="button" onClick={() => setTab(key)} className={`border-b-2 px-1 pb-2 text-xs font-bold uppercase ${tab === key ? 'border-brand text-text!' : 'border-transparent text-text-muted'}`}>
                  {t.label}
                </button>
              )
            })}
          </div>
          {q.isLoading && <p className="text-sm text-text-faint">Loading…</p>}
          {q.isError && <p className="text-sm text-danger-fg">{q.error instanceof Error ? q.error.message : 'Could not load the receipt printers.'}</p>}
          {d && (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-text-faint">
                  {cols.map((c) => (
                    <th key={c.key} className="py-2 font-medium">
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(rows ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={cols.length || 1} className="py-4 text-center italic text-text-faint">
                      {tab === 'printers' ? 'No printer defined' : 'No template defined'}
                    </td>
                  </tr>
                ) : (
                  (rows ?? []).map((r, i) => (
                    <tr key={String(r.id ?? r.rowid ?? i)} className="border-b border-border last:border-0">
                      {cols.map((c) => (
                        <td key={c.key} className="whitespace-pre-wrap py-1.5 text-text!">
                          {String(r[c.key] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
          {d?.options.server_point_of_view && <p className="text-xs text-text-faint">{d.options.server_point_of_view}</p>}
        </div>
      </div>
    </div>
  )
}
