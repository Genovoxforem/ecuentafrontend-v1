import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Link2, Loader2 } from 'lucide-react'
import { Card } from '../../../../shared/components/dashboard/DashboardKit'
import { ListKpiCard, ListKpiRow } from '../../../../shared/components/ListKpiCard'
import { SearchableSelect } from '../../../../shared/components/forms/SearchableSelect'
import { useConfirm } from '../../../../shared/components/ConfirmDialog'
import { LegacyErrorCard } from '../../../products/components/LegacyReportStates'
import { BINDING_KINDS, useBindingWorkspace, type BindingKind, type BindingLine } from '../../bindingWorkspace.data'
import { bindLines, rebindLines } from '../../bindingFapi'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { WorkspaceTabs } from '../journal/WorkspaceTabs'

const money = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const PAGE = 50
const CONTROL = 'w-full rounded-md border border-input-border bg-input-bg px-2 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'
const BTN = 'inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50'
const PRIMARY = 'inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60'
const TH = 'px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-text-faint whitespace-nowrap'
const chip = (on: boolean) => `rounded-md px-3 py-1.5 text-sm font-medium ${on ? 'bg-brand text-white' : 'text-text-muted hover:bg-surface-hover hover:text-text'}`
const NO_ACTION = 'Not available: the binding API has no such action'
const EMPTY_FILTERS = { party: '', ref: '', description: '', amount: '' }

