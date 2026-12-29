import { useEffect, useMemo, useState } from 'react'
import { Download, Eye, Loader2, RotateCw, X } from 'lucide-react'
import { exportZraRows, useZraPrincipals, type ZraPrincipalRow } from '../zra.queries'
import { BackendUnavailableInline, isBackendUnavailable } from '../../../shared/components/BackendUnavailable'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'

// "RVAT transactions" as the redesigned live custom/zra/rvat_agent.php (custom/zra/js/zra-lookup-list.js + zra-pages.js, read on newecuenta 28 Dec 2026):
// the description, the lookup card (Last request date, Fetch Details and its hint), the ZRA answer banner, the four cards (Principals, Distinct TPINs,
// Tasks, Without email), then ZRA's rows worked in the browser: search, Task, Registered from / to, 25 a page, sortable columns, CSV / PDF through
// custom/zra/fapi/zra_rows_export.php and a Details window per row. Like live, the page asks ZRA as soon as it opens (POST rvat_agent.php, a read at
// ZRA; an empty date = the ZRA_lastReqDt setting); on 28 Dec 2026 ZRA answered 001 "There is no search result" with no principals.

const CONTROL = 'rounded-md border border-input-border bg-input-bg px-3 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'
const BTN = 'flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover disabled:opacity-60'
const TITLE = 'RVAT transactions'

const cell = (v: string | undefined) => (v ? v : '—')
const uniq = (rows: ZraPrincipalRow[], k: string) => [...new Set(rows.map((r) => r[k]).filter(Boolean))]
const day = (v: string | undefined) => String(v ?? '').replace(/[^0-9]/g, '').slice(0, 8)

