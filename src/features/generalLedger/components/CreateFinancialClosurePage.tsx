import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight, ExternalLink, FileCheck, Loader2 } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { LegacyLoadingCard, LegacyErrorCard } from '../../products/components/LegacyReportStates'
import { ListKpiCard, ListKpiRow } from '../../../shared/components/ListKpiCard'
import { BannerNote, InBanner } from '../../../shared/components/layout/bannerSlot'
import { useClosureLedger, type Sum } from '../closureLedger.data'
import {
  useFinancialClosureForm,
  useSubmitFinancialClosure,
  type FinancialClosureAction,
  type FinancialClosureForm,
  type FinancialClosureMonth,
} from '../financialClosure.queries'
import { toIso, toUs } from '../../../utils/dates'
import { downloadClosureDocument, useClosureDocuments, useUploadClosureDocuments } from '../financialClosureDocuments.queries'

const inputCls = 'h-9 w-full px-3 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30'

const todayUs = () => {
  const d = new Date()
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}/${d.getFullYear()}`
}

// Where each pending line's "Click to bind / journal" goes — the app's own page for it.
const PENDING_ROUTE: Record<string, string> = {
  'customer invoice binding': ROUTES.ledgerCustomerBindingIndex,
  'vendor invoice binding': ROUTES.ledgerVendorBindingIndex,
  'expence report binding': ROUTES.ledgerExpenseReportBindingIndex,
  'sales journal': ROUTES.ledgerSellJournal,
  'purchase journal': ROUTES.ledgerPurchaseJournal,
  'expence journal': ROUTES.ledgerExpenseJournal,
  'finance journal': ROUTES.ledgerFinanceJournal,
}

// A month can only be ticked once nothing is left to bind or journalize in it (the backend page
// refuses the tick with "There is some journal need to be journalized").
// Live (closure.js) shows three issue kinds a month: "N doc(s) with unbound lines" (the binding groups), "N doc(s) not in ledger" (sales,
// purchase and expense journals) and "N bank line(s) not in ledger" (the finance journal); the counts are the endpoint's.
type IssueKind = 'unbound' | 'notjournal' | 'bank'
const issueKind = (label: string): IssueKind => (/binding/i.test(label) ? 'unbound' : /finance/i.test(label) ? 'bank' : 'notjournal')
const ISSUE_TEXT: Record<IssueKind, (n: number) => string> = {
  unbound: (n) => `${n} doc(s) with unbound lines →`,
  notjournal: (n) => `${n} doc(s) not in ledger →`,
  bank: (n) => `${n} bank line(s) not in ledger →`,
}
function monthIssues(m: FinancialClosureMonth) {
  const out: Array<{ kind: IssueKind; count: number; to?: string }> = []
  for (const item of m.pending.flatMap((g) => g.items).filter((i) => i.count > 0)) {
    const kind = issueKind(item.label)
    const row = out.find((o) => o.kind === kind)
    if (row) row.count += item.count
    else out.push({ kind, count: item.count, to: PENDING_ROUTE[item.label.toLowerCase()] })
  }
  const order: IssueKind[] = ['unbound', 'notjournal', 'bank']
  return out.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))
}
const pendingCount = (m: FinancialClosureMonth) => m.pending.reduce((sum, g) => sum + g.items.reduce((s, i) => s + i.count, 0), 0)

const money = (v: number) => v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const BTN = 'rounded-md border border-border bg-surface px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover disabled:opacity-50'
const Badge = ({ tone, children }: { tone: 'ok' | 'bad' | 'neutral' | 'warn'; children: React.ReactNode }) => (
  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${tone === 'ok' ? 'bg-success-bg text-success-fg' : tone === 'bad' ? 'bg-danger-bg text-danger' : tone === 'warn' ? 'bg-warning-bg text-warning-fg' : 'bg-neutral-bg text-neutral-fg'}`}>{children}</span>
)