export function BindingWorkspacePage({ kind, initialTab = 'toBind' }: { kind: BindingKind; initialTab?: 'toBind' | 'bound' }) {
  const config = BINDING_KINDS[kind]
  const { toBind, bound, accounts } = useBindingWorkspace(kind)
  const [tab, setTab] = useState(initialTab)
  const [year, setYear] = useState(String(new Date().getFullYear()))
  const [month, setMonth] = useState(0)
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [page, setPage] = useState(0)
  const [ticked, setTicked] = useState<Set<string>>(() => new Set())
  const [chosen, setChosen] = useState<Record<string, string>>({})
  const [result, setResult] = useState('')
  const confirm = useConfirm()
  const queryClient = useQueryClient()
  const options = useMemo(() => accounts.data ?? [], [accounts.data])
  const accountLabel = (value: string) => options.find((o) => o.value === value)?.label ?? value

  const write = useMutation({
    mutationFn: (lines: Array<{ lineId: string; account: string }>) =>
      tab === 'toBind' ? bindLines(kind, lines) : rebindLines(kind, lines.map((l) => l.lineId), lines[0].account),
    onSuccess: (message) => {
      setResult(message)
      setTicked(new Set())
      setChosen({})
      void queryClient.invalidateQueries({ queryKey: ['generalLedger'] })
    },
  })

  const inYear = (lines: BindingLine[] | undefined) => (lines ?? []).filter((l) => l.date.startsWith(year))
  const open = inYear(toBind.data)
  const done = inYear(bound.data)
  const years = [...new Set([String(new Date().getFullYear()), ...[...(toBind.data ?? []), ...(bound.data ?? [])].map((l) => l.date.slice(0, 4))])].filter(Boolean).sort().reverse()
  const inMonth = (l: BindingLine, m: number) => Number(l.date.slice(5, 7)) === m
  const has = (value: string, q: string) => !q || value.toLowerCase().includes(q.trim().toLowerCase())
  const rows = (tab === 'toBind' ? open : done).filter(
    (l) => (!month || inMonth(l, month)) && has(l.party, filters.party) && has(l.ref, filters.ref) && has(`${l.code} ${l.name} ${l.description}`, filters.description) && has(money(l.amount) + ' ' + l.amount, filters.amount),
  )
  const pages = Math.max(1, Math.ceil(rows.length / PAGE))
  const current = Math.min(page, pages - 1)
  const visible = rows.slice(current * PAGE, current * PAGE + PAGE)
  const sum = (lines: BindingLine[]) => lines.reduce((s, l) => s + l.amount, 0)
  const completion = open.length + done.length ? Math.round((done.length / (open.length + done.length)) * 100) : 100
  const loading = toBind.isLoading || bound.isLoading
  const failed = toBind.error ?? bound.error

  const reset = () => {
    setPage(0)
    setTicked(new Set())
  }
  const accountFor = (l: BindingLine) => chosen[l.id] ?? (tab === 'toBind' ? l.selected : l.account)
  const tickedRows = rows.filter((l) => ticked.has(l.id))
  // Binding needs an account on every ticked line; "Change the binding" sends one account for all of them ("0" removes it).
  const [newAccount, setNewAccount] = useState('0')
  const canBind = tickedRows.length > 0 && !write.isPending && (tab === 'bound' || tickedRows.every((l) => accountFor(l)))

  async function submit() {
    setResult('')
    const lines = tickedRows.map((l) => ({ lineId: l.id, account: tab === 'toBind' ? accountFor(l) : newAccount }))
    const unbind = tab === 'bound' && newAccount === '0'
    const ok = await confirm({
      title: tab === 'toBind' ? 'Bind lines?' : unbind ? 'Remove the binding?' : 'Change the binding?',
      message: tab === 'toBind' ? `Bind ${lines.length} line(s) to the chosen accounting accounts?` : unbind ? `Remove the binding of ${lines.length} line(s)?` : `Bind ${lines.length} line(s) to ${accountLabel(newAccount)}?`,
      warningTitle: 'This writes to the accounting bindings.',
      warningMessage: tab === 'toBind' ? 'Bound lines move to "Bound".' : 'The lines are updated on the server.',
      variant: 'default',
      confirmLabel: tab === 'toBind' ? 'Bind' : 'Confirm',
    })
    if (ok) write.mutate(lines)
  }

  return (
    <div className="space-y-4">
      <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
        <Link2 size={20} className="text-brand" /> Accounting Workspace
      </h2>
      <WorkspaceTabs />

      {failed ? (
        <LegacyErrorCard title="Couldn't load the lines" message={failed instanceof Error ? failed.message : 'Unknown error.'} onRetry={() => { void toBind.refetch(); void bound.refetch() }} />
      ) : (
        <>
          <ListKpiRow count={4}>
            <ListKpiCard label="To bind" value={loading ? '—' : String(open.length)} caption={`${money(sum(open))} ZMW`} tone={open.length ? 'warn' : undefined} />
            <ListKpiCard label="Bound" value={loading ? '—' : String(done.length)} caption={`${money(sum(done))} ZMW`} />
            <ListKpiCard label="Completion" value={loading ? '—' : `${completion}%`} caption={`of ${open.length + done.length} line(s)`} tone={completion === 100 && !loading ? 'ok' : undefined} />
            <Card className="!h-auto !p-3">
              <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-text-muted">
                Fiscal year
                <select className={CONTROL} value={year} onChange={(e) => { setYear(e.target.value); setMonth(0); reset() }}>
                  {years.map((y) => <option key={y} value={y}>{y}</option>)}
                </select>
              </label>
              <p className="mt-1 text-xs text-text-faint">{config.lines}</p>
            </Card>
          </ListKpiRow>

          <Card className="!h-auto">
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-12">
              {MONTHS.map((name, i) => {
                const left = open.filter((l) => inMonth(l, i + 1)).length
                const total = left + done.filter((l) => inMonth(l, i + 1)).length
                return (
                  <button key={name} type="button" aria-pressed={month === i + 1} className={`flex flex-col items-center gap-1 rounded-lg p-2 ${month === i + 1 ? 'bg-surface-hover ring-1 ring-brand' : 'hover:bg-surface-hover'}`} onClick={() => { setMonth(month === i + 1 ? 0 : i + 1); reset() }}>
                    <span className="flex h-16 w-8 flex-col justify-end overflow-hidden rounded bg-neutral-bg">
                      {total > 0 && <span className="bg-warning" style={{ height: `${(left / total) * 100}%` }} />}
                      {total > 0 && <span className="bg-success" style={{ height: `${((total - left) / total) * 100}%` }} />}
                    </span>
                    <span className="text-sm font-semibold text-text">{name}</span>
                    <span className="text-xs text-text-faint">{total ? `${left} / ${total}` : '0'}</span>
                  </button>
                )
              })}
            </div>
            <p className="pt-2 text-xs text-text-faint">Green: bound · Amber: to bind · Click a month to filter the list</p>
          </Card>

          <Card className="!h-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
              <div className="flex gap-1">
                <button type="button" className={chip(tab === 'toBind')} onClick={() => { setTab('toBind'); setChosen({}); setResult(''); reset() }}>To bind</button>
                <button type="button" className={chip(tab === 'bound')} onClick={() => { setTab('bound'); setChosen({}); setResult(''); reset() }}>Bound</button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {tab === 'bound' && (
                  <div className="w-64">
                    <SearchableSelect value={newAccount} onChange={setNewAccount} options={[{ value: '0', label: '--- None ---' }, ...options]} />
                  </div>
                )}
                <button type="button" className={PRIMARY} disabled={!canBind} onClick={() => void submit()}>
                  {write.isPending && <Loader2 size={14} className="animate-spin" />}
                  {tab === 'toBind' ? 'Bind selected' : 'Change the binding'} ({tickedRows.length})
                </button>
                <button type="button" className={BTN} disabled title={NO_ACTION}>Auto-bind {year}</button>
                <button type="button" className={BTN} disabled title={NO_ACTION}>Clean stale</button>
                <button type="button" className={BTN} disabled title={NO_ACTION}>Undo</button>
              </div>
            </div>
            {result && <p className="pb-2 text-sm text-success-fg">{result}</p>}
            {write.isError && <p role="alert" className="whitespace-pre-line pb-2 text-sm text-danger">{write.error instanceof Error ? write.error.message : 'The change was not accepted.'}</p>}

            <div className="grid grid-cols-1 gap-2 pb-3 sm:grid-cols-2 xl:grid-cols-4">
              {(
                [
                  ['party', config.party],
                  ['ref', 'Document ref'],
                  ['description', 'Description / product'],
                  ['amount', 'Amount'],
                ] as const
              ).map(([key, label]) => (
                <input key={key} type="search" aria-label={label} placeholder={label} className={CONTROL} value={filters[key]} onChange={(e) => { setFilters((f) => ({ ...f, [key]: e.target.value })); reset() }} />
              ))}
            </div>

            {loading ? (
              <p className="flex items-center justify-center gap-2 py-8 text-sm text-text-faint">
                <Loader2 size={16} className="animate-spin" /> Loading lines…
              </p>
            ) : (
              <div className="overflow-x-auto" data-no-autopage>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className={TH}>
                        <input type="checkbox" aria-label="Tick all shown" checked={visible.length > 0 && visible.every((l) => ticked.has(l.id))} onChange={(e) => setTicked(e.target.checked ? new Set(visible.map((l) => l.id)) : new Set())} />
                      </th>
                      <th className={TH}>Date</th>
                      <th className={TH}>Document</th>
                      <th className={TH}>Party</th>
                      <th className={TH}>Product / Description</th>
                      <th className={`${TH} text-right`}>Amount</th>
                      <th className={`${TH} text-right`}>VAT %</th>
                      <th className={TH}>{tab === 'toBind' ? 'Suggested' : 'Account'}</th>
                      {tab === 'toBind' && <th className={TH}>Bind to</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((l) => (
                      <tr key={l.id} className="border-b border-border/60 text-text hover:bg-surface-hover">
                        <td className="px-3 py-1">
                          <input type="checkbox" aria-label={`Tick line ${l.ref} ${l.id}`} checked={ticked.has(l.id)} onChange={() => setTicked((s) => { const n = new Set(s); if (n.has(l.id)) n.delete(l.id); else n.add(l.id); return n })} />
                        </td>
                        <td className="px-3 py-1 whitespace-nowrap">{l.date}</td>
                        <td className="px-3 py-1 whitespace-nowrap">
                          {l.documentId ? <Link className="text-brand hover:underline" to={config.documentRoute.replace(':id', l.documentId)}>{l.ref}</Link> : l.ref}
                        </td>
                        <td className="px-3 py-1 whitespace-nowrap">{l.party} <span className="text-text-faint">{l.country}</span></td>
                        <td className="max-w-md truncate px-3 py-1" title={`${l.code} ${l.name} ${l.description}`}>
                          <b>{[l.code, l.name].filter(Boolean).join(' · ')}</b> <span className="text-text-faint">{l.description}</span>
                        </td>
                        <td className="px-3 py-1 text-right tabular-nums whitespace-nowrap">{money(l.amount)}</td>
                        <td className="px-3 py-1 text-right tabular-nums">{l.vat}</td>
                        <td className="px-3 py-1 whitespace-nowrap">
                          {tab === 'bound' ? (
                            accountLabel(l.account)
                          ) : l.selected && (l.suggestedLabel || accountLabel(l.selected)) ? (
                            <button type="button" className="inline-flex items-center gap-1 rounded-md border border-dashed border-brand px-2 py-0.5 text-xs text-brand" onClick={() => { setChosen((c) => ({ ...c, [l.id]: l.selected })); setTicked((s) => new Set(s).add(l.id)) }}>
                              <Check size={12} /> {accountLabel(l.selected) !== l.selected ? accountLabel(l.selected) : l.suggestedLabel}
                            </button>
                          ) : (
                            <span className="text-text-faint">—</span>
                          )}
                        </td>
                        {tab === 'toBind' && (
                          <td className="px-3 py-1">
                            <div className="w-56">
                              <SearchableSelect value={accountFor(l)} onChange={(v) => setChosen((c) => ({ ...c, [l.id]: v }))} options={options} placeholder="Account no. or name…" panelMinWidth={288} />
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                    {visible.length === 0 && (
                      <tr>
                        <td colSpan={tab === 'toBind' ? 9 : 8} className="py-8 text-center text-text-faint">
                          {tab === 'toBind' ? 'Nothing left to bind.' : 'No bound lines.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
            <div className="flex items-center justify-between pt-2 text-sm text-text-muted">
              <span>{rows.length} line(s) · {money(sum(rows))}</span>
              {pages > 1 && (
                <span className="flex items-center gap-2">
                  <button type="button" className={BTN} disabled={current === 0} onClick={() => setPage(current - 1)}>‹ Prev</button>
                  Page {current + 1} / {pages}
                  <button type="button" className={BTN} disabled={current + 1 >= pages} onClick={() => setPage(current + 1)}>Next ›</button>
                </span>
              )}
            </div>
          </Card>
        </>
      )}
    </div>
  )
}