function Kpi({ label, value, warn }: { label: string; value: number; warn?: boolean }) {
  return (
    <div className="rounded-xl border border-border bg-surface-alt px-4 py-3">
      <p className="text-xs font-bold uppercase tracking-wide text-text-muted">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${warn ? 'text-warning-fg' : 'text-text'}`}>{value.toLocaleString('en-US')}</p>
    </div>
  )
}

// live Details: every column ZRA answered, label then value ("N/A" when empty)
function DetailsDialog({ title, columns, row, onClose }: { title: string; columns: Array<{ key: string; label: string }>; row: ZraPrincipalRow; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-lg rounded-xl border border-border bg-surface shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <h3 className="font-semibold text-text!">{title}</h3>
          <button type="button" aria-label="Close" onClick={onClose} className="text-text-faint hover:text-text">
            <X size={16} />
          </button>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 px-5 py-4 text-sm">
          {columns.map((c) => (
            <div key={c.key} className="contents">
              <dt className="text-text-muted">{c.label}</dt>
              <dd className="text-text">{row[c.key] ? row[c.key] : <span className="text-text-faint">N/A</span>}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  )
}

export function ZraPrincipalsList() {
  const [input, setInput] = useState('')
  const [asked, setAsked] = useState<string | undefined>(undefined)
  const { data, isLoading, isFetching, error, refetch } = useZraPrincipals(asked)
  // the date box shows the date the server used (live prints the ZRA_lastReqDt setting in it)
  const [filled, setFilled] = useState(false)
  if (!filled && data?.lastReqDt) {
    setFilled(true)
    setInput(data.lastReqDt)
  }
  const [task, setTask] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [open, setOpen] = useState<ZraPrincipalRow | null>(null)
  const [busy, setBusy] = useState<'csv' | 'pdf' | null>(null)
  const [notice, setNotice] = useState('')

  const items = useMemo(() => data?.items ?? [], [data])
  const columns = data?.columns ?? []
  const rows = useMemo(() => items.filter((r) => (!task || r.task_cd === task) && (!from || day(r.register_date) >= from.replace(/-/g, '')) && (!to || day(r.register_date) <= to.replace(/-/g, ''))), [items, task, from, to])
  const badRange = !!(from && to && from > to)

  const fetchDetails = () => {
    const v = input.trim()
    if (v === (asked ?? '')) void refetch()
    else setAsked(v || undefined)
  }
  const exportFile = async (format: 'csv' | 'pdf') => {
    setNotice('')
    if (!items.length) {
      setNotice('Nothing to export — fetch from ZRA first.')
      return
    }
    setBusy(format)
    try {
      await exportZraRows(format, TITLE, `Last request ${data?.lastReqDt ?? ''}`, columns.map((c) => c.label), items.map((r) => columns.map((c) => r[c.key] ?? '')))
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Export failed')
    } finally {
      setBusy(null)
    }
  }

  const tableColumns = useMemo<DataColumn<ZraPrincipalRow>[]>(
    () => [
      { key: 'id', header: 'Id', sort: true, value: (r) => r.id, cell: (r) => cell(r.id) },
      { key: 'name', header: 'Principal', sort: true, value: (r) => r.name, cell: (r) => <b>{cell(r.name)}</b> },
      { key: 'tpin', header: 'Tpin / Tin', sort: true, value: (r) => `${r.tpin} ${r.tin}`, cell: (r) => <span className="whitespace-nowrap font-mono">{cell(r.tpin)} <span className="font-sans text-xs text-text-muted">· TIN {cell(r.tin)}</span></span> },
      { key: 'contact', header: 'Contact', value: (r) => `${r.telephone} ${r.email}`, cell: (r) => <span className="whitespace-nowrap">{cell(r.telephone)} <span className="text-xs text-text-muted">· {cell(r.email)}</span></span> },
      { key: 'address', header: 'Address', value: (r) => r.address, cell: (r) => cell(r.address) },
      { key: 'register_date', header: 'Registered', sort: true, value: (r) => r.register_date, cell: (r) => cell(r.register_date) },
      { key: 'modify_date', header: 'Modified', sort: true, value: (r) => r.modify_date, cell: (r) => cell(r.modify_date) },
      { key: 'account_no', header: 'Account no', sort: true, mono: true, value: (r) => r.account_no, cell: (r) => cell(r.account_no) },
      {
        key: 'action',
        header: 'Action',
        fit: true,
        cell: (r) => (
          <button type="button" onClick={() => setOpen(r)} aria-label={`Details of ${r.name || r.tpin || ''}`} className={`${BTN} py-1 text-xs`}>
            <Eye size={12} /> Details
          </button>
        ),
      },
    ],
    [],
  )

  return (
    <div data-no-stat-shrink className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
      <BannerNote>Principals registered at ZRA for this reverse-VAT / withholding agent.</BannerNote>
      {/* plain wrapper: a coloured first block would be merged into the page banner */}
      <div>
        <form
          className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-surface-alt px-4 py-3"
          onSubmit={(e) => {
            e.preventDefault()
            fetchDetails()
          }}
        >
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-text-muted">Last request date</span>
            <input type="text" maxLength={14} value={input} onChange={(e) => setInput(e.target.value)} placeholder="yyyyMMddHHmmss or YYYY-MM-DD" aria-describedby="zrpa-hint" className={`${CONTROL} w-56`} />
          </label>
          <button type="submit" disabled={isFetching} className="flex items-center gap-1.5 rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60">
            {isFetching ? <Loader2 size={14} className="animate-spin" /> : <RotateCw size={14} />} Fetch Details
          </button>
          <span id="zrpa-hint" className="pb-2 text-xs text-text-muted">
            Principals changed at ZRA since this date (e.g. 20231215000000). Empty = the ZRA_lastReqDt setting.
          </span>
        </form>
      </div>

      {error ? (
        isBackendUnavailable(error) ? (
          <BackendUnavailableInline feature={TITLE} />
        ) : (
          <>
            <div role="alert" className="rounded-lg border border-danger/40 bg-danger-bg/50 px-4 py-2.5 text-sm text-danger-fg">
              {error instanceof Error ? error.message : 'ZRA did not answer'}
            </div>
            <div className="rounded-xl border border-border bg-surface-alt px-5 py-6 text-center">
              <h3 className="font-semibold text-text!">Nothing to show</h3>
              <p className="mt-1 text-sm text-text-muted">Fix the request and fetch again.</p>
            </div>
          </>
        )
      ) : isLoading ? (
        <p role="status" className="rounded-xl border border-border bg-surface-alt px-5 py-6 text-sm text-text-muted">
          Asking ZRA…
        </p>
      ) : (
        <>
          {data?.zra && (
            <div role="status" className={`rounded-lg border px-4 py-2.5 text-sm text-text ${data.zra.ok ? 'border-info/30 bg-info-bg/40' : 'border-warning/40 bg-warning-bg/50'}`}>
              <b>{data.zra.code}</b> {data.zra.message}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label="Principals" value={items.length} />
            <Kpi label="Distinct TPINs" value={uniq(items, 'tpin').length} />
            <Kpi label="Tasks" value={uniq(items, 'task_cd').length} />
            <Kpi label="Without email" value={items.filter((r) => !r.email).length} warn />
          </div>
          {notice && <p className="text-sm text-danger">{notice}</p>}
          {badRange && <p className="rounded-lg border border-warning/40 bg-warning-bg/50 px-4 py-2.5 text-sm text-text">Date from cannot be later than date to.</p>}
          <DataTable
            mode="client"
            columns={tableColumns}
            rows={badRange ? [] : rows}
            initialQuery={{ per: 25 }}
            perPageOptions={[15, 25, 50, 100]}
            fetching={isFetching}
            searchPlaceholder="Search name, TPIN, TIN, email, account…"
            searchMatch={(r, q) => Object.values(r).join(' ').toLowerCase().includes(q.toLowerCase())}
            canClear={!!(task || from || to)}
            onClear={() => (setTask(''), setFrom(''), setTo(''))}
            emptyTitle={items.length ? 'No rows match the filters' : 'ZRA returned no rows'}
            emptyText={items.length ? 'Clear the filters.' : 'Try an earlier last request date.'}
            getRowId={(r, i) => `${r.id}-${i}`}
            filters={
              <div className="flex flex-wrap items-center gap-2">
                <select aria-label="Task" value={task} onChange={(e) => setTask(e.target.value)} className={CONTROL}>
                  <option value="">All tasks</option>
                  {uniq(items, 'task_cd').map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <input type="date" aria-label="Registered from" title="Registered from" value={from} onChange={(e) => setFrom(e.target.value)} className={CONTROL} />
                <input type="date" aria-label="Registered to" title="Registered to" value={to} onChange={(e) => setTo(e.target.value)} className={CONTROL} />
              </div>
            }
            actions={(['csv', 'pdf'] as const).map((f) => (
              <button key={f} type="button" onClick={() => void exportFile(f)} disabled={busy !== null} className={BTN}>
                {busy === f ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />} {f.toUpperCase()}
              </button>
            ))}
          />
        </>
      )}
      {open && <DetailsDialog title={open.name || open.tpin || 'Details'} columns={columns} row={open} onClose={() => setOpen(null)} />}
    </div>
  )
}
