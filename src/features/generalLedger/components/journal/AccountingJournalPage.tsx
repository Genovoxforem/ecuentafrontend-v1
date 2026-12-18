import { Fragment, useMemo, useState, type ComponentType } from 'react'
import { ChevronDown, ChevronRight, Download, Loader2 } from 'lucide-react'
import { Card } from '../../../../shared/components/dashboard/DashboardKit'
import { ListKpiCard, ListKpiRow } from '../../../../shared/components/ListKpiCard'
import { useConfirm } from '../../../../shared/components/ConfirmDialog'
import { usDateFromIso } from '../../../../utils/dates'
import { LegacyErrorCard } from '../../../products/components/LegacyReportStates'
import { downloadJournalCsv, useJournalDocuments, useWriteBookkeeping, type JournalConfig } from '../../accountingJournal.queries'
import { mapJournal, type FapiJournalDocument } from '../../accountingJournalFapi'
import { journalPeriods } from '../../journalPeriods.data'
import { WorkspaceTabs } from './WorkspaceTabs'

const money = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const CONTROL = 'rounded-md border border-input-border bg-input-bg px-2 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'
const BTN = 'inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50'
const TH = 'px-3 py-2 text-xs font-semibold uppercase tracking-wide text-text-faint'
const NUM = 'px-3 py-1.5 text-right tabular-nums whitespace-nowrap'

const chip = (on: boolean) => `rounded-md px-3 py-1.5 text-sm font-medium ${on ? 'bg-brand text-white' : 'text-text-muted hover:bg-surface-hover hover:text-text'}`
const debitOf = (d: FapiJournalDocument) => (d.lines ?? []).reduce((s, l) => s + l.debit, 0)
const creditOf = (d: FapiJournalDocument) => (d.lines ?? []).reduce((s, l) => s + l.credit, 0)
const isReady = (d: FapiJournalDocument) => d.status === 'ready' && Math.abs(debitOf(d) - creditOf(d)) < 0.005

