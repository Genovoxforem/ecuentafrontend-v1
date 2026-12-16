import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, Download, Loader2, UploadCloud, X } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { BannerNote, InBanner } from '../../../shared/components/layout/bannerSlot'
import {
  DEBIT_NOTE_PER_PAGE,
  DEBIT_NOTE_SEGMENTS,
  downloadDebitNotes,
  useDebitNotes,
  useSyncDebitNotes,
  type BadgeTone,
  type DebitNoteQuery,
  type DebitNoteSort,
  type DebitNoteSyncResult,
} from '../debitNotes.data'

const TONE: Record<BadgeTone, string> = {
  info: 'bg-info-bg text-info-fg',
  success: 'bg-success-bg text-success-fg',
  danger: 'bg-danger-bg text-danger-fg',
  warning: 'bg-warning-bg text-warning-fg',
  neutral: 'bg-surface-hover text-text-muted',
}

const COLUMNS: { label: string; sort?: DebitNoteSort; right?: boolean }[] = [
  { label: 'Ref', sort: 'ref' },
  { label: 'Date', sort: 'date' },
  { label: 'Customer', sort: 'customer' },
  { label: 'Source Invoice' },
  { label: 'Reason' },
  { label: 'Amount TTC', sort: 'amount', right: true },
  { label: 'Status' },
  { label: 'ZRA Status' },
  { label: 'ZRA Message' },
]

const CONTROL = 'rounded-md border border-input-border bg-input-bg px-3 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'