function MonthCard({ month, sum, ticked, onTick }: { month: FinancialClosureMonth; sum?: Sum; ticked: boolean; onTick: () => void }) {
  const future = !!month.from && month.from > new Date().toISOString().slice(0, 10)
  const items = monthIssues(month)
  return (
    <div className={`flex flex-col gap-1.5 rounded-xl border p-3 ${ticked ? 'border-success/50' : 'border-border'}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-bold text-text!">{month.label.replace('-', ' ')}</p>
        {items.length ? <Badge tone="bad">{month.pendingTotal} issue(s)</Badge> : future ? <Badge tone="neutral">Not started</Badge> : <Badge tone="ok">Ready</Badge>}
      </div>
      {(
        [
          ['Ledger lines', month.movements],
          ['Debit', sum ? money(sum.debit) : month.movements === '0' ? money(0) : '—'],
          ['Credit', sum ? money(sum.credit) : month.movements === '0' ? money(0) : '—'],
        ] as const
      ).map(([name, value]) => (
        <p key={name} className="flex justify-between gap-2 text-sm">
          <span className="text-text-muted">{name}</span>
          <span className="tabular-nums text-text">{value}</span>
        </p>
      ))}
      {items.map((item) => {
        const text = ISSUE_TEXT[item.kind](item.count)
        const cls = 'rounded-md bg-danger-bg px-2 py-1 text-xs font-medium text-danger'
        return item.to ? (
          <Link key={item.kind} to={item.to} className={`${cls} hover:underline`}>{text}</Link>
        ) : (
          <span key={item.kind} className={cls}>{text}</span>
        )
      })}
      <label className="mt-auto flex items-center gap-1.5 pt-1 text-sm text-text">
        <input type="checkbox" checked={ticked} onChange={onTick} aria-label={`Close ${month.label}`} /> Closed
      </label>
    </div>
  )
}

const CONFIRM: Record<FinancialClosureAction, { title: string; message: (months: string) => string; confirmLabel: string }> = {
  validate: { title: 'Create the year-end closing?', message: (m) => (m ? `Record the year-end closing with ${m} ticked?` : 'No month is ticked. Record the year-end closing anyway?'), confirmLabel: 'Create' },
  update: { title: 'Update the year-end closing?', message: (m) => (m ? `Save the ticked months (${m}) and the note on this year-end closing?` : 'No month is ticked. Update the year-end closing anyway?'), confirmLabel: 'Update' },
  approve: { title: 'Approve the year-end closing?', message: () => 'Approve this year-end closing? All 12 months have to be ticked.', confirmLabel: 'Approve' },
}

function Row({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 items-center gap-1.5 border-b border-border px-4 py-2.5 last:border-0 md:grid-cols-[minmax(10rem,14rem)_1fr] md:gap-4">
      <span className={`text-sm font-medium ${required ? 'text-danger' : 'text-text'}`}>
        {label}
        {required && '*'}
      </span>
      <div className="max-w-2xl">{children}</div>
    </div>
  )
}

function ClosureForm({ form }: { form: FinancialClosureForm }) {
  const submit = useSubmitFinancialClosure()
  const confirm = useConfirm()
  const [months, setMonths] = useState<Set<string>>(() => new Set(form.months.filter((m) => m.checked).map((m) => m.value)))
  const [startDate, setStartDate] = useState(form.startDate)
  const [author, setAuthor] = useState(form.author)
  const [validator, setValidator] = useState(form.validator)
  const [note, setNote] = useState(form.note)
  const [result, setResult] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const ledger = useClosureLedger(Number(form.year))

  const tick = (m: FinancialClosureMonth) => {
    setProblem(null)
    if (!months.has(m.value) && pendingCount(m) > 0) {
      setProblem(`${m.label}: there is something left to bind or journalize, so this month cannot be ticked yet.`)
      return
    }
    setMonths((s) => {
      const next = new Set(s)
      if (next.has(m.value)) next.delete(m.value)
      else next.add(m.value)
      return next
    })
  }

  const lineCount = form.months.reduce((sum, m) => sum + Number(m.movements || 0), 0)
  const readyMonths = form.months.filter((m) => pendingCount(m) === 0)
  const openIssues = form.months.reduce((sum, m) => sum + pendingCount(m), 0)
  const issueSum = (kind: IssueKind) => form.months.reduce((sum, m) => sum + monthIssues(m).filter((i) => i.kind === kind).reduce((n, i) => n + i.count, 0), 0)
  const totals = ledger.data?.total
  const difference = totals ? totals.debit - totals.credit : 0
  const balanced = Math.abs(difference) < 0.005
  const saved = form.months.filter((m) => m.checked).length
  const approved = /^approved$/i.test(form.existing?.approval ?? '')
  const step = approved ? 4 : saved === 12 ? 3 : form.existing ? 2 : 1
  const saveAction = form.actions.find((a) => a.action !== 'approve')

  const run = async (action: FinancialClosureAction) => {
    setResult(null)
    setProblem(null)
    if (action === 'validate' && (!startDate || !author || author === '-1' || !validator || validator === '-1')) {
      setProblem('Start date, user and validator are required.')
      return
    }
    const labels = form.months.filter((m) => months.has(m.value)).map((m) => m.label).join(', ')
    const c = CONFIRM[action]
    const ok = await confirm({
      title: c.title,
      message: c.message(labels),
      warningTitle: 'This writes to the accounting books.',
      warningMessage: 'The year-end closing is recorded on the backend.',
      variant: 'default',
      confirmLabel: c.confirmLabel,
    })
    if (!ok) return
    submit.mutate({ form, action, months: [...months], startDate, author, validator, note }, { onSuccess: (msg) => setResult(msg || 'Done.') })
  }

  return (
    <div className="space-y-4">
      {result && <div className="whitespace-pre-line rounded-lg border border-success/40 bg-success-bg/50 px-4 py-3 text-sm text-success-fg">{result}</div>}
      {(problem || submit.isError) && (
        <div role="alert" className="whitespace-pre-line rounded-lg border border-danger/40 bg-danger-bg/50 px-4 py-3 text-sm text-danger">
          {problem ?? (submit.error instanceof Error ? submit.error.message : 'The closing was not accepted.')}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-surface p-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-text-muted">
            Fiscal year {form.year} · {form.year}-01-01 – {form.year}-12-31
          </p>
          <p className="mt-1 flex items-center gap-2 text-xl font-bold text-text!">
            {approved ? 'Approved' : form.existing ? form.existing.workStatus : 'Open'} <Badge tone="warn">{months.size}/12 months closed</Badge>
          </p>
          <p className="mt-1 text-sm text-text-muted">
            {form.startedBy ? `Started by ${form.startedBy}${form.startedOn ? ` on ${form.startedOn}` : ''}` : 'No closure started for this year yet.'}
          </p>
        </div>
        <ol className="flex flex-wrap gap-4">
          {['Review months', 'Close months', 'Approve', 'Locked'].map((name, i) => (
            <li key={name} className={`flex items-center gap-2 text-sm font-semibold ${i + 1 === step ? 'text-brand' : i + 1 < step ? 'text-success-fg' : 'text-text-faint'}`}>
              <span className="grid h-6 w-6 place-items-center rounded-full border border-current text-xs">{i + 1 < step ? '✓' : i + 1}</span>
              {name}
            </li>
          ))}
        </ol>
      </div>

      <ListKpiRow count={4}>
        <ListKpiCard label="Ledger lines" value={String(lineCount)} caption={totals ? `${totals.locked} locked` : '—'} />
        <ListKpiCard label="Ready months" value={`${readyMonths.length}/12`} caption="no unbound or untransferred docs" tone={readyMonths.length === 12 ? 'ok' : 'warn'} />
        <ListKpiCard label="Open issues" value={String(openIssues)} caption={`${issueSum('unbound')} unbound · ${issueSum('notjournal')} not transferred · ${issueSum('bank')} bank`} tone={openIssues ? 'warn' : 'ok'} />
        <ListKpiCard
          label="Trial balance"
          value={!totals ? '—' : balanced ? 'Balanced' : money(difference)}
          caption={totals ? `${money(totals.debit)} Dr / ${money(totals.credit)} Cr` : ledger.isError ? 'Ledger lines could not be loaded' : 'Loading…'}
          tone={totals && balanced ? 'ok' : 'warn'}
        />
      </ListKpiRow>

      <Card className="!h-auto">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-text-muted">
            <b className="text-text!">Months</b> Tick a month once its documents are bound and transferred.
          </p>
          <div className="flex gap-2">
            <button type="button" className={BTN} onClick={() => { setProblem(null); setMonths((s) => new Set([...s, ...readyMonths.map((m) => m.value)])) }}>
              Tick all ready months
            </button>
            {saveAction && (
              <button type="button" className={BTN} disabled={submit.isPending} onClick={() => run(saveAction.action)}>
                Save
              </button>
            )}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-6">
          {form.months.map((m) => (
            <MonthCard key={m.value} month={m} sum={ledger.data?.months.get(Number(m.value))} ticked={months.has(m.value)} onTick={() => tick(m)} />
          ))}
        </div>
      </Card>

      <Card className="!h-auto">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-sm font-bold text-text!">Journals</p>
          <Link to={ROUTES.ledgerByAccount} className="text-sm text-brand hover:underline">Open ledger</Link>
        </div>
        {!form.journals?.length ? (
          <p className="py-4 text-center text-sm text-text-faint">No ledger entries. Nothing has been transferred to the ledger for this year.</p>
        ) : (
          <div className="overflow-x-auto" data-no-autopage>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-xs font-semibold uppercase text-text-faint">
                  <th className="px-3 py-2 text-left">Journal</th>
                  <th className="px-3 py-2 text-right">Pieces</th>
                  <th className="px-3 py-2 text-right">Lines</th>
                  <th className="px-3 py-2 text-right">Debit</th>
                  <th className="px-3 py-2 text-right">Credit</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {form.journals.map((j) => {
                  const sum = ledger.data?.journals.get(j.code)
                  return (
                    <tr key={j.code} className="border-b border-border/60 text-text">
                      <td className="px-3 py-1.5"><b>{j.code}</b> <span className="text-text-muted">{sum?.label}</span></td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{j.documents}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{sum?.lines ?? '—'}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{money(j.debit)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{money(j.credit)}</td>
                      <td className="px-3 py-1.5 text-right">{Math.abs(j.debit - j.credit) < 0.005 ? <Badge tone="ok">Balanced</Badge> : <Badge tone="bad">Debit ≠ credit</Badge>}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="text-sm font-bold text-text!">Approval</p>

      <Card className="!h-auto !p-0 overflow-hidden">
        <Row label="Start Date" required>
          <div className="flex gap-1.5">
            <input type="date" value={toIso(startDate)} onChange={(e) => setStartDate(toUs(e.target.value))} aria-label="Start date" className={inputCls} />
            <button type="button" onClick={() => setStartDate(todayUs())} className="rounded-md border border-input-border px-3 text-sm text-text-muted hover:bg-surface-hover shrink-0">
              Now
            </button>
          </div>
        </Row>
        <Row label="User" required>
          <select value={author} onChange={(e) => setAuthor(e.target.value)} aria-label="User" className={inputCls}>
            {form.authors.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </Row>
        <Row label="Validator" required>
          <select value={validator} onChange={(e) => setValidator(e.target.value)} aria-label="Validator" className={inputCls}>
            {form.validators.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </Row>
        <Row label="Note (Public)">
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            aria-label="Note (public)"
            className="w-full px-3 py-2 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30"
          />
        </Row>
        {form.existing && (
          <>
            <Row label="Status">
              <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${/^approved$/i.test(form.existing.approval) ? 'bg-success-bg text-success-fg' : 'bg-warning-bg text-warning-fg'}`}>{form.existing.approval}</span>
            </Row>
            <Row label="Work Status">
              <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${/^completed$/i.test(form.existing.workStatus) ? 'bg-success-bg text-success-fg' : 'bg-neutral-bg text-neutral-fg'}`}>{form.existing.workStatus}</span>
            </Row>
          </>
        )}
      </Card>

      <div className="flex flex-wrap gap-2">
        {form.actions.map((a) => (
          <button
            key={a.action}
            type="button"
            onClick={() => run(a.action)}
            disabled={submit.isPending}
            className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60"
          >
            {submit.isPending && submit.variables?.action === a.action ? <Loader2 size={14} className="animate-spin" /> : <FileCheck size={14} />} {a.label}
          </button>
        ))}
      </div>
      {form.approveBlockedReason && form.actions.some((a) => a.action === 'approve') && <p className="text-xs text-warning-fg">Approve: {form.approveBlockedReason}</p>}

    </div>
  )
}

// The "Document Uploads" tab: the files attached to the year's closing. Only a year that has a
// closing can take documents.
function DocumentsTab({ year, onGoToClosing }: { year: number; onGoToClosing: () => void }) {
  const { data, isLoading, isError, error, refetch } = useClosureDocuments(year, true)
  const upload = useUploadClosureDocuments(year)
  const [files, setFiles] = useState<File[]>([])
  const [inputKey, setInputKey] = useState(0)
  const [result, setResult] = useState<string | null>(null)
  const [downloadError, setDownloadError] = useState<string | null>(null)

  if (isLoading) return <LegacyLoadingCard label="Loading documents…" />
  if (isError || !data) return <LegacyErrorCard title="Couldn't load the documents" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />

  if (!data.enabled) {
    return (
      <Card className="!h-auto text-sm text-text-muted">
        <p>{data.message || 'Create Financial Year Ending to Upload Documents.'}</p>
        <button type="button" onClick={onGoToClosing} className="mt-2 text-brand hover:underline">
          Go to the financial closing of {year}
        </button>
      </Card>
    )
  }

  const send = () => {
    setResult(null)
    upload.mutate(files, {
      onSuccess: (msg) => {
        setResult(msg || `${files.length} file(s) uploaded.`)
        setFiles([])
        setInputKey((k) => k + 1)
      },
    })
  }

  return (
    <div className="space-y-4">
      <Card className="!h-auto !p-0 overflow-hidden">
        <Row label="Number of attached files/documents">{data.fileCount}</Row>
        <Row label="Total size of attached files/documents">{data.totalSize || '0 b.'}</Row>
      </Card>

      <Card className="!h-auto space-y-3">
        <h3 className="text-base font-semibold text-text!">Attach a new file/document</h3>
        {result && <div className="whitespace-pre-line rounded-lg border border-success/40 bg-success-bg/50 px-4 py-3 text-sm text-success-fg">{result}</div>}
        {upload.isError && (
          <div role="alert" className="whitespace-pre-line rounded-lg border border-danger/40 bg-danger-bg/50 px-4 py-3 text-sm text-danger">
            {upload.error instanceof Error ? upload.error.message : 'The upload failed.'}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <input
            key={inputKey}
            type="file"
            multiple
            aria-label="Files to attach"
            onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
            className="max-w-full text-sm text-text file:mr-3 file:rounded-md file:border file:border-input-border file:bg-surface file:px-3 file:py-1.5 file:text-sm"
          />
          <button
            type="button"
            onClick={send}
            disabled={files.length === 0 || upload.isPending}
            className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60"
          >
            {upload.isPending && <Loader2 size={14} className="animate-spin" />} Upload
          </button>
        </div>
      </Card>

      <Card className="!h-auto !p-0 overflow-hidden">
        <h3 className="border-b border-border px-4 py-3 text-base font-semibold text-text!">Attached files and documents</h3>
        {downloadError && (
          <p role="alert" className="border-b border-border bg-danger-bg/50 px-4 py-2 text-sm text-danger">
            {downloadError}
          </p>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface text-left text-xs font-semibold text-text">
                <th className="px-4 py-2">Documents</th>
                <th className="px-4 py-2 text-right">Size</th>
                <th className="px-4 py-2 text-center">Date</th>
              </tr>
            </thead>
            <tbody>
              {data.files.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-4 py-4 italic text-text-faint">
                    No documents uploaded
                  </td>
                </tr>
              )}
              {data.files.map((f) => (
                <tr key={f.name} className="border-b border-border last:border-0">
                  <td className="px-4 py-2.5">
                    {f.href ? (
                      <button type="button" onClick={() => void downloadClosureDocument(f).catch((e) => setDownloadError(e instanceof Error ? e.message : 'The download failed.'))} className="text-left text-brand hover:underline">
                        {f.name}
                      </button>
                    ) : (
                      f.name
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right text-text-muted whitespace-nowrap">{f.size}</td>
                  <td className="px-4 py-2.5 text-center text-text-muted whitespace-nowrap">{f.date}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="!h-auto !p-0 overflow-hidden">
        <h3 className="border-b border-border px-4 py-3 text-base font-semibold text-text!">Linked files and documents</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface text-left text-xs font-semibold text-text">
                <th className="px-4 py-2">Links</th>
                <th className="px-4 py-2 text-center">Date</th>
              </tr>
            </thead>
            <tbody>
              {data.links.length === 0 && (
                <tr>
                  <td colSpan={2} className="px-4 py-4 text-center text-text-faint">
                    No registered links
                  </td>
                </tr>
              )}
              {data.links.map((l) => (
                <tr key={l.label + l.date} className="border-b border-border last:border-0">
                  <td className="px-4 py-2.5">
                    {l.href ? (
                      <a href={l.href} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">
                        {l.label}
                      </a>
                    ) : (
                      l.label
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-center text-text-muted whitespace-nowrap">{l.date}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}

// The "Financial Closing" of the chosen year (classic accountancy/closure/financialvalidate.php), on accountancy/fapi/financial_closure.php:
// tick the months, set the start date, user, validator and note, then use the button the endpoint
// offers — Create Year Ending while the year has no closing, Update Year Ending / Approve once it
// has one. The second tab holds the documents attached to it (financial_closure_documents.php).
export function CreateFinancialClosurePage() {
  const [year, setYear] = useState(new Date().getFullYear())
  const [tab, setTab] = useState<'closing' | 'documents'>('closing')
  const { data, isLoading, isError, error, refetch } = useFinancialClosureForm(year)

  return (
    <div className="space-y-4">
      <BannerNote>Check every month, close it, then approve and lock the fiscal year.</BannerNote>
      <InBanner>
        <Link to={ROUTES.ledgerByAccount} className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-surface px-2.5 text-xs font-medium text-brand hover:bg-surface-hover">
          General ledger <ExternalLink size={12} />
        </Link>
      </InBanner>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => setYear((y) => y - 1)} className="p-1.5 rounded-md text-brand hover:bg-surface-hover" aria-label="Previous year">
            <ChevronLeft size={18} />
          </button>
          <span className="text-lg font-semibold text-text!">Year {year}</span>
          <button type="button" onClick={() => setYear((y) => y + 1)} className="p-1.5 rounded-md text-brand hover:bg-surface-hover" aria-label="Next year">
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
      <div className="flex gap-1 border-b border-border" role="tablist">
        {(
          [
            ['closing', 'Financial Closing'],
            ['documents', 'Document Uploads'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`px-4 py-2 text-sm font-semibold uppercase tracking-wide border-b-2 -mb-px ${tab === key ? 'border-brand text-brand' : 'border-transparent text-text-muted hover:text-text'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'documents' ? (
        <DocumentsTab key={year} year={year} onGoToClosing={() => setTab('closing')} />
      ) : (
        <>
          {isLoading && <LegacyLoadingCard label="Loading financial closing…" />}
          {(isError || (!isLoading && !data)) && <LegacyErrorCard title="Couldn't load the financial closing" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />}
          {data && <ClosureForm key={`${year}:${data.existing?.id ?? 'new'}`} form={data} />}
        </>
      )}
    </div>
  )
}