// The live Accounting Workspace journal page (sales, purchases, expense reports, bank) on accountancy/fapi/journals.php: pick a period and
// whether the documents are already in the ledger, check them, and transfer them.
export function AccountingJournalPage({ config, icon: Icon }: { config: JournalConfig; icon: ComponentType<{ size?: number; className?: string }> }) {
  const periods = useMemo(() => journalPeriods(), [])
  const [range, setRange] = useState({ start: periods[0].start, end: periods[0].end })
  const [ledger, setLedger] = useState<'notyet' | 'already' | 'all'>('notyet')
  const [view, setView] = useState<'all' | 'ready' | 'problems'>('all')
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<Set<number>>(() => new Set())
  const [actionError, setActionError] = useState('')
  const { data, isError, error, refetch, isFetching } = useJournalDocuments(config, range.start, range.end, ledger)
  const write = useWriteBookkeeping(config)
  const confirm = useConfirm()

  const documents = useMemo(() => data?.documents ?? [], [data])
  const ready = useMemo(() => documents.filter(isReady), [documents])
  const q = search.trim().toLowerCase()
  const shown = documents.filter((d) => {
    if (view === 'ready' && !isReady(d)) return false
    if (view === 'problems' && isReady(d)) return false
    return !q || [d.ref, ...(d.lines ?? []).flatMap((l) => [l.account, l.account_label, l.label_operation])].some((v) => String(v).toLowerCase().includes(q))
  })
  const debit = shown.reduce((s, d) => s + debitOf(d), 0)
  const credit = shown.reduce((s, d) => s + creditOf(d), 0)
  const totals = data?.totals

  function toggle(id: number) {
    const next = new Set(open)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setOpen(next)
  }

  function exportCsv() {
    if (data) void downloadJournalCsv(config, mapJournal({ ...data, documents: shown }, config.key === 'finance'))
  }

  async function transfer() {
    setActionError('')
    const ok = await confirm({
      title: 'Transfer to ledger?',
      message: `Write ${ready.length} ready document(s) of ${range.start} → ${range.end} into the general ledger?`,
      warningTitle: 'This action cannot be undone from this screen.',
      warningMessage: 'Transferred documents move to "In ledger".',
      variant: 'default',
      confirmLabel: 'Transfer',
    })
    if (!ok) return
    try {
      await write.mutateAsync({ filters: { dateStart: usDateFromIso(range.start), dateEnd: usDateFromIso(range.end), inBookkeeping: 'notyet' } })
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'The transfer failed.')
    }
  }

  return (
    <div className="space-y-4">
      <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
        <Icon size={20} className="text-brand" /> Accounting Workspace
      </h2>
      <WorkspaceTabs />

      <Card className="!h-auto">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {periods.map((p) => (
              <button key={p.key} type="button" className={chip(range.start === p.start && range.end === p.end)} onClick={() => setRange({ start: p.start, end: p.end })}>
                {p.label}
              </button>
            ))}
            <input type="date" aria-label="From" className={CONTROL} value={range.start} onChange={(e) => e.target.value && setRange((r) => ({ ...r, start: e.target.value }))} />
            <span className="text-text-faint">→</span>
            <input type="date" aria-label="To" className={CONTROL} value={range.end} onChange={(e) => e.target.value && setRange((r) => ({ ...r, end: e.target.value }))} />
          </div>
          <div className="flex gap-1">
            {(
              [
                ['notyet', 'Not in ledger'],
                ['already', 'In ledger'],
                ['all', 'All'],
              ] as const
            ).map(([key, label]) => (
              <button key={key} type="button" className={chip(ledger === key)} onClick={() => setLedger(key)}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {isError ? (
        <LegacyErrorCard title="Couldn't load the journal" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />
      ) : (
        <>
          <ListKpiRow count={4}>
            <ListKpiCard
              label={data ? `${data.journal.code} · ${data.journal.label}` : 'Journal'}
              value={totals ? String(totals.documents) : '—'}
              caption={`document(s) · ${range.start} – ${range.end}`}
            />
            <ListKpiCard label="Ready to transfer" value={data ? String(ready.length) : '—'} caption="balanced, all accounts set" tone="ok" />
            <ListKpiCard label="Need attention" value={data ? String(documents.length - ready.length) : '—'} caption="unbound or unbalanced" tone={documents.length > ready.length ? 'warn' : undefined} />
            <ListKpiCard
              label="Debit / Credit"
              value={totals ? money(totals.debit) : '—'}
              caption={totals ? `${money(totals.credit)} · ${Math.abs(totals.debit - totals.credit) < 0.005 ? 'balanced' : 'not balanced'}` : ''}
            />
          </ListKpiRow>

          <Card className="!h-auto">
            <div className="flex flex-wrap items-center gap-2 pb-3">
              <input type="search" aria-label="Search ref, label, account" placeholder="Search ref, label, account…" className={`${CONTROL} min-w-56`} value={search} onChange={(e) => setSearch(e.target.value)} />
              <div className="flex gap-1">
                {(
                  [
                    ['all', 'All'],
                    ['ready', 'Ready'],
                    ['problems', 'Problems'],
                  ] as const
                ).map(([key, label]) => (
                  <button key={key} type="button" className={chip(view === key)} onClick={() => setView(key)}>
                    {label}
                  </button>
                ))}
              </div>
              <span className="ml-auto" />
              <button type="button" className={BTN} disabled={!shown.length} onClick={() => setOpen(open.size ? new Set() : new Set(shown.map((d) => d.doc_id)))}>
                {open.size ? 'Collapse all' : 'Expand all'}
              </button>
              <button type="button" className={BTN} disabled={!shown.length} onClick={exportCsv}>
                <Download size={14} /> CSV
              </button>
              <button
                type="button"
                className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60"
                disabled={write.isPending || ledger !== 'notyet' || !ready.length}
                onClick={() => void transfer()}
              >
                {write.isPending && <Loader2 size={14} className="animate-spin" />} Transfer {ledger === 'notyet' ? ready.length : 0} to ledger
              </button>
            </div>
            {actionError && <p role="alert" className="whitespace-pre-line pb-2 text-sm text-danger">{actionError}</p>}

            {!data ? (
              <p className="flex items-center justify-center gap-2 py-8 text-sm text-text-faint">
                <Loader2 size={16} className="animate-spin" /> Loading journal…
              </p>
            ) : shown.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-sm font-semibold text-text!">{!documents.length && ledger === 'notyet' ? 'Nothing left to transfer' : 'No documents'}</p>
                <p className="text-sm text-text-faint">
                  {!documents.length && ledger === 'notyet' ? 'Every document of this period is already in the ledger.' : 'Nothing matches this period and filter.'}
                </p>
              </div>
            ) : (
              <div className={`overflow-x-auto ${isFetching ? 'opacity-60' : ''}`} data-no-autopage>
                <table data-no-sort className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className={`${TH} text-left`}>Date</th>
                      <th className={`${TH} text-left`}>Document</th>
                      <th className={`${TH} text-left`}>Status</th>
                      <th className={`${TH} text-right`}>Debit</th>
                      <th className={`${TH} text-right`}>Credit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((d) => (
                      <Fragment key={d.doc_id}>
                        <tr className="border-b border-border/60 text-text hover:bg-surface-hover">
                          <td className="px-3 py-1.5 whitespace-nowrap">{d.date}</td>
                          <td className="px-3 py-1.5">
                            <button type="button" aria-expanded={open.has(d.doc_id)} className="inline-flex items-center gap-1 text-left" onClick={() => toggle(d.doc_id)}>
                              {open.has(d.doc_id) ? <ChevronDown size={14} /> : <ChevronRight size={14} />} {d.ref}
                            </button>
                          </td>
                          <td className="px-3 py-1.5">
                            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${isReady(d) ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger'}`}>{isReady(d) ? 'Ready' : 'Problem'}</span>
                          </td>
                          <td className={NUM}>{money(debitOf(d))}</td>
                          <td className={NUM}>{money(creditOf(d))}</td>
                        </tr>
                        {open.has(d.doc_id) &&
                          (d.lines ?? []).map((l, i) => (
                            <tr key={i} className="border-b border-border/40 text-text-muted">
                              <td />
                              <td className="px-3 py-1 pl-9" colSpan={2}>
                                <span className="font-mono">{l.account}</span> {l.account_label}
                                {l.subledger_account && <span className="text-text-faint"> ({l.subledger_account})</span>}
                                <span className="text-text-faint"> · {l.label_operation}</span>
                              </td>
                              <td className={NUM}>{l.debit ? money(l.debit) : ''}</td>
                              <td className={NUM}>{l.credit ? money(l.credit) : ''}</td>
                            </tr>
                          ))}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="pt-2 text-right text-sm text-text-muted">
              {shown.length} shown · <b className="text-text!">Debit {money(debit)}</b> · <b className="text-text!">Credit {money(credit)}</b>
            </p>
          </Card>
        </>
      )}
    </div>
  )
}
