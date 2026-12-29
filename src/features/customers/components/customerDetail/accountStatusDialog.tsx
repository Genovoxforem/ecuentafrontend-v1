import { useState } from 'react'
import { X, LoaderCircle } from 'lucide-react'
import { useAccountStatement, useGenerateStatement, type StatementAnswer } from '../../customerMoney.data'

// "Generation of the account status", the dialog live opens from the card heading's file button (societe/card.php, read on newecuenta
// 28 Dec 2026): Start / End of the period concerned (01/01/2026 and 12/31/2026), Export type (Customer), Currency ("ZMW (DefaultCurrency)")
// and File type of the file (PDF, CSV), each preselected, then No / Yes. The defaults and choices come from GET
// societe/fapi/account_statement.php?socid= (API #679: period, options.types / currencies / formats); Yes posts action=generate with
// confirm:true and downloads the file the server made. That write was not run on the live server.

const inputCls = 'w-full rounded-md border border-input-border bg-input-bg px-3 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'
const FORMAT_LABEL: Record<string, string> = { pdf: 'PDF', csv: 'CSV' }

function Form({ socid, d, onClose }: { socid: string; d: StatementAnswer; onClose: () => void }) {
  const generate = useGenerateStatement(socid)
  const [start, setStart] = useState(d.period.date_start)
  const [end, setEnd] = useState(d.period.date_end)
  const [type, setType] = useState(d.type || d.options.types[0]?.code || '')
  const [currency, setCurrency] = useState(d.currency || d.options.currencies[0] || '')
  const [format, setFormat] = useState(d.options.formats[0] || 'pdf')
  const field = (label: string, input: React.ReactNode) => (
    <label className="mb-3 flex flex-col gap-1">
      <span className="text-sm text-text-muted">{label}</span>
      {input}
    </label>
  )
  return (
    <>
      <div className="px-5 py-4">
        {field('Start of the period concerned', <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className={inputCls} />)}
        {field('End of the period concerned', <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className={inputCls} />)}
        {field(
          'Export type',
          <select value={type} onChange={(e) => setType(e.target.value)} className={inputCls}>
            {d.options.types.map((t) => (
              <option key={t.code} value={t.code}>
                {t.label}
              </option>
            ))}
          </select>,
        )}
        {field(
          'Currency',
          <select value={currency} onChange={(e) => setCurrency(e.target.value)} className={inputCls}>
            {d.options.currencies.map((c) => (
              <option key={c} value={c}>
                {c === d.company_currency ? `${c} (DefaultCurrency)` : c}
              </option>
            ))}
          </select>,
        )}
        {field(
          'File type of the file',
          <select value={format} onChange={(e) => setFormat(e.target.value)} className={inputCls}>
            {d.options.formats.map((f) => (
              <option key={f} value={f}>
                {FORMAT_LABEL[f] ?? f.toUpperCase()}
              </option>
            ))}
          </select>,
        )}
        {generate.isError && (
          <p role="alert" className="text-sm text-danger">
            {generate.error instanceof Error ? generate.error.message : 'The file could not be made.'}
          </p>
        )}
        {generate.isSuccess && (
          <p role="status" className="text-sm text-success-fg">
            {generate.data.name} downloaded.
          </p>
        )}
      </div>
      <div className="flex justify-end gap-2 border-t border-border px-5 py-3">
        <button type="button" onClick={onClose} className="rounded-md border border-border bg-surface px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover">
          No
        </button>
        <button
          type="button"
          disabled={generate.isPending || !start || !end}
          onClick={() => generate.mutate({ date_start: start, date_end: end, type, currency, format })}
          className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60"
        >
          {generate.isPending && <LoaderCircle size={14} className="animate-spin" />} Yes
        </button>
      </div>
    </>
  )
}

export function AccountStatusDialog({ socid, onClose }: { socid: string; onClose: () => void }) {
  const { data, isLoading, isError, error } = useAccountStatement(socid, null)
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-16" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Generation of the account status" className="w-[500px] max-w-[95vw] rounded-lg border border-border bg-surface shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <h3 className="text-sm font-semibold text-text!">Generation of the account status</h3>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-md p-1 text-text-faint hover:bg-surface-hover hover:text-text">
            <X size={16} />
          </button>
        </div>
        {data ? (
          <Form socid={socid} d={data} onClose={onClose} />
        ) : (
          <p className={`px-5 py-6 text-sm ${isError ? 'text-danger' : 'text-text-faint'}`}>{isLoading ? 'Loading…' : error instanceof Error ? error.message : 'Unable to load the account statement options.'}</p>
        )}
      </div>
    </div>
  )
}
