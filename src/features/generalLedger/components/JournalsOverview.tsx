import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight, FileText, List, Loader2, Pencil, Plus, RotateCcw, Search, SlidersHorizontal, AlignLeft, Rows3, Trash2, FileSpreadsheet } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { SearchableSelect } from '../../../shared/components/forms/SearchableSelect'
import { InBanner } from '../../../shared/components/layout/bannerSlot'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { resolveLegacyRoute } from '../../../shared/legacyRoute'
import { ROUTES } from '../../../routes'
import { useDeleteTransaction } from '../journalsList.queries'
import { emptyFilters, MORE_KEYS, OL_LIMITS, OL_SORTS, operationsCsv, useLedgerAccounts, useLedgerJournals, useOperations, type OlFilters, type OlQuery } from '../operationsLedger.data'

// General Ledger > Journals = the redesigned live "Operations - Ledger" (accountancy/bookkeeping/list.php, newecuenta 29 Dec 2026): View flat
// list / Group by general ledger account / Group by subledger account / CSV / New transaction; Debit, Credit, Lines and Closing balance cards;
// Start / End date, ‹ Year › stepper, Accounting account, Journal, Subledger account, Accounting Doc., Search, More filters, Reset; Sort / order /
// Rows with "N lines · N shown · Fiscal year locked" and the ‹ page › pager; 14 columns with Edit / Delete. Data: operationsLedger.data.ts.

const n2 = (v: number) => v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const drcr = (v: number) => `${n2(Math.abs(v))} ${v >= 0 ? 'Dr' : 'Cr'}`
// live doc_date_label / date_export_label: 10/16/2026
const usDate = (iso: string) => (iso ? `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}` : '')
const CONTROL = 'h-9 rounded-md border border-input-border bg-input-bg px-2.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'
const MINI = 'h-8 rounded-md border border-input-border bg-input-bg px-2 text-sm text-text focus:outline-none'
const BTN = 'inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-sm font-medium text-text hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50'
const TOOL = 'inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 text-xs font-medium text-text hover:bg-surface-hover'
const PRIMARY = 'inline-flex h-9 items-center gap-1.5 rounded-md bg-brand px-3 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60'
const TH = 'px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-text-faint whitespace-nowrap'
const THIS_YEAR = new Date().getFullYear()
// live: sortable headers (lines stay ordered by account first)
const SORTABLE: Record<string, string> = {
  'Num. transaction': 't.piece_num',
  Journal: 't.code_journal',
  Date: 't.doc_date',
  'Accounting Doc.': 't.doc_ref',
  Label: 't.label_operation',
  Currency: 't.currency_code',
  Debit: 't.debit',
  Credit: 't.credit',
  'Lettering code': 't.lettering_code',
  'Date export': 't.date_export',
}
const HEADERS = ['Num. transaction', 'Journal', 'Date', 'Accounting Doc.', 'Accounting account', 'Subledger account', 'Label', 'Currency', 'Converted amount', 'Debit', 'Credit', 'Lettering code', 'Date export']
const NUM = new Set(['Converted amount', 'Debit', 'Credit'])

function Kpi({ label, value, note, ok }: { label: string; value: string; note: string; ok?: boolean }) {
  return (
    <div className={`rounded-xl border px-4 py-3 ${ok ? 'border-success/40 bg-success-bg/40' : 'border-border bg-surface'}`}>
      <span className="block text-xs font-bold uppercase tracking-wide text-text-muted">{label}</span>
      <span className={`mt-1 block text-xl font-bold ${ok ? 'text-success-fg' : 'text-text'}`}>{value}</span>
      <span className="mt-0.5 block text-xs text-text-muted">{note}</span>
    </div>
  )
}

