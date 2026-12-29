import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { AlertTriangle, BookOpen, ChevronDown, ChevronRight, List, ListTree, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { ListKpiCard, ListKpiRow } from '../../../shared/components/ListKpiCard'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { ROUTES } from '../../../routes'
import { useCreateAccount, useDeleteAccount, useUpdateAccountLabel } from '../generalLedgerSetup.queries'
import {
  fetchNextAccountNumber,
  periodText,
  useCoaLedger,
  useCoaTree,
  visibleAccounts,
  type CoaAccount,
  type CoaPeriod,
} from '../coaTree.data'

const money = (v: number) => v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const isZero = (v: number) => Math.abs(v) < 0.005
const Amount = ({ value }: { value: number }) => (isZero(value) ? <span className="text-text-faint">—</span> : <>{money(value)}</>)
const Balance = ({ value }: { value: number }) =>
  isZero(value) ? (
    <span className="text-text-faint">0.00</span>
  ) : (
    <>
      {money(Math.abs(value))} <span className="text-xs text-text-faint">{value > 0 ? 'Dr' : 'Cr'}</span>
    </>
  )

const CONTROL = 'rounded-md border border-input-border bg-input-bg px-2 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'
const BTN = 'inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50'
const PRIMARY = 'inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60'
const ICON_BTN = 'inline-flex items-center gap-0.5 rounded p-1 text-text-muted hover:bg-surface-hover hover:text-text disabled:opacity-50'
const TH = 'px-3 py-2 text-xs font-semibold uppercase tracking-wide text-text-faint'
const TD = 'px-3 py-1 text-sm text-text'
const NUM = 'text-right tabular-nums whitespace-nowrap'

function Dialog({ title, side, onClose, children }: { title: string; side?: boolean; onClose: () => void; children: ReactNode }) {
  // Drawn on <body>: inside the page it would sit under the top bar.
  return createPortal(
    <div className={`fixed inset-0 z-50 flex bg-black/50 ${side ? 'justify-end' : 'items-center justify-center p-4'}`} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`overflow-y-auto border border-border bg-surface p-4 shadow-xl ${side ? 'h-full w-full max-w-3xl' : 'max-h-full w-full max-w-md rounded-xl'}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-base font-semibold text-text!">{title}</p>
          <button type="button" aria-label="Close" className={ICON_BTN} onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-xs font-medium text-text-muted">
      {label}
      {children}
    </label>
  )
}

function AddAccountDialog({ parent, onClose }: { parent: CoaAccount | null; onClose: (added: boolean) => void }) {
  // null until the user types: the server's suggestion fills the box meanwhile.
  const [typed, setTyped] = useState<string | null>(null)
  const [suggested, setSuggested] = useState('')
  const [label, setLabel] = useState('')
  const [error, setError] = useState('')
  const create = useCreateAccount()
  const parentId = parent?.id ?? 0
  useEffect(() => {
    fetchNextAccountNumber(parentId).then(setSuggested, () => {})
  }, [parentId])
  const number = typed ?? suggested

  function save(e: FormEvent) {
    e.preventDefault()
    if (!label.trim()) return setError('Label is required')
    const trimmed = number.trim()
    const series = parent?.number.trim().charAt(0) ?? ''
    if (trimmed && /\d/.test(series) && trimmed.charAt(0) !== series) return setError(`Account number must start with ${series} for parent ${parent!.number}`)
    setError('')
    create.mutate(
      { label: label.trim(), labelshort: '', accountParentId: parent?.id ?? 0, accountParentText: parent ? `${parent.number}-${parent.label}` : '', accountNumber: trimmed },
      { onSuccess: () => onClose(true), onError: (err) => setError(err instanceof Error ? err.message : 'Could not add the account') },
    )
  }

  return (
    <Dialog title="Add an accounting account" onClose={() => onClose(false)}>
      <form className="space-y-3" onSubmit={save}>
        <Field label="Parent account">
          <input readOnly className={CONTROL} value={parent ? `${parent.number}-${parent.label}` : ''} placeholder="(top level)" />
        </Field>
        <Field label="Account number">
          <input className={CONTROL} maxLength={32} value={number} onChange={(e) => setTyped(e.target.value)} placeholder="Leave empty for default accounting code" />
        </Field>
        <p className="text-xs text-text-faint">Suggested in the parent account series; you can change it.</p>
        <Field label="Label *">
          <input autoFocus className={CONTROL} value={label} onChange={(e) => setLabel(e.target.value)} />
        </Field>
        {error && <p role="alert" className="text-xs text-danger">{error}</p>}
        <div className="flex gap-2">
          <button type="submit" className={PRIMARY} disabled={create.isPending}>
            {create.isPending && <Loader2 size={14} className="animate-spin" />} Save
          </button>
          <button type="button" className={BTN} onClick={() => onClose(false)}>Cancel</button>
        </div>
      </form>
    </Dialog>
  )
}

function RenameDialog({ account, onClose }: { account: CoaAccount; onClose: () => void }) {
  const [label, setLabel] = useState(account.label)
  const [error, setError] = useState('')
  const update = useUpdateAccountLabel()

  function save(e: FormEvent) {
    e.preventDefault()
    if (!label.trim()) return
    update.mutate(
      { id: account.id, text: `${account.number}-${label.trim()}` },
      { onSuccess: onClose, onError: (err) => setError(err instanceof Error ? err.message : 'Failed to update the account') },
    )
  }

  return (
    <Dialog title="Edit account label" onClose={onClose}>
      <form className="space-y-3" onSubmit={save}>
        <Field label={account.number}>
          <input autoFocus className={CONTROL} value={label} onChange={(e) => setLabel(e.target.value)} />
        </Field>
        {error && <p role="alert" className="text-xs text-danger">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={BTN} onClick={onClose}>Cancel</button>
          <button type="submit" className={PRIMARY} disabled={update.isPending}>
            {update.isPending && <Loader2 size={14} className="animate-spin" />} Save
          </button>
        </div>
      </form>
    </Dialog>
  )
}

// The page the source document opens in; other kinds of document have no page to link to.
function documentPath(type: string, id: number): string | null {
  if (!id) return null
  const route = type === 'customer_invoice' ? ROUTES.invoiceDetail : type === 'supplier_invoice' ? ROUTES.vendorInvoiceDetail : type === 'expense_report' ? ROUTES.expenseReportDetail : null
  return route ? route.replace(':id', String(id)) : null
}

function TransactionsDrawer({ account, period, onClose }: { account: CoaAccount; period: CoaPeriod; onClose: () => void }) {
  const [page, setPage] = useState(0)
  const { data, isError, error } = useCoaLedger(account.id, page, period)
  const many = (data?.accounts.length ?? 0) > 1

  return (
    <Dialog title={`${account.number} — ${account.label}`} side onClose={onClose}>
      {isError && <p role="alert" className="text-sm text-danger">{error instanceof Error ? error.message : 'Could not load the transactions.'}</p>}
      {!data && !isError && (
        <p className="flex items-center gap-2 text-sm text-text-faint">
          <Loader2 size={16} className="animate-spin" /> Loading…
        </p>
      )}
      {data && (
        <div className="space-y-3">
          <p className="text-xs text-text-muted">
            {many ? `Includes ${data.accounts.length} accounts (this account and all sub-accounts)` : 'This account only (no sub-accounts)'} · {periodText(data.period)}
          </p>
          <div className="grid grid-cols-3 gap-3">
            {[
              ['Debit', money(data.totals.debit)],
              ['Credit', money(data.totals.credit)],
              ['Balance', <Balance key="b" value={data.totals.balance} />],
            ].map(([name, value]) => (
              <div key={String(name)} className="rounded-lg border border-border p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">{name}</p>
                <p className="mt-1 text-lg font-bold text-text!">{value}</p>
                {name === 'Balance' && <p className="text-xs text-text-faint">{data.totals.count} lines</p>}
              </div>
            ))}
          </div>
          {data.by_account.length > 1 && (
            <details>
              <summary className="cursor-pointer text-sm font-medium text-text">Breakdown by account ({data.by_account.length})</summary>
              <div className="overflow-x-auto" data-no-autopage>
                <table data-no-sort className="mt-2 w-full">
                  <thead>
                    <tr className="border-b border-border">
                      <th className={`${TH} text-left`}>Account</th>
                      <th className={`${TH} text-right`}>Lines</th>
                      <th className={`${TH} text-right`}>Debit</th>
                      <th className={`${TH} text-right`}>Credit</th>
                      <th className={`${TH} text-right`}>Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.by_account.map((row) => (
                      <tr key={row.number} className="border-b border-border/60">
                        <td className={TD}><span className="font-mono">{row.number}</span> {row.label}</td>
                        <td className={`${TD} ${NUM}`}>{row.count}</td>
                        <td className={`${TD} ${NUM}`}>{money(row.debit)}</td>
                        <td className={`${TD} ${NUM}`}>{money(row.credit)}</td>
                        <td className={`${TD} ${NUM}`}><Balance value={row.balance} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
          {data.rows.length === 0 ? (
            <p className="py-6 text-center text-sm text-text-faint">
              No transactions. Nothing posted to this account{many ? ' or its sub-accounts' : ''} in the selected period.
            </p>
          ) : (
            <div className="overflow-x-auto" data-no-autopage>
              <table data-no-sort className="w-full">
                <thead>
                  <tr className="border-b border-border">
                    {['Date', 'Jnl', 'Piece', ...(many ? ['Account'] : []), 'Document', 'Label'].map((h) => (
                      <th key={h} className={`${TH} text-left`}>{h}</th>
                    ))}
                    <th className={`${TH} text-right`}>Debit</th>
                    <th className={`${TH} text-right`}>Credit</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => {
                    const doc = documentPath(row.doc_type, row.fk_doc)
                    return (
                      <tr key={row.id} className="border-b border-border/60">
                        <td className={`${TD} whitespace-nowrap`}>{row.doc_date}</td>
                        <td className={TD}>{row.journal}</td>
                        <td className={TD}>
                          <Link className="text-brand hover:underline" to={ROUTES.ledgerPieceDetail.replace(':pieceNum', String(row.piece_num))}>{row.piece_num}</Link>
                        </td>
                        {many && <td className={`${TD} font-mono`}>{row.account}</td>}
                        <td className={TD}>{doc ? <Link className="text-brand hover:underline" to={doc}>{row.doc_ref}</Link> : row.doc_ref}</td>
                        <td className={TD} title={row.label}>
                          {row.label}
                          {row.subledger && <span className="text-text-faint"> ({row.subledger})</span>}
                        </td>
                        <td className={`${TD} ${NUM}`}><Amount value={row.debit} /></td>
                        <td className={`${TD} ${NUM}`}><Amount value={row.credit} /></td>
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot>
                  <tr className="font-semibold">
                    <td className={TD} colSpan={many ? 6 : 5}>Total</td>
                    <td className={`${TD} ${NUM}`}>{money(data.totals.debit)}</td>
                    <td className={`${TD} ${NUM}`}>{money(data.totals.credit)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          {data.pagination && data.pagination.pages > 1 && (
            <div className="flex items-center justify-between text-sm text-text-muted">
              <span>Page {data.pagination.page + 1} / {data.pagination.pages} · {data.pagination.total} lines</span>
              <span className="flex gap-2">
                <button type="button" className={BTN} disabled={page < 1} onClick={() => setPage(page - 1)}>‹ Prev</button>
                <button type="button" className={BTN} disabled={page + 1 >= data.pagination.pages} onClick={() => setPage(page + 1)}>Next ›</button>
              </span>
            </div>
          )}
          <Link className={BTN} to={`${ROUTES.ledgerByAccount}?${new URLSearchParams({ accountCode: account.number, ...(data.period.start ? { dateStart: data.period.start } : {}), ...(data.period.end ? { dateEnd: data.period.end } : {}) })}`}>
            <BookOpen size={14} /> Open in general ledger
          </Link>
        </div>
      )}
    </Dialog>
  )
}

export function ChartOfAccountsTree() {
  const [period, setPeriod] = useState<CoaPeriod>({ mode: 'default' })
  const [customOpen, setCustomOpen] = useState(false)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [search, setSearch] = useState('')
  const [movementsOnly, setMovementsOnly] = useState(false)
  // Which accounts are opened; null until the user touches the tree (the top accounts are open then).
  const [openIds, setOpenIds] = useState<Set<number> | null>(null)
  // Accounts opened by hand while a search or "With movements only" is on.
  const [drill, setDrill] = useState<Set<number>>(() => new Set())
  const [adding, setAdding] = useState<{ parent: CoaAccount | null } | null>(null)
  const [renaming, setRenaming] = useState<CoaAccount | null>(null)
  const [viewing, setViewing] = useState<CoaAccount | null>(null)
  const [actionError, setActionError] = useState('')
  const { data, isLoading, isError, error, refetch } = useCoaTree(period)
  const deleteAccount = useDeleteAccount()
  const confirm = useConfirm()

  const accounts = useMemo(() => data?.accounts ?? [], [data])
  const open = useMemo(() => openIds ?? new Set(accounts.filter((a) => a.depth === 0).map((a) => a.id)), [openIds, accounts])
  const filtering = !!search.trim() || movementsOnly
  const rows = useMemo(() => visibleAccounts(accounts, open, drill, search, movementsOnly), [accounts, open, drill, search, movementsOnly])

  function toggle(id: number) {
    const next = new Set(filtering ? drill : open)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    if (filtering) setDrill(next)
    else setOpenIds(next)
  }

  function expandAll() {
    const all = new Set(accounts.filter((a) => a.children > 0).map((a) => a.id))
    if (filtering) setDrill(all)
    else setOpenIds(all)
  }

  function choosePeriod(value: string) {
    if (value === 'range') {
      setCustomOpen(true)
      setFrom(data?.period.start ?? '')
      setTo(data?.period.end ?? '')
      return
    }
    setCustomOpen(false)
    if (value.startsWith('fy:')) {
      const [, start, end] = value.split(':')
      setPeriod({ mode: 'fy', start, end })
    } else setPeriod({ mode: value as CoaPeriod['mode'] })
  }

  async function remove(account: CoaAccount) {
    const ok = await confirm({ title: 'Delete Account?', message: `Delete account ${account.number} — ${account.label}?` })
    if (!ok) return
    setActionError('')
    deleteAccount.mutate(account.id, { onError: (e) => setActionError(e instanceof Error ? e.message : 'Failed to delete the account') })
  }

  const periodValue = customOpen || period.mode === 'range' ? 'range' : period.mode === 'fy' ? `fy:${period.start}:${period.end}` : period.mode
  const totals = data?.totals
  const unmapped = data?.unmapped

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
          <ListTree size={20} className="text-brand" /> Chart of accounts
        </h2>
        <button type="button" onClick={() => setAdding({ parent: null })} className={PRIMARY}>
          <Plus size={14} /> Account
        </button>
      </div>

      {isError && (
        <Card className="!bg-danger-bg border-danger/40 flex items-start gap-3">
          <AlertTriangle size={18} className="mt-0.5 shrink-0 text-danger-fg" />
          <div className="flex-1">
            <p className="text-sm font-semibold text-danger-fg">Couldn't load the chart of accounts</p>
            <p className="mt-0.5 text-xs text-danger-fg/80">{error instanceof Error ? error.message : 'Unknown error.'}</p>
            <button type="button" onClick={() => refetch()} className="mt-2 text-xs font-medium text-danger-fg underline">Retry</button>
          </div>
        </Card>
      )}

      {isLoading && (
        <Card className="!h-auto items-center justify-center gap-2 py-10 text-center">
          <Loader2 size={20} className="animate-spin text-brand" />
          <p className="text-sm text-text-faint">Loading the chart of accounts…</p>
        </Card>
      )}

      {data && totals && unmapped && (
        <>
          <ListKpiRow count={unmapped.count ? 5 : 4}>
            <ListKpiCard label="Accounts" value={String(accounts.length)} caption={`Chart ${data.chart.pcg_version}`} />
            <ListKpiCard label="Debit" value={money(totals.debit)} caption={periodText(data.period)} />
            <ListKpiCard label="Credit" value={money(totals.credit)} caption={`${totals.count} lines`} />
            <ListKpiCard
              label="Balance"
              value={isZero(totals.balance) ? '0.00' : `${money(Math.abs(totals.balance))} ${totals.balance > 0 ? 'Dr' : 'Cr'}`}
              caption={isZero(totals.balance) ? 'Balanced' : 'Debit − credit'}
              tone={isZero(totals.balance) ? 'ok' : 'warn'}
            />
            {unmapped.count > 0 && (
              <ListKpiCard
                label="Not in chart"
                value={`${unmapped.count} lines`}
                caption={`${unmapped.accounts.join(', ')} · Dr ${money(unmapped.debit)} / Cr ${money(unmapped.credit)}`}
                tone="warn"
              />
            )}
          </ListKpiRow>

          <Card className="!h-auto">
            <div className="flex flex-wrap items-end gap-2 pb-3">
              <Field label="Period">
                <select className={CONTROL} value={periodValue} onChange={(e) => choosePeriod(e.target.value)}>
                  <option value="default">{period.mode === 'default' && data.period.start ? `Current period (${periodText(data.period)})` : 'Current period'}</option>
                  <option value="all">All time</option>
                  {data.fiscal_years.map((y) => (
                    <option key={y.id} value={`fy:${y.start}:${y.end}`}>{`${y.label || 'FY'} (${y.start} → ${y.end})`}</option>
                  ))}
                  <option value="range">Custom range…</option>
                </select>
              </Field>
              {periodValue === 'range' && (
                <>
                  <Field label="From"><input type="date" className={CONTROL} value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
                  <Field label="To"><input type="date" className={CONTROL} value={to} onChange={(e) => setTo(e.target.value)} /></Field>
                  <button type="button" className={BTN} onClick={() => setPeriod({ mode: 'range', start: from, end: to })}>Apply</button>
                </>
              )}
              <input
                type="search"
                aria-label="Search account number or label"
                placeholder="Search account number or label…"
                className={`${CONTROL} min-w-56 flex-1`}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setDrill(new Set())
                }}
              />
              <button type="button" className={BTN} onClick={expandAll}>Expand all</button>
              <button type="button" className={BTN} onClick={() => (filtering ? setDrill(new Set()) : setOpenIds(new Set()))}>Collapse all</button>
              <label className="flex items-center gap-1.5 py-1.5 text-sm text-text">
                <input
                  type="checkbox"
                  checked={movementsOnly}
                  onChange={(e) => {
                    setMovementsOnly(e.target.checked)
                    setDrill(new Set())
                  }}
                />
                With movements only
              </label>
            </div>
            {actionError && <p role="alert" className="pb-2 text-sm text-danger">{actionError}</p>}
            <div className="overflow-x-auto" data-no-autopage>
              <table data-no-sort className="w-full">
                <thead>
                  <tr className="border-b border-border">
                    <th className={`${TH} text-left`}>Account</th>
                    <th className={`${TH} text-right`}>Debit</th>
                    <th className={`${TH} text-right`}>Credit</th>
                    <th className={`${TH} text-right`}>Balance</th>
                    <th className={`${TH} text-right`}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ account: a, open: isOpen }) => (
                    <tr key={a.id} className={`border-b border-border/60 hover:bg-surface-hover ${a.sub.count ? '' : 'opacity-70'}`}>
                      <td className={TD}>
                        <div className="flex items-center gap-1.5 whitespace-nowrap" style={{ paddingLeft: a.depth * 20 }}>
                          {a.children > 0 ? (
                            <button type="button" aria-expanded={isOpen} aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${a.number}`} className="grid h-5 w-5 shrink-0 place-items-center text-text-faint" onClick={() => toggle(a.id)}>
                              {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                            </button>
                          ) : (
                            <span className="h-5 w-5 shrink-0" aria-hidden="true" />
                          )}
                          <Link to={ROUTES.ledgerAccountCard.replace(':id', String(a.id))} title="Open the account card" className="font-mono text-brand hover:underline">{a.number}</Link>
                          <span className={a.depth === 0 ? 'font-semibold text-text!' : 'text-text-muted'}>{a.label}</span>
                          {a.children > 0 && <span title="Direct child accounts" className="rounded-full bg-neutral-bg px-1.5 text-xs text-neutral-fg">{a.children}</span>}
                          {!a.active && <span className="rounded-full bg-warning-bg px-1.5 text-xs text-warning-fg">inactive</span>}
                        </div>
                      </td>
                      <td className={`${TD} ${NUM}`}><Amount value={a.sub.debit} /></td>
                      <td className={`${TD} ${NUM}`}><Amount value={a.sub.credit} /></td>
                      <td className={`${TD} ${NUM}`}><Balance value={a.sub.balance} /></td>
                      <td className={`${TD} text-right whitespace-nowrap`}>
                        <button type="button" title="Transactions" aria-label={`Transactions of ${a.number}`} className={ICON_BTN} onClick={() => setViewing(a)}>
                          <List size={14} />
                          {a.sub.count > 0 && <span className="text-xs">{a.sub.count}</span>}
                        </button>
                        <button type="button" title="Add child account" aria-label={`Add child account to ${a.number}`} className={ICON_BTN} onClick={() => setAdding({ parent: a })}>
                          <Plus size={14} />
                        </button>
                        <button type="button" title="Rename" aria-label={`Rename ${a.number}`} className={ICON_BTN} onClick={() => setRenaming(a)}>
                          <Pencil size={14} />
                        </button>
                        <button type="button" title="Delete" aria-label={`Delete ${a.number}`} className={`${ICON_BTN} text-danger!`} disabled={deleteAccount.isPending} onClick={() => remove(a)}>
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-sm text-text-faint">
                        {accounts.length ? 'No account matches. Try another number or label.' : 'No accounts found.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="pt-2 text-xs text-text-faint">{rows.length} of {accounts.length} accounts shown</p>
          </Card>
        </>
      )}

      {adding && (
        <AddAccountDialog
          parent={adding.parent}
          onClose={(added) => {
            const parent = adding.parent
            setAdding(null)
            if (!added || !parent) return
            // Open the whole chain above the new account and drop the filters, or the new row would stay hidden.
            const next = new Set(open)
            for (let x: CoaAccount | undefined = parent; x; x = accounts.find((a) => a.id === x!.parent)) next.add(x.id)
            setOpenIds(next)
            setSearch('')
            setMovementsOnly(false)
            setDrill(new Set())
          }}
        />
      )}
      {renaming && <RenameDialog account={renaming} onClose={() => setRenaming(null)} />}
      {viewing && <TransactionsDrawer account={viewing} period={period} onClose={() => setViewing(null)} />}
    </div>
  )
}
