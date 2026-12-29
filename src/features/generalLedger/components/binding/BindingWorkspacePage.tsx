import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Card } from '../../../../shared/components/dashboard/DashboardKit'
import { ListKpiCard, ListKpiRow } from '../../../../shared/components/ListKpiCard'
import { SearchableSelect } from '../../../../shared/components/forms/SearchableSelect'
import { useConfirm } from '../../../../shared/components/ConfirmDialog'
import { BannerNote } from '../../../../shared/components/layout/bannerSlot'
import { LegacyErrorCard } from '../../../products/components/LegacyReportStates'
import { BINDING_KINDS, useBindingWorkspace, type BindingKind, type BindingLine } from '../../bindingWorkspace.data'
import { bindLines, rebindLines } from '../../bindingFapi'
import { WorkspaceTabs } from '../journal/WorkspaceTabs'

// The binding views of the live Accounting Workspace (accountancy/workspace/index.php#/binding/<sales|purchase|expense>, assets/workspace.js,
// newecuenta 29 Dec 2026): To bind / Bound / Completion / Fiscal year cards, the month bars, To bind | Bound with Auto-bind, Clean stale and Undo,
// four filters (+ Account no. on Bound), the lines (a suggestion binds at once; picking an account in "Bind to" binds that line; Bound lines have
// Change and Unbind), the selection bar (Accept N suggestion(s), Set account for all selected…, Clear) and the pager (25 / 50 / 100 / 250).
// Lines: accountancy/fapi/binding_*.php; writes: action=bind / unbind of the same files. Auto-bind, Clean stale and Undo have no key API action.