export function JournalsOverview() {
  const [year, setYear] = useState(THIS_YEAR)
  const [draft, setDraft] = useState<OlFilters>(() => emptyFilters())
  const [query, setQuery] = useState<OlQuery>(() => ({ filters: emptyFilters(), sortfield: 't.doc_date', sortorder: 'ASC', limit: 50, page: 1 }))
  const [more, setMore] = useState(false)
  const [notice, setNotice] = useState('')
  const [csvBusy, setCsvBusy] = useState('')
  const list = useOperations(query)
  const accounts = useLedgerAccounts()
  const journals = useLedgerJournals()
  const remove = useDeleteTransaction()
  const confirm = useConfirm()
  const d = list.data
  const accountOptions = accounts.data ?? []
  const journalOptions = (journals.data ?? []).map((j) => ({ value: j.code, label: `${j.code} — ${j.label}` }))
  const moreCount = MORE_KEYS.filter((k) => draft[k] !== '').length + (draft.search_not_reconciled ? 1 : 0)

  const run = (next: Partial<OlQuery>) => {
    setNotice('')
    setQuery((q) => ({ ...q, page: 1, ...next }))
  }
  const search = () => run({ filters: draft })
  const set = <K extends keyof OlFilters>(key: K, value: OlFilters[K]) => setDraft((f) => ({ ...f, [key]: value }))
  const applyYear = (y: number) => {
    setYear(y)
    const next = { ...draft, search_date_start: `${y}-01-01`, search_date_end: `${y}-12-31` }
    setDraft(next)
    run({ filters: next })
  }
  const reset = () => {
    setYear(THIS_YEAR)
    const empty = emptyFilters()
    setDraft(empty)
    run({ filters: empty, sortfield: 't.doc_date', sortorder: 'ASC', limit: 50 })
  }
  const sortBy = (key: string) => run({ sortfield: key, sortorder: query.sortfield === key && query.sortorder === 'ASC' ? 'DESC' : 'ASC' })

  async function exportCsv() {
    setCsvBusy('Exporting…')
    try {
      const csv = await operationsCsv(query)
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
      const f = query.filters
      a.download = `journal-entries${f.search_date_start ? `-${f.search_date_start}` : ''}${f.search_date_end ? `_${f.search_date_end}` : ''}.csv`
      document.body.appendChild(a)
      a.click()
      setTimeout(() => {
        URL.revokeObjectURL(a.href)
        a.remove()
      }, 1000)
      setCsvBusy(`${csv.split('\r\n').length - 1} lines exported`)
    } catch (e) {
      setCsvBusy(`Export failed: ${e instanceof Error ? e.message : ''}`)
    }
  }
  async function del(piece: string) {
    const ok = await confirm({ title: 'Delete transaction?', message: `Delete transaction ${piece} with all of its lines from the accounting books?` })
    if (ok) remove.mutate(piece, { onSuccess: () => setNotice(`Transaction ${piece} deleted.`) })
  }

  const stateText = list.isFetching && !d ? 'Loading…' : d ? `${d.total} lines · ${d.lines.length} shown${d.yearLocked ? ' · Fiscal year locked' : ''}` : ''
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <InBanner>
        <span className="flex flex-wrap items-center gap-1.5">
          <span aria-current="page" aria-disabled="true" className={`${TOOL} cursor-default opacity-50`}>
            <List size={13} /> View flat list
          </span>
          <Link to={ROUTES.ledgerByAccount} className={TOOL}>
            <Rows3 size={13} /> Group by general ledger account
          </Link>
          <Link to={ROUTES.ledgerSubledger} className={TOOL}>
            <AlignLeft size={13} /> Group by subledger account
          </Link>
          <button type="button" className={TOOL} title="Export all filtered lines (all pages) to CSV" disabled={csvBusy === 'Exporting…'} onClick={() => void exportCsv()}>
            <FileSpreadsheet size={13} /> CSV
          </button>
          <Link to={ROUTES.ledgerCreate} className="inline-flex h-8 items-center gap-1.5 rounded-md bg-brand px-2.5 text-xs font-medium text-white hover:bg-brand-hover">
            <Plus size={13} /> New transaction
          </Link>
        </span>
      </InBanner>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4" aria-live="polite">
        <Kpi label="Debit" value={d ? n2(d.totals.debit) : '—'} note="Period, all pages" />
        <Kpi label="Credit" value={d ? n2(d.totals.credit) : '—'} note="Period, all pages" />
        <Kpi label="Lines" value={d ? d.total.toLocaleString() : '—'} note={`Period movement ${d ? drcr(d.totals.balance) : '—'}`} />
        <Kpi label="Closing balance" value="—" note="Opening balance not available from the API" ok />
      </div>

      <Card className="!h-auto flex min-h-0 flex-1 flex-col !p-0">
        <form
          role="search"
          className="flex flex-wrap items-center gap-2 border-b border-border p-3"
          onSubmit={(e) => {
            e.preventDefault()
            search()
          }}
        >
          <input type={draft.search_date_start ? 'date' : 'text'} onFocus={(e) => (e.currentTarget.type = 'date')} onBlur={(e) => !e.currentTarget.value && (e.currentTarget.type = 'text')} placeholder="Start date" aria-label="Start date" title="Start date" className={`${CONTROL} w-36`} value={draft.search_date_start} onChange={(e) => set('search_date_start', e.target.value)} />
          <input type={draft.search_date_end ? 'date' : 'text'} onFocus={(e) => (e.currentTarget.type = 'date')} onBlur={(e) => !e.currentTarget.value && (e.currentTarget.type = 'text')} placeholder="End date" aria-label="End date" title="End date" className={`${CONTROL} w-36`} value={draft.search_date_end} onChange={(e) => set('search_date_end', e.target.value)} />
          <span className="inline-flex items-center gap-1" role="group" aria-label="Year">
            <button type="button" aria-label="Previous" className="grid h-9 w-8 place-items-center rounded-md hover:bg-surface-hover" onClick={() => applyYear(year - 1)}>
              <ChevronLeft size={16} />
            </button>
            <span className="text-sm font-semibold text-text">Year {year}</span>
            <button type="button" aria-label="Next" className="grid h-9 w-8 place-items-center rounded-md hover:bg-surface-hover" onClick={() => applyYear(year + 1)}>
              <ChevronRight size={16} />
            </button>
          </span>
          <div className="w-52">
            <SearchableSelect ariaLabel="Accounting account" value={draft.search_accountancy_code_start} onChange={(v) => set('search_accountancy_code_start', v)} options={accountOptions} placeholder="Accounting account" panelMinWidth={300} />
          </div>
          <div className="w-52">
            <SearchableSelect ariaLabel="Journal" value={draft.search_ledger_code} onChange={(v) => set('search_ledger_code', v)} options={journalOptions} placeholder="Journal" panelMinWidth={300} />
          </div>
          <input className={`${CONTROL} w-36`} placeholder="Subledger account" aria-label="Subledger account" value={draft.search_subledger_account} onChange={(e) => set('search_subledger_account', e.target.value)} />
          <input className={`${CONTROL} w-36`} placeholder="Accounting Doc." aria-label="Accounting Doc." value={draft.search_doc_ref} onChange={(e) => set('search_doc_ref', e.target.value)} />
          <button type="submit" className={PRIMARY}>
            <Search size={14} /> Search
          </button>
          <button type="button" className={BTN} aria-expanded={more} onClick={() => setMore(!more)}>
            <SlidersHorizontal size={14} /> More filters {moreCount > 0 && <span className="rounded-full bg-info-bg px-1.5 text-xs font-semibold text-info-fg">{moreCount}</span>}
          </button>
          <button type="button" className="inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium text-text hover:bg-surface-hover" title="Reset" onClick={reset}>
            <RotateCcw size={14} /> Reset
          </button>
          {more && (
            <div className="grid w-full grid-cols-2 gap-3 pt-2 md:grid-cols-3 xl:grid-cols-5">
              <label className="flex items-center gap-2 text-sm text-text">
                <input type="checkbox" checked={draft.search_not_reconciled} onChange={(e) => set('search_not_reconciled', e.target.checked)} /> Not reconciled
              </label>
              <div className="flex flex-col gap-1 text-xs font-medium text-text-muted">
                Account to
                <SearchableSelect ariaLabel="Account to" value={draft.search_accountancy_code_end} onChange={(v) => set('search_accountancy_code_end', v)} options={accountOptions} placeholder="" panelMinWidth={300} />
              </div>
              {(
                [
                  ['search_label_operation', 'Label', 'text'],
                  ['search_mvt_num', 'Num. transaction', 'number'],
                ] as const
              ).map(([k, label, type]) => (
                <div key={k} className="flex flex-col gap-1 text-xs font-medium text-text-muted">
                  {label}
                  <input type={type} min={type === 'number' ? 1 : undefined} aria-label={label} className={CONTROL} value={draft[k]} onChange={(e) => set(k, e.target.value)} />
                </div>
              ))}
              <div className="flex flex-col gap-1 text-xs font-medium text-text-muted">
                Direction
                <select aria-label="Direction" className={CONTROL} value={draft.search_direction} onChange={(e) => set('search_direction', e.target.value)}>
                  <option value="" />
                  <option value="D">Debit</option>
                  <option value="C">Credit</option>
                </select>
              </div>
              {(
                [
                  ['search_debit', 'Debit', 'text'],
                  ['search_credit', 'Credit', 'text'],
                  ['search_lettering_code', 'Lettering code', 'text'],
                  ['search_date_export_start', 'Exported from', 'date'],
                  ['search_date_export_end', 'Exported to', 'date'],
                ] as const
              ).map(([k, label, type]) => (
                <div key={k} className="flex flex-col gap-1 text-xs font-medium text-text-muted">
                  {label}
                  <input type={type} aria-label={label} inputMode={type === 'text' && k !== 'search_lettering_code' ? 'decimal' : undefined} className={CONTROL} value={draft[k]} onChange={(e) => set(k, e.target.value)} />
                </div>
              ))}
            </div>
          )}
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2 text-sm">
          <span className="flex flex-wrap items-center gap-2 text-text-muted">
            <label className="inline-flex items-center gap-1.5">
              Sort
              <select className={MINI} value={query.sortfield} onChange={(e) => run({ sortfield: e.target.value })}>
                {[...OL_SORTS, ...(OL_SORTS.some((s) => s.value === query.sortfield) ? [] : [{ value: query.sortfield, label: Object.keys(SORTABLE).find((k) => SORTABLE[k] === query.sortfield) ?? query.sortfield }])].map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <select aria-label="Sort order" className={MINI} value={query.sortorder} onChange={(e) => run({ sortorder: e.target.value as 'ASC' | 'DESC' })}>
              <option value="ASC">ASC</option>
              <option value="DESC">DESC</option>
            </select>
            <label className="inline-flex items-center gap-1.5">
              Rows
              <select className={MINI} value={query.limit} onChange={(e) => run({ limit: Number(e.target.value) })}>
                {OL_LIMITS.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <span role="status">{csvBusy && csvBusy !== 'Exporting…' ? csvBusy : csvBusy || stateText}</span>
          </span>
          <span className="flex items-center gap-2">
            <button type="button" aria-label="Previous page" className="grid h-8 w-8 place-items-center rounded-md border border-border disabled:opacity-40" disabled={!d || d.page <= 1} onClick={() => setQuery((q) => ({ ...q, page: q.page - 1 }))}>
              <ChevronLeft size={15} />
            </button>
            <span className="min-w-12 text-center text-text">{d ? `${d.page} / ${Math.max(1, d.pages)}` : '1'}</span>
            <button type="button" aria-label="Next page" className="grid h-8 w-8 place-items-center rounded-md border border-border disabled:opacity-40" disabled={!d || d.page >= d.pages} onClick={() => setQuery((q) => ({ ...q, page: q.page + 1 }))}>
              <ChevronRight size={15} />
            </button>
          </span>
        </div>

        {notice && <p className="mx-3 mt-3 rounded-lg border border-success/40 bg-success-bg/50 px-4 py-2 text-sm text-success-fg">{notice}</p>}
        {remove.isError && (
          <p role="alert" className="mx-3 mt-3 rounded-lg border border-danger/40 bg-danger-bg/50 px-4 py-2 text-sm text-danger">
            {remove.error instanceof Error ? remove.error.message : 'The request was refused.'}
          </p>
        )}

        <div className={`min-h-0 flex-1 overflow-auto ${list.isFetching && d ? 'opacity-60' : ''}`} data-no-autopage>
          <table data-no-sort aria-label="Operations - Ledger" className="w-full text-sm">
            <thead className="sticky top-0 z-[1] bg-surface-alt">
              <tr className="border-b border-border">
                {HEADERS.map((h) => {
                  const key = SORTABLE[h]
                  const on = key && query.sortfield === key
                  return (
                    <th
                      key={h}
                      className={`${TH} ${NUM.has(h) ? 'text-right' : ''} ${key ? 'cursor-pointer select-none hover:text-text' : ''}`}
                      aria-sort={key ? (on ? (query.sortorder === 'DESC' ? 'descending' : 'ascending') : 'none') : undefined}
                      title={key ? 'Sort (lines stay ordered by account first)' : undefined}
                      tabIndex={key ? 0 : undefined}
                      onClick={key ? () => sortBy(key) : undefined}
                      onKeyDown={key ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), sortBy(key)) : undefined}
                    >
                      {h}
                      {on ? (query.sortorder === 'DESC' ? ' ▼' : ' ▲') : ''}
                    </th>
                  )
                })}
                <th className={TH}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.isLoading ? (
                <tr>
                  <td colSpan={14} className="py-10 text-center text-text-faint">
                    <Loader2 size={18} className="mr-2 inline animate-spin" /> Loading…
                  </td>
                </tr>
              ) : list.error ? (
                <tr>
                  <td colSpan={14} className="p-3">
                    <p role="alert" className="rounded-lg border border-danger/40 bg-danger-bg px-4 py-2.5 text-sm text-danger-fg">
                      {list.error instanceof Error ? list.error.message : 'Could not load the lines.'}{' '}
                      <button type="button" className="font-semibold underline" onClick={() => void list.refetch()}>
                        Retry
                      </button>
                    </p>
                  </td>
                </tr>
              ) : !d?.lines.length ? (
                <tr>
                  <td colSpan={14} className="py-10 text-center">
                    <p className="text-base font-semibold text-text">No record found</p>
                    <p className="mt-1 text-sm text-text-muted">Change the period or clear filters.</p>
                  </td>
                </tr>
              ) : (
                d.lines.map((l) => {
                  const docTo = resolveLegacyRoute(l.docUrl)
                  return (
                    <tr key={l.id} className="border-b border-border/60 text-text hover:bg-surface-hover">
                      <td className="px-3 py-1.5">
                        <Link className="text-brand hover:underline" to={ROUTES.ledgerPieceDetail.replace(':pieceNum', l.piece)}>
                          {l.piece}
                        </Link>
                      </td>
                      <td className="px-3 py-1.5 font-semibold">{l.journal}</td>
                      <td className="px-3 py-1.5 whitespace-nowrap">{usDate(l.date)}</td>
                      <td className="max-w-56 truncate px-3 py-1.5" title={l.docRef}>
                        {docTo ? (
                          <Link className="inline-flex items-center gap-1 text-brand hover:underline" to={docTo}>
                            <FileText size={12} className="text-text-faint" /> {l.docRef}
                          </Link>
                        ) : (
                          l.docRef
                        )}
                      </td>
                      <td className="px-3 py-1.5 font-mono whitespace-nowrap">{l.account}</td>
                      <td className="px-3 py-1.5 font-mono whitespace-nowrap">{l.subledger}</td>
                      <td className="max-w-72 truncate px-3 py-1.5" title={l.label}>
                        {l.label}
                      </td>
                      <td className="px-3 py-1.5">{l.currency}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums whitespace-nowrap">
                        {l.converted ? n2(Math.abs(l.converted)) : '0.00'}{' '}
                        <span className="text-xs text-text-faint" title="Exchange rate">
                          @{n2(l.rate)}
                        </span>
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{l.debit ? n2(l.debit) : <span className="text-text-faint">0.00</span>}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{l.credit ? n2(l.credit) : <span className="text-text-faint">0.00</span>}</td>
                      <td className="px-3 py-1.5">{l.lettering}</td>
                      <td className="px-3 py-1.5 whitespace-nowrap">{usDate(l.exported)}</td>
                      <td className="px-3 py-1.5 whitespace-nowrap">
                        {l.canEdit && (
                          <Link title="Edit" aria-label="Edit" className="inline-grid h-7 w-7 place-items-center rounded-md text-text-muted hover:bg-surface-hover hover:text-text" to={ROUTES.ledgerPieceDetail.replace(':pieceNum', l.piece)}>
                            <Pencil size={13} />
                          </Link>
                        )}
                        {l.canDelete && (
                          <button type="button" title="Delete" aria-label="Delete" disabled={remove.isPending} className="inline-grid h-7 w-7 place-items-center rounded-md text-danger hover:bg-danger-bg" onClick={() => void del(l.piece)}>
                            <Trash2 size={13} />
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