// "Debit Notes" (custom/zra/debitnote_list.php, read through its own data call, see debitNotes.data.ts), laid out as the classic page is: the one-line description, the
// "Debit notes" count card, the All / Draft / Validated / Closed / Pending ZRA / Synced / Failed segments, rows per page, PDF and CSV, a search box with Clear, sortable
// columns, coloured badges and a pager. Tick debit notes and press "Sync selected to ZRA": that sends the ticked ids to the live ZRA gateway and answers per debit note
// (shown below and, after the refresh, in each row's ZRA Status / ZRA Message). Debit notes the gateway already accepted come back without a checkbox.
export function DebitNotesList() {
  const [query, setQuery] = useState<DebitNoteQuery>({ page: 1, per: 15, q: '', status: '', sort: 'date', dir: 'desc' })
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [outcome, setOutcome] = useState<DebitNoteSyncResult | null>(null)
  const [exporting, setExporting] = useState<'pdf' | 'csv' | null>(null)
  const [exportError, setExportError] = useState('')
  const { data, isLoading, isError, error, refetch, isFetching } = useDebitNotes(query)
  const sync = useSyncDebitNotes()
  const confirm = useConfirm()

  // the search box asks the page once typing pauses
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery((c) => (c.q === search ? c : { ...c, q: search, page: 1 }))
    }, 350)
    return () => clearTimeout(t)
  }, [search])

  const change = (patch: Partial<DebitNoteQuery>) => {
    setSelected(new Set())
    setQuery((c) => ({ ...c, ...patch, page: patch.page ?? 1 }))
  }
  const sortBy = (sort: DebitNoteSort) => change({ sort, dir: query.sort === sort && query.dir === 'desc' ? 'asc' : 'desc' })
  const clear = () => {
    setSearch('')
    setSelected(new Set())
    setQuery((c) => ({ ...c, q: '', status: '', page: 1 }))
  }

  const rows = data?.rows ?? []
  const selectableIds = rows.filter((r) => r.selectable).map((r) => r.id)
  const allTicked = selectableIds.length > 0 && selectableIds.every((id) => selected.has(id))
  const toggle = (id: string) =>
    setSelected((cur) => {
      const next = new Set(cur)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const send = async () => {
    if (selected.size === 0) return
    const ok = await confirm({
      title: 'Upload debit notes to ZRA?',
      message: `Send ${selected.size} debit note${selected.size === 1 ? '' : 's'} to the ZRA gateway now?`,
      warningTitle: 'This submits to the live ZRA gateway.',
      warningMessage: 'The gateway records what it accepts; it cannot be undone from here.',
      variant: 'default',
      confirmLabel: 'Upload to ZRA',
    })
    if (!ok) return
    setOutcome(null)
    sync.mutate([...selected], {
      onSuccess: (result) => {
        setOutcome(result)
        setSelected(new Set())
      },
    })
  }

  const exportFile = async (format: 'pdf' | 'csv') => {
    setExporting(format)
    setExportError('')
    try {
      await downloadDebitNotes(format, query)
    } catch (e) {
      setExportError(e instanceof Error ? e.message : 'Export failed')
    } finally {
      setExporting(null)
    }
  }

  const first = data && data.filtered > 0 ? (data.page - 1) * query.per + 1 : 0
  const last = data ? Math.min(data.filtered, (data.page - 1) * query.per + rows.length) : 0

  // data-no-stat-shrink: the count card is drawn as on the classic page (label above the number), not shrunk to a compact stat tile by the banner theme
  return (
    <div data-no-stat-shrink className="flex min-h-0 flex-1 flex-col gap-4">
      <BannerNote>Debit-note invoices with ZRA sync status — select rows to sync.</BannerNote>
      <InBanner>
        <button
          type="button"
          onClick={send}
          disabled={sync.isPending || selected.size === 0}
          className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
        >
          {sync.isPending ? <Loader2 size={14} className="animate-spin" /> : <UploadCloud size={14} />}
          {sync.isPending ? 'Syncing…' : `Sync selected to ZRA${selected.size ? ` (${selected.size})` : ''}`}
        </button>
      </InBanner>

      {outcome && (
        <div className={`rounded-lg border px-4 py-3 text-sm ${outcome.synced === outcome.total ? 'border-success/40 bg-success-bg/50 text-success-fg' : 'border-warning/40 bg-warning-bg/50 text-text'}`}>
          <p className="font-medium">
            Synced {outcome.synced} of {outcome.total} debit note(s)
          </p>
          {outcome.results
            .filter((r) => !r.ok)
            .map((r) => (
              <p key={r.id} className="mt-1">
                Debit note #{r.id}: {r.code ? `${r.code} — ` : ''}
                {r.message || 'Failed'}
              </p>
            ))}
        </div>
      )}
      {sync.isError && <div className="whitespace-pre-line rounded-lg border border-danger/40 bg-danger-bg/50 px-4 py-3 text-sm text-danger">{sync.error instanceof Error ? sync.error.message : 'The upload request failed.'}</div>}

      {/* the wrapper has no background or border of its own: a coloured first block would be merged into the page banner, which hides a line that repeats the page title */}
      <div>
        <section className="rounded-xl border border-border bg-surface-alt px-5 py-3">
          {/* one row: label, number and the synced line side by side; one element holds the label and the number so a lone "Debit notes" line is not taken for the page title and hidden by the banner */}
          <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <span className="text-xs font-bold uppercase tracking-wide text-text-muted">Debit notes</span>
            <span className="text-2xl font-bold leading-none text-text">{data ? data.totals.count.toLocaleString('en-US') : '–'}</span>
            <span className="text-xs text-text-muted">{data ? `${data.totals.synced.toLocaleString('en-US')} synced · ZMW ${data.totals.ttc}` : ''}</span>
          </p>
        </section>
      </div>

      <section className="rounded-xl border border-border bg-surface-alt">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div role="tablist" aria-label="Status" className="flex flex-wrap items-center gap-1 rounded-lg bg-surface p-1">
            {DEBIT_NOTE_SEGMENTS.map((s) => (
              <button
                key={s.value}
                type="button"
                role="tab"
                aria-selected={query.status === s.value}
                onClick={() => change({ status: s.value })}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${query.status === s.value ? 'bg-brand text-white' : 'text-text-muted hover:bg-surface-hover hover:text-text'}`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <select aria-label="Rows per page" value={query.per} onChange={(e) => change({ per: Number(e.target.value) })} className={CONTROL}>
              {DEBIT_NOTE_PER_PAGE.map((n) => (
                <option key={n} value={n}>
                  {n} / page
                </option>
              ))}
            </select>
            {(['pdf', 'csv'] as const).map((f) => (
              <button key={f} type="button" onClick={() => void exportFile(f)} disabled={exporting !== null} className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover disabled:opacity-60">
                {exporting === f ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />} {f.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search ref, customer, source, ZRA message" aria-label="Search" className={`${CONTROL} min-w-0 flex-1`} />
          <button type="button" onClick={clear} title="Clear all filters" className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover">
            <X size={13} /> Clear
          </button>
        </div>
        {exportError && <p className="px-4 pt-3 text-sm text-danger">{exportError}</p>}

        {isLoading && <p className="px-4 py-6 text-sm text-text-muted">Loading debit notes…</p>}
        {isError && (
          <div className="px-4 py-6 text-sm text-danger">
            {error instanceof Error ? error.message : 'Could not load the debit notes.'}{' '}
            <button type="button" onClick={() => void refetch()} className="font-medium underline">
              Retry
            </button>
          </div>
        )}
        {data && rows.length === 0 && (
          <div className="px-4 py-10 text-center">
            <p className="font-semibold text-text">No debit notes</p>
            <p className="mt-1 text-sm text-text-muted">Debit notes created on invoices appear here.</p>
          </div>
        )}
        {data && rows.length > 0 && (
          <div className={`overflow-x-auto transition-opacity ${isFetching ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-xs font-bold uppercase tracking-wide text-text-muted">
                  <th className="w-8 px-4 py-3 text-left">
                    <input type="checkbox" aria-label="Select all" checked={allTicked} disabled={selectableIds.length === 0} onChange={() => setSelected(allTicked ? new Set() : new Set(selectableIds))} />
                  </th>
                  {COLUMNS.map((c) => (
                    <th key={c.label} className={`px-3 py-3 ${c.right ? 'text-right' : 'text-left'}`} aria-sort={c.sort && query.sort === c.sort ? (query.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                      {c.sort ? (
                        <button type="button" onClick={() => sortBy(c.sort!)} className="inline-flex items-center gap-1 font-bold uppercase tracking-wide hover:text-text">
                          {c.label}
                          {query.sort === c.sort && (query.dir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                        </button>
                      ) : (
                        c.label
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-border last:border-b-0">
                    <td className="px-4 py-3">{r.selectable && <input type="checkbox" aria-label={`Select ${r.ref}`} checked={selected.has(r.id)} onChange={() => toggle(r.id)} />}</td>
                    <td className="px-3 py-3 font-medium">
                      {r.invoiceId ? (
                        <Link to={ROUTES.invoiceDetail.replace(':id', r.invoiceId)} className="text-brand hover:underline">
                          {r.ref}
                        </Link>
                      ) : (
                        r.ref
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-text">{r.date}</td>
                    <td className="px-3 py-3 text-text">{r.customer}</td>
                    <td className="px-3 py-3 text-text">{r.source}</td>
                    <td className="px-3 py-3 text-xs text-text">{r.reason}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-text">{r.amount}</td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE[r.status.tone]}`}>{r.status.text}</span>
                    </td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE[r.zra.tone]}`}>{r.zra.text}</span>
                    </td>
                    <td className="w-80 max-w-80 px-3 py-3 text-xs text-text-muted">
                      <div className="max-w-80 whitespace-normal break-words">{r.message}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {data && (
        <div className="blue-density-pagination sticky -bottom-6 z-10 mt-auto -mx-6 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-white px-6 py-2 text-sm text-text-muted dark:bg-gray-950">
          <span>{data.filtered === 0 ? '0 of 0' : `${first}–${last} of ${data.filtered}`}</span>
          <div className="flex items-center gap-2">
            <button type="button" disabled={data.page <= 1} onClick={() => change({ page: data.page - 1 })} className="rounded-md border border-border px-3 py-1 hover:bg-surface-hover disabled:opacity-50">
              ‹ Prev
            </button>
            <span>
              Page {data.page} / {data.pages}
            </span>
            <button type="button" disabled={data.page >= data.pages} onClick={() => change({ page: data.page + 1 })} className="rounded-md border border-border px-3 py-1 hover:bg-surface-hover disabled:opacity-50">
              Next ›
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