const money = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const int = (n: number) => n.toLocaleString()
// live fmtDate(): "Dec 28, 2026"
const fmtDate = (s: string) => {
  const d = new Date(`${s}T00:00:00`)
  return s && !Number.isNaN(d.getTime()) ? d.toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' }) : s
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const CONTROL = 'w-full rounded-md border border-input-border bg-input-bg px-3 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'
const BTN = 'inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50'
const SM = 'inline-flex items-center rounded-md border border-border bg-surface px-2 py-0.5 text-xs font-medium text-text hover:bg-surface-hover'
const PRIMARY = 'inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60'
const TH = 'px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-text-faint whitespace-nowrap'
const seg = (on: boolean) => `rounded-md px-3 py-1.5 text-sm font-medium ${on ? 'bg-surface text-text shadow-sm' : 'text-text-muted hover:text-text'}`
const NO_ACTION = 'Not available: the binding API has no such action'
const EMPTY_FILTERS = { party: '', ref: '', description: '', amount: '', account: '' }
const thisYear = new Date().getFullYear()

export function BindingWorkspacePage({ kind, initialTab = 'toBind' }: { kind: BindingKind; initialTab?: 'toBind' | 'bound' }) {
  const config = BINDING_KINDS[kind]
  const { toBind, bound, accounts } = useBindingWorkspace(kind)
  const [tab, setTab] = useState(initialTab)
  const [year, setYear] = useState(String(thisYear))
  const [month, setMonth] = useState(0)
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(50)
  const [ticked, setTicked] = useState<Set<string>>(() => new Set())
  const [changing, setChanging] = useState('')
  const [result, setResult] = useState('')
  const confirm = useConfirm()
  const queryClient = useQueryClient()
  const options = useMemo(() => accounts.data ?? [], [accounts.data])
  const accountLabel = (value: string) => options.find((o) => o.value === value)?.label ?? value

  const afterWrite = (message: string) => {
    setResult(message)
    setTicked(new Set())
    setChanging('')
    void queryClient.invalidateQueries({ queryKey: ['generalLedger'] })
  }
  const bind = useMutation({ mutationFn: (lines: Array<{ lineId: string; account: string }>) => bindLines(kind, lines), onSuccess: afterWrite })
  const unbind = useMutation({ mutationFn: (ids: string[]) => rebindLines(kind, ids, '0'), onSuccess: afterWrite })
  const busy = bind.isPending || unbind.isPending
  const writeError = bind.error ?? unbind.error

  const inYear = (lines: BindingLine[] | undefined) => (lines ?? []).filter((l) => l.date.startsWith(year))
  const open = inYear(toBind.data)
  const done = inYear(bound.data)
  const inMonth = (l: BindingLine, m: number) => Number(l.date.slice(5, 7)) === m
  const has = (value: string, q: string) => !q || value.toLowerCase().includes(q.trim().toLowerCase())
  const rows = (tab === 'toBind' ? open : done).filter(
    (l) =>
      (!month || inMonth(l, month)) &&
      has(l.party, filters.party) &&
      has(l.ref, filters.ref) &&
      has(`${l.code} ${l.name} ${l.description}`, filters.description) &&
      has(money(l.amount) + ' ' + l.amount, filters.amount) &&
      (tab === 'toBind' || has(`${l.account} ${accountLabel(l.account)}`, filters.account)),
  )
  const pages = Math.max(1, Math.ceil(rows.length / limit))
  const current = Math.min(page, pages)
  const visible = rows.slice((current - 1) * limit, current * limit)
  const sum = (lines: BindingLine[]) => lines.reduce((s, l) => s + l.amount, 0)
  const total = open.length + done.length
  const completion = total ? Math.round((done.length / total) * 100) : 100
  const loading = toBind.isLoading || bound.isLoading
  const failed = toBind.error ?? bound.error
  const monthCounts = MONTHS.map((_, i) => ({ unbound: open.filter((l) => inMonth(l, i + 1)).length, bound: done.filter((l) => inMonth(l, i + 1)).length }))
  const maxMonth = Math.max(1, ...monthCounts.map((m) => m.unbound + m.bound))
  const years = Array.from({ length: 8 }, (_, i) => String(thisYear + 1 - i))

  const reset = () => {
    setPage(1)
    setTicked(new Set())
  }
  const selected = rows.filter((l) => ticked.has(l.id))
  const withSuggestion = selected.filter((l) => l.selected)
  const toggle = (id: string) =>
    setTicked((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  const doBind = (lines: Array<{ lineId: string; account: string }>) => {
    setResult('')
    if (lines.length) bind.mutate(lines)
  }
  async function doUnbind(ids: string[]) {
    setResult('')
    const ok = await confirm({
      title: `Unbind ${ids.length} line(s)?`,
      message: 'The lines go back to To bind. Lines already transferred to the ledger keep their ledger entries.',
      variant: 'danger',
      confirmLabel: 'Unbind',
    })
    if (ok) unbind.mutate(ids)
  }

  return (
    <div className="space-y-4">
      <BannerNote>Bind lines to accounts, then transfer each journal to the general ledger.</BannerNote>
      <WorkspaceTabs />

      {failed ? (
        <LegacyErrorCard
          title="Couldn't load the lines"
          message={failed instanceof Error ? failed.message : 'Unknown error.'}
          onRetry={() => {
            void toBind.refetch()
            void bound.refetch()
          }}
        />
      ) : (
        <>
          <ListKpiRow count={4}>
            <ListKpiCard label="To bind" value={loading ? '—' : int(open.length)} caption={`${money(sum(open))} ZMW`} tone={loading ? undefined : open.length ? 'warn' : 'ok'} />
            <ListKpiCard label="Bound" value={loading ? '—' : int(done.length)} caption={`${money(sum(done))} ZMW`} />
            <Card className="!h-auto !p-3">
              <span className="block text-xs font-semibold uppercase tracking-wide text-text-muted">Completion</span>
              <span className="mt-1 block text-xl font-bold text-text">{loading ? '—' : `${completion}%`}</span>
              <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-neutral-bg">
                <span className="block h-full rounded-full bg-success" style={{ width: `${loading ? 0 : completion}%` }} />
              </span>
            </Card>
            <Card className="!h-auto !p-3">
              <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-text-muted">
                Fiscal year
                <select
                  className={CONTROL}
                  value={year}
                  onChange={(e) => {
                    setYear(e.target.value)
                    setMonth(0)
                    reset()
                  }}
                >
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </label>
              <p className="mt-1 text-xs text-text-faint">{config.lines}</p>
            </Card>
          </ListKpiRow>

          <Card className="!h-auto">
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-12" role="group" aria-label="Lines per month">
              {MONTHS.map((name, i) => {
                const m = monthCounts[i]
                const tot = m.unbound + m.bound
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={month === i + 1}
                    title={`${int(m.bound)} bound · ${int(m.unbound)} to bind`}
                    className={`flex flex-col items-center gap-1 rounded-lg p-2 ${month === i + 1 ? 'bg-surface-hover ring-1 ring-brand' : 'hover:bg-surface-hover'}`}
                    onClick={() => {
                      setMonth(month === i + 1 ? 0 : i + 1)
                      reset()
                    }}
                  >
                    <span className="flex h-16 w-8 flex-col justify-end overflow-hidden rounded bg-neutral-bg">
                      <span className="bg-success" style={{ height: `${Math.round((m.bound / maxMonth) * 64)}px` }} />
                      <span className="bg-warning" style={{ height: `${Math.round((m.unbound / maxMonth) * 64)}px` }} />
                    </span>
                    <span className="text-sm font-semibold text-text">{name}</span>
                    <span className="text-xs text-text-faint">
                      {m.unbound ? <span className="font-semibold text-warning-fg">{int(m.unbound)}</span> : null}
                      {m.unbound ? ' / ' : ''}
                      {int(tot)}
                    </span>
                  </button>
                )
              })}
            </div>
            <p className="flex flex-wrap items-center gap-4 pt-2 text-xs text-text-muted">
              <span className="inline-flex items-center gap-1.5">
                <i className="inline-block h-2.5 w-2.5 rounded-sm bg-success" />
                Bound
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i className="inline-block h-2.5 w-2.5 rounded-sm bg-warning" />
                To bind
              </span>
              <span>Click a month to filter the list</span>
            </p>
          </Card>

          <Card className="!h-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
              <div className="flex items-center gap-2">
                <div className="flex gap-1 rounded-lg bg-surface-alt p-1" role="tablist">
                  {(
                    [
                      ['toBind', 'To bind'],
                      ['bound', 'Bound'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={tab === key}
                      className={seg(tab === key)}
                      onClick={() => {
                        setTab(key)
                        setResult('')
                        setChanging('')
                        reset()
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {month ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2.5 py-0.5 text-xs font-medium text-brand">
                    Month {month}
                    <button
                      type="button"
                      aria-label="Clear month"
                      onClick={() => {
                        setMonth(0)
                        reset()
                      }}
                    >
                      ×
                    </button>
                  </span>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className={BTN} disabled title={NO_ACTION}>
                  ⚡ Auto-bind {year}
                </button>
                <button type="button" className={BTN} disabled title={NO_ACTION}>
                  🧹 Clean stale
                </button>
                <button type="button" className={BTN} disabled title={NO_ACTION}>
                  ↶ Undo
                </button>
              </div>
            </div>
            {result && <p className="pb-2 text-sm text-success-fg">{result}</p>}
            {writeError && (
              <p role="alert" className="whitespace-pre-line pb-2 text-sm text-danger">
                {writeError instanceof Error ? writeError.message : 'The change was not accepted.'}
              </p>
            )}

            <div className={`grid grid-cols-1 gap-2 pb-3 sm:grid-cols-2 ${tab === 'bound' ? 'xl:grid-cols-5' : 'xl:grid-cols-4'}`}>
              {(
                [
                  ['party', config.party],
                  ['ref', 'Document ref'],
                  ['description', 'Description / product'],
                  ['amount', 'Amount'],
                  ...(tab === 'bound' ? ([['account', 'Account no.']] as const) : []),
                ] as Array<readonly [keyof typeof EMPTY_FILTERS, string]>
              ).map(([key, label]) => (
                <input
                  key={key}
                  type="search"
                  aria-label={label}
                  placeholder={label}
                  className={CONTROL}
                  value={filters[key]}
                  onChange={(e) => {
                    setFilters((f) => ({ ...f, [key]: e.target.value }))
                    reset()
                  }}
                />
              ))}
            </div>

            {loading ? (
              <p className="flex items-center justify-center gap-2 py-8 text-sm text-text-faint">
                <Loader2 size={16} className="animate-spin" /> Loading lines…
              </p>
            ) : visible.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-base font-semibold text-text">{tab === 'toBind' ? 'Nothing left to bind' : 'No bound lines'}</p>
                <p className="mt-1 text-sm text-text-muted">{tab === 'toBind' ? 'Every line in this view has an accounting account.' : 'Bound lines will appear here.'}</p>
              </div>
            ) : (
              <div className="overflow-x-auto" data-no-autopage>
                <table data-no-sort className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className={`${TH} w-8`}>
                        <input
                          type="checkbox"
                          aria-label="Select all"
                          checked={visible.every((l) => ticked.has(l.id))}
                          onChange={(e) =>
                            setTicked((s) => {
                              const n = new Set(s)
                              for (const l of visible) {
                                if (e.target.checked) n.add(l.id)
                                else n.delete(l.id)
                              }
                              return n
                            })
                          }
                        />
                      </th>
                      <th className={TH}>Date</th>
                      <th className={TH}>Document</th>
                      <th className={TH}>{kind === 'expense' ? 'Employee' : 'Party'}</th>
                      <th className={TH}>Product / description</th>
                      <th className={`${TH} text-right`}>Amount</th>
                      <th className={`${TH} text-right`}>VAT %</th>
                      <th className={TH}>{tab === 'toBind' ? 'Suggested' : 'Account'}</th>
                      <th className={TH}>{tab === 'toBind' ? 'Bind to' : ''}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((l) => {
                      const desc = [l.code, l.name].filter(Boolean).join(' · ')
                      return (
                        <tr key={l.id} className={`border-b border-border/60 text-text hover:bg-surface-hover ${ticked.has(l.id) ? 'bg-brand/5' : ''}`}>
                          <td className="px-3 py-1">
                            <input type="checkbox" aria-label="Select line" checked={ticked.has(l.id)} onChange={() => toggle(l.id)} />
                          </td>
                          <td className="px-3 py-1 whitespace-nowrap">{fmtDate(l.date)}</td>
                          <td className="px-3 py-1 whitespace-nowrap">
                            {l.documentId ? (
                              <Link className="text-brand hover:underline" to={config.documentRoute.replace(':id', l.documentId)}>
                                {l.ref}
                              </Link>
                            ) : (
                              <span className="font-mono">{l.ref}</span>
                            )}
                          </td>
                          <td className="px-3 py-1 whitespace-nowrap">
                            {l.party} {l.country && <span className="text-text-faint">{l.country}</span>}
                          </td>
                          <td className="max-w-md truncate px-3 py-1" title={`${desc ? `${desc} — ` : ''}${l.description}`}>
                            {desc && <b>{desc}</b>} <span className="text-text-faint">{l.description}</span>
                          </td>
                          <td className="px-3 py-1 text-right tabular-nums whitespace-nowrap">{money(l.amount)}</td>
                          <td className="px-3 py-1 text-right tabular-nums text-text-muted">{l.vat}</td>
                          <td className="px-3 py-1 whitespace-nowrap">
                            {tab === 'bound' ? (
                              accountLabel(l.account)
                            ) : l.selected ? (
                              <button
                                type="button"
                                title="Bind to the suggestion"
                                disabled={busy}
                                className="inline-flex items-center gap-1 rounded-md border border-dashed border-brand px-2 py-0.5 text-xs text-brand hover:bg-brand/10"
                                onClick={() => doBind([{ lineId: l.id, account: l.selected }])}
                              >
                                ✓ {accountLabel(l.selected) !== l.selected ? accountLabel(l.selected) : l.suggestedLabel}
                              </button>
                            ) : l.suggestedLabel ? (
                              <span className="rounded-full bg-warning-bg px-2 py-0.5 text-xs font-medium text-warning-fg">{l.suggestedLabel}</span>
                            ) : (
                              <span className="rounded-full bg-neutral-bg px-2 py-0.5 text-xs font-medium text-text-muted">No suggestion</span>
                            )}
                          </td>
                          <td className="px-3 py-1">
                            {tab === 'toBind' || changing === l.id ? (
                              <div className="w-56">
                                <SearchableSelect
                                  value=""
                                  disabled={busy}
                                  onChange={(v) => v && doBind([{ lineId: l.id, account: v }])}
                                  options={options}
                                  placeholder="Account no. or name…"
                                  panelMinWidth={288}
                                />
                              </div>
                            ) : (
                              <span className="flex gap-1.5 whitespace-nowrap">
                                <button type="button" className={SM} onClick={() => setChanging(l.id)}>
                                  Change
                                </button>
                                <button type="button" className={`${SM} text-danger-fg`} onClick={() => void doUnbind([l.id])}>
                                  Unbind
                                </button>
                              </span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {visible.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 text-sm text-text-muted">
                <span>
                  {int((current - 1) * limit + 1)}–{int(Math.min(rows.length, current * limit))} of {int(rows.length)} line(s)
                </span>
                <span className="flex items-center gap-2">
                  <select
                    aria-label="Rows per page"
                    className="rounded-md border border-input-border bg-input-bg px-2 py-1 text-sm text-text"
                    value={limit}
                    onChange={(e) => {
                      setLimit(Number(e.target.value))
                      setPage(1)
                    }}
                  >
                    {[25, 50, 100, 250].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                  <button type="button" className={SM} disabled={current <= 1} onClick={() => setPage(current - 1)}>
                    ‹ Prev
                  </button>
                  <span>
                    Page {current} / {pages}
                  </span>
                  <button type="button" className={SM} disabled={current >= pages} onClick={() => setPage(current + 1)}>
                    Next ›
                  </button>
                </span>
              </div>
            )}

            {selected.length > 0 && (
              <div className="sticky bottom-2 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 shadow-lg">
                <span className="text-sm text-text">
                  <b>{int(selected.length)}</b> line(s) selected
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  {tab === 'toBind' && (
                    <button type="button" className={PRIMARY} disabled={!withSuggestion.length || busy} onClick={() => doBind(withSuggestion.map((l) => ({ lineId: l.id, account: l.selected })))}>
                      {busy && <Loader2 size={14} className="animate-spin" />}✓ Accept {int(withSuggestion.length)} suggestion(s)
                    </button>
                  )}
                  <div className="w-64">
                    <SearchableSelect
                      value=""
                      disabled={busy}
                      onChange={(v) => v && doBind(selected.map((l) => ({ lineId: l.id, account: v })))}
                      options={options}
                      placeholder="Set account for all selected…"
                      panelMinWidth={288}
                    />
                  </div>
                  {tab === 'bound' && (
                    <button type="button" className={BTN} disabled={busy} onClick={() => void doUnbind(selected.map((l) => l.id))}>
                      Unbind
                    </button>
                  )}
                  <button type="button" className={BTN} onClick={() => setTicked(new Set())}>
                    Clear
                  </button>
                </span>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  )
}
