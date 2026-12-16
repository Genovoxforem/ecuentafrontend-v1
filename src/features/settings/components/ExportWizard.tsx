import { useMemo, useState } from 'react'
import { Download, FileOutput, FileSpreadsheet, FileText, LoaderCircle } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { LegacyErrorCard, LegacyLoadingCard } from '../../products/components/LegacyReportStates'
import { runExport, useExportDescribe, useExportFormats, type ExportField } from '../exportAssistant.data'
import { SetupShell } from './SetupShell'

// New Export, steps 2-5 of the classic wizard (exports/export.php?step=2..5) on exports/fapi/export.php: 2 choose the fields (grouped by entity),
// 3 the filters, 4 the file format, 5 build and download the file. The file is fetched with the API key, so it works from the deployed site.
const STEPS = ['Step 2 - Fields', 'Step 3 - Filters', 'Step 4 - Format', 'Step 5 - File'] as const

export function ExportWizard({ dataset, onBack }: { dataset: string; onBack: () => void }) {
  const describe = useExportDescribe(dataset)
  const formats = useExportFormats()
  const [step, setStep] = useState(0)
  const [fields, setFields] = useState<string[]>([])
  const [filters, setFilters] = useState<Record<string, string>>({})
  const [format, setFormat] = useState('csv')
  const [running, setRunning] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  const d = describe.data
  const groups = useMemo(() => {
    const out = new Map<string, ExportField[]>()
    for (const f of d?.fields ?? []) out.set(f.entity || 'Other', [...(out.get(f.entity || 'Other') ?? []), f])
    return [...out.entries()]
  }, [d])
  const toggle = (code: string) => setFields((cur) => (cur.includes(code) ? cur.filter((c) => c !== code) : [...cur, code]))
  const label = (code: string) => d?.fields.find((f) => f.code === code)?.label ?? code
  const usedFilters = Object.entries(filters).filter(([, v]) => v.trim() !== '')

  async function build() {
    setRunning(true)
    setProblem(null)
    setDone(null)
    try {
      const { blob, filename } = await runExport(dataset, fields, filters, format)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      setDone(filename)
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'The export failed.')
    } finally {
      setRunning(false)
    }
  }

  const btn = 'rounded-md px-3 py-1.5 text-sm font-medium disabled:opacity-40'
  return (
    <SetupShell
      icon={FileOutput}
      title={d ? `Export: ${d.dataset.label}` : 'Export Settings'}
      onBack={onBack}
      tabs={
        <div className="flex gap-4">
          {STEPS.map((s, i) => (
            <button
              key={s}
              type="button"
              disabled={i > 0 && fields.length === 0}
              onClick={() => setStep(i)}
              className={`border-b-2 px-1 pb-2 text-xs font-bold uppercase tracking-wide disabled:opacity-40 ${step === i ? 'border-brand text-text!' : 'border-transparent text-text-muted'}`}
            >
              {s}
            </button>
          ))}
        </div>
      }
    >
      {describe.isLoading && <LegacyLoadingCard label="Loading the fields of this dataset…" />}
      {describe.isError && <LegacyErrorCard title="Couldn't load the dataset" message={describe.error instanceof Error ? describe.error.message : 'Unknown error.'} onRetry={() => void describe.refetch()} />}
      {d && (
        <>
          {step === 0 && (
            <Card className="!h-auto">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-text-muted">
                  Choose the fields to export ({fields.length} of {d.fields.length} chosen). They are written in the order you pick them.
                </p>
                <span className="flex gap-2">
                  <button type="button" className={`${btn} border border-border text-text`} onClick={() => setFields(d.fields.map((f) => f.code))}>
                    Select all
                  </button>
                  <button type="button" className={`${btn} border border-border text-text`} onClick={() => setFields([])}>
                    Select none
                  </button>
                </span>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {groups.map(([entity, list]) => (
                  <div key={entity}>
                    <p className="mb-1 text-xs font-bold uppercase tracking-wide text-text-faint">{entity}</p>
                    {list.map((f) => (
                      <label key={f.code} className="flex items-center gap-2 py-0.5 text-sm text-text" title={f.help || f.code}>
                        <input type="checkbox" checked={fields.includes(f.code)} onChange={() => toggle(f.code)} aria-label={`${entity} ${f.label}`} />
                        {f.label}
                      </label>
                    ))}
                  </div>
                ))}
              </div>
            </Card>
          )}

          {step === 1 && (
            <Card className="!h-auto">
              <p className="mb-3 text-sm text-text-muted">Filters are optional: only the rows that match every filled value are exported.</p>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-text-faint">
                    <th className="py-2 font-medium">Entity</th>
                    <th className="py-2 font-medium">Field</th>
                    <th className="py-2 font-medium">Value for filter</th>
                  </tr>
                </thead>
                <tbody>
                  {d.filters
                    .filter((f) => f.supported)
                    .map((f) => (
                      <tr key={f.code} className="border-b border-border last:border-0">
                        <td className="py-1.5 text-text-muted">{f.entity}</td>
                        <td className="py-1.5 text-text!">{f.label}</td>
                        <td className="py-1.5">
                          {f.input === 'select' ? (
                            <select value={filters[f.code] ?? ''} onChange={(e) => setFilters({ ...filters, [f.code]: e.target.value })} aria-label={`Filter ${f.label}`} className="h-8 rounded-md border border-input-border bg-input-bg px-2 text-sm text-text">
                              <option value="" />
                              {f.options.map((o) => (
                                <option key={o.value} value={o.value}>
                                  {o.label}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input value={filters[f.code] ?? ''} onChange={(e) => setFilters({ ...filters, [f.code]: e.target.value })} aria-label={`Filter ${f.label}`} title={f.help || undefined} placeholder={f.type} className="h-8 w-full max-w-xs rounded-md border border-input-border bg-input-bg px-2 text-sm text-text" />
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </Card>
          )}

          {step === 2 && (
            <Card className="!h-auto">
              <p className="mb-3 text-sm text-text-muted">Choose the file format.</p>
              {(formats.data ?? []).map((f) => (
                <label key={f.code} className={`flex items-center gap-2 py-1 text-sm ${f.usable ? 'text-text' : 'text-text-faint'}`} title={f.problem ?? f.description}>
                  <input type="radio" name="format" value={f.code} disabled={!f.usable} checked={format === f.code} onChange={() => setFormat(f.code)} />
                  {f.spreadsheet ? <FileSpreadsheet size={14} className="text-success-fg" /> : <FileText size={14} className="text-text-faint" />}
                  {f.label}
                  {!f.usable && f.problem && <span className="text-xs">({f.problem})</span>}
                </label>
              ))}
            </Card>
          )}

          {step === 3 && (
            <Card className="!h-auto space-y-3">
              <p className="text-sm text-text!">
                <span className="font-semibold">Dataset:</span> {d.dataset.label}
              </p>
              <p className="text-sm text-text!">
                <span className="font-semibold">Fields ({fields.length}):</span> {fields.map(label).join(', ')}
              </p>
              <p className="text-sm text-text!">
                <span className="font-semibold">Filters:</span> {usedFilters.length ? usedFilters.map(([k, v]) => `${d.filters.find((f) => f.code === k)?.label ?? k} = ${v}`).join('; ') : 'none'}
              </p>
              <p className="text-sm text-text!">
                <span className="font-semibold">Format:</span> {formats.data?.find((f) => f.code === format)?.label ?? format}
              </p>
              <button type="button" disabled={running || fields.length === 0 || !d.canBuild} onClick={() => void build()} className={`${btn} inline-flex items-center gap-2 bg-brand text-white hover:bg-brand-hover`}>
                {running ? <LoaderCircle size={14} className="animate-spin" /> : <Download size={14} />} Generate and download
              </button>
              {!d.canBuild && <p className="text-xs text-danger-fg">You do not have the right to build exports.</p>}
              {problem && (
                <p role="alert" className="text-sm text-danger-fg">
                  {problem}
                </p>
              )}
              {done && (
                <p role="status" className="text-sm text-success-fg">
                  {done} downloaded.
                </p>
              )}
            </Card>
          )}

          <div className="flex justify-between">
            <button type="button" className={`${btn} border border-border text-text`} disabled={step === 0} onClick={() => setStep(step - 1)}>
              Previous
            </button>
            {step < 3 && (
              <button type="button" className={`${btn} bg-brand text-white hover:bg-brand-hover`} disabled={fields.length === 0} onClick={() => setStep(step + 1)}>
                Next
              </button>
            )}
          </div>
        </>
      )}
    </SetupShell>
  )
}
