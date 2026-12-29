import { useState } from 'react'
import { Check, Download, Layers, Pencil, Plus, Search } from 'lucide-react'
import { useSalonBoot, useSalonQuery } from '../salon.queries'
import { SalonBankAccountForm } from './SalonBankAccountForm'
import { useSalonRight } from './SalonPickers'
import { Empty, Field, Panel, SALON_BTN, SALON_BTN_PRIMARY, SALON_INPUT, SalonPager, TD, TDR, TH, THR, Tag, downloadCsv, fmtD, money, useDebounced } from './SalonUi'

// Salon & Spa > Bank (classic #/bank, Ecuenta's bank accounts inside the salon app): Accounts (action=bankAccounts) and Bank entries (action=bankEntries).
// New bank account / Edit (bankForm, bankGet, bankSave, bankDelete) open SalonBankAccountForm for a user with the right ecuenta.bank.config.
interface Account {
  id: number
  ref: string
  label: string
  bank?: string | null
  number?: string | null
  currency?: string | null
  closed: boolean
  type: string
  reconcilable: boolean
  balance: number
  entries: number
  to_reconcile: number
  last_date?: string | null
  below_min: boolean
}
interface Entry {
  id: number
  date: string
  value_date?: string | null
  amount: number
  label?: string | null
  account_id: number
  account: string
  currency?: string | null
  type?: string | null
  type_label?: string | null
  number?: string | null
  statement?: string | null
  reconciled: boolean
  party?: string | null
  refs: string[]
  balance: number | null
}
interface EntryList {
  entries: Entry[]
  types: Array<{ code: string; label: string }>
  totals: { count: number; in: number; out: number }
  pagination: { page: number; limit: number; total: number; pages: number }
  running_balance: boolean
}

// bkMoney of the classic app: K for the kwacha, "<code> <amount>" for another currency, a minus sign for a negative one.
const bkMoney = (v: number, c?: string | null) => `${v < 0 ? '−' : ''}${c && c !== 'ZMW' ? `${c} ` : 'K'}${money(Math.abs(v))}`

function BankAccounts({ onEntries }: { onEntries: (id: number) => void }) {
  const [status, setStatus] = useState('')
  const [edit, setEdit] = useState<number | null>(null)
  const canCfg = useSalonRight()('ecuenta.bank.config')
  const list = useSalonQuery<{ accounts: Account[]; totals: Array<{ currency: string; balance: number }> }>('bankAccounts', { status })
  const d = list.data
  return (
    <Panel
      title="Bank accounts"
      action={
        <span className="flex items-center gap-2">
          <select aria-label="Which accounts" value={status} onChange={(e) => setStatus(e.target.value)} className={SALON_INPUT}>
            <option value="">Open accounts</option>
            <option value="closed">Closed</option>
            <option value="all">All</option>
          </select>
          {canCfg && (
            <button type="button" className={SALON_BTN_PRIMARY} onClick={() => setEdit(0)}>
              <Plus size={14} /> New bank account
            </button>
          )}
        </span>
      }
    >
      {edit !== null && <SalonBankAccountForm id={edit} onClose={() => setEdit(null)} />}
      {d && d.totals.length > 0 && (
        <div className="flex flex-wrap gap-2 p-4" role="status">
          {d.totals.map((t) => (
            <Tag key={t.currency}>
              Total {t.currency}: <b className={t.balance < 0 ? 'text-danger-fg' : ''}>{bkMoney(t.balance, t.currency)}</b>
            </Tag>
          ))}
        </div>
      )}
      <div className="overflow-x-auto border-t border-border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-surface-alt">
              <th className={TH}>Account</th>
              <th className={TH}>Type</th>
              <th className={TH}>Bank / number</th>
              <th className={TH}>Entries</th>
              <th className={THR}>Balance</th>
              <th className={TH}>
                <span className="sr-only">Entries</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {list.isError ? (
              <tr>
                <td colSpan={6}>
                  <Empty big="Couldn't load the bank accounts" text={list.error instanceof Error ? list.error.message : 'Unknown error.'} />
                </td>
              </tr>
            ) : !d ? (
              <tr>
                <td colSpan={6}>
                  <Empty big="Loading bank accounts…" />
                </td>
              </tr>
            ) : !d.accounts.length ? (
              <tr>
                <td colSpan={6}>
                  <Empty big="No bank accounts." />
                </td>
              </tr>
            ) : (
              d.accounts.map((a) => (
                <tr key={a.id} className={`border-b border-border last:border-0 ${a.closed ? 'opacity-60' : ''}`}>
                  <td className={TD}>
                    <b>{a.label}</b> {a.closed && <Tag>Closed</Tag>}
                    <div className="text-xs text-text-muted">
                      {a.ref}
                      {a.currency ? ` · ${a.currency}` : ''}
                    </div>
                  </td>
                  <td className={TD}>
                    <Tag>{a.type}</Tag>
                  </td>
                  <td className={TD}>
                    {a.bank || a.number ? (
                      <>
                        {a.bank || '—'}
                        {a.number && <div className="font-mono text-xs text-text-muted">{a.number}</div>}
                      </>
                    ) : (
                      <span className="text-text-muted">—</span>
                    )}
                  </td>
                  <td className={TD}>
                    {a.entries}
                    {a.reconcilable && a.to_reconcile > 0 && <div className="text-xs text-text-muted">{a.to_reconcile} to reconcile</div>}
                    {a.last_date && <div className="text-xs text-text-muted">last {fmtD(a.last_date)}</div>}
                  </td>
                  <td className={`${TDR} whitespace-nowrap`}>
                    <b className={a.balance < 0 ? 'text-danger-fg' : ''}>{bkMoney(a.balance, a.currency)}</b>
                    {a.below_min && <div className="text-xs text-danger-fg">below the minimum allowed</div>}
                  </td>
                  <td className={`${TD} whitespace-nowrap text-right`}>
                    <button type="button" className={SALON_BTN} disabled={!a.entries} onClick={() => onEntries(a.id)} aria-label={`Bank entries of ${a.label}`}>
                      <Layers size={14} /> Entries
                    </button>
                    {canCfg && (
                      <button type="button" className="ml-1 inline-flex items-center gap-1 rounded-lg px-2 py-2 text-sm font-medium text-text-muted hover:bg-surface-hover" onClick={() => setEdit(a.id)} aria-label={`Edit ${a.label}`}>
                        <Pencil size={13} /> Edit
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}

const F0 = { date_from: '', date_to: '', type: '', direction: '', reconciled: '' }

function BankEntries({ acc, setAcc }: { acc: string; setAcc: (v: string) => void }) {
  const [f, setF] = useState(F0)
  const [qIn, setQIn] = useState('')
  const q = useDebounced(qIn.trim(), 300)
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(25)
  const accs = useSalonQuery<{ accounts: Account[] }>('bankAccounts', { status: 'all' })
  const list = useSalonQuery<EntryList>('bankEntries', { ...f, q, account_id: acc, page, limit })
  const d = list.data
  const al = accs.data?.accounts ?? []
  const one = acc ? al.find((a) => String(a.id) === acc) : undefined
  const cur = one?.currency
  const filtered = !!(q || f.date_from || f.date_to || f.type || f.direction || f.reconciled)
  const setFilter = (k: keyof typeof F0, v: string) => {
    setF((x) => {
      const n = { ...x, [k]: v }
      if (k === 'date_from' && v && n.date_to && n.date_to < v) n.date_to = v
      if (k === 'date_to' && v && n.date_from && n.date_from > v) n.date_from = v
      return n
    })
    setPage(1)
  }
  const showBal = !!d?.running_balance
  const cols = ['Date', 'Description', ...(acc ? [] : ['Account']), 'Type', 'Money out', 'Money in', ...(showBal ? ['Balance'] : []), 'Reconciled']
  return (
    <Panel
      title={one ? `Bank entries · ${one.label}` : 'Bank entries'}
      action={
        <button
          type="button"
          className={SALON_BTN}
          disabled={!d || !d.entries.length}
          onClick={() =>
            d &&
            downloadCsv(
              `bank-entries${one ? `-${one.ref}` : ''}.csv`,
              ['Date', 'Value date', 'Account', 'Description', 'Third party', 'Ref', 'Type', 'Number', 'Money out', 'Money in', 'Reconciled', 'Statement'],
              d.entries.map((e) => [e.date, e.value_date, e.account, e.label, e.party, e.refs.join(' '), e.type_label, e.number, e.amount < 0 ? -e.amount : '', e.amount > 0 ? e.amount : '', e.reconciled ? 'yes' : 'no', e.statement]),
            )
          }
        >
          <Download size={14} /> Export CSV
        </button>
      }
    >
      <div className="space-y-3 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="relative w-80">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
            <input type="search" placeholder="Description, third party, number or amount…" aria-label="Search bank entries" value={qIn} onChange={(e) => { setQIn(e.target.value); setPage(1) }} className={`${SALON_INPUT} w-full pl-9`} />
          </label>
          <Field label="Account">
            <select value={acc} onChange={(e) => { setAcc(e.target.value); setPage(1) }} className={SALON_INPUT}>
              <option value="">All accounts</option>
              {al.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                  {a.closed ? ' (closed)' : ''}
                </option>
              ))}
            </select>
          </Field>
          <Field label="From">
            <input type="date" max={f.date_to || undefined} value={f.date_from} onChange={(e) => setFilter('date_from', e.target.value)} className={SALON_INPUT} />
          </Field>
          <Field label="To">
            <input type="date" min={f.date_from || undefined} value={f.date_to} onChange={(e) => setFilter('date_to', e.target.value)} className={SALON_INPUT} />
          </Field>
          <Field label="Type">
            <select value={f.type} onChange={(e) => setFilter('type', e.target.value)} className={SALON_INPUT}>
              <option value="">Any</option>
              {(d?.types ?? []).map((t) => (
                <option key={t.code} value={t.code}>
                  {t.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Money">
            <select value={f.direction} onChange={(e) => setFilter('direction', e.target.value)} className={SALON_INPUT}>
              <option value="">In and out</option>
              <option value="in">Money in</option>
              <option value="out">Money out</option>
            </select>
          </Field>
          <Field label="Reconciled">
            <select value={f.reconciled} onChange={(e) => setFilter('reconciled', e.target.value)} className={SALON_INPUT}>
              <option value="">Any</option>
              <option value="yes">Reconciled</option>
              <option value="no">Not reconciled</option>
            </select>
          </Field>
        </div>
        {d && (
          <div className="flex flex-wrap items-center gap-2" role="status">
            <Tag>
              {d.totals.count} entr{d.totals.count === 1 ? 'y' : 'ies'}
            </Tag>
            <Tag tone="ok">In {bkMoney(d.totals.in, cur)}</Tag>
            <Tag tone="bad">Out {bkMoney(d.totals.out, cur)}</Tag>
            <Tag>
              Net <b>{bkMoney(d.totals.in - d.totals.out, cur)}</b>
            </Tag>
            {filtered && (
              <button type="button" className="text-sm text-brand hover:underline" onClick={() => { setQIn(''); setF(F0); setPage(1) }}>
                Clear filters
              </button>
            )}
          </div>
        )}
      </div>
      <div className={`overflow-x-auto border-t border-border ${list.isFetching && d ? 'opacity-60' : ''}`}>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-surface-alt">
              {cols.map((c) => (
                <th key={c} className={['Money out', 'Money in', 'Balance'].includes(c) ? THR : TH}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.isError ? (
              <tr>
                <td colSpan={cols.length}>
                  <Empty big="Couldn't load the bank entries" text={list.error instanceof Error ? list.error.message : 'Unknown error.'} />
                </td>
              </tr>
            ) : !d ? (
              <tr>
                <td colSpan={cols.length}>
                  <Empty big="Loading bank entries…" />
                </td>
              </tr>
            ) : !d.entries.length ? (
              <tr>
                <td colSpan={cols.length}>
                  <Empty big={filtered || acc ? 'No bank entries match.' : 'No bank entries yet.'} />
                </td>
              </tr>
            ) : (
              d.entries.map((e) => (
                <tr key={e.id} className="border-b border-border last:border-0">
                  <td className={`${TD} whitespace-nowrap`}>
                    {fmtD(e.date)}
                    {e.value_date && e.value_date !== e.date && <div className="text-xs text-text-muted">value {fmtD(e.value_date)}</div>}
                  </td>
                  <td className={TD}>
                    <b>{e.label || '—'}</b>
                    {(e.party || e.refs.length > 0) && <div className="text-xs text-text-muted">{[e.party, e.refs.join(', ')].filter(Boolean).join(' · ')}</div>}
                  </td>
                  {!acc && <td className={TD}>{e.account}</td>}
                  <td className={TD}>
                    {e.type_label || '—'}
                    {e.number && <div className="font-mono text-xs text-text-muted">{e.number}</div>}
                  </td>
                  <td className={`${TDR} whitespace-nowrap`}>{e.amount < 0 && <span className="text-danger-fg">{bkMoney(-e.amount, e.currency)}</span>}</td>
                  <td className={`${TDR} whitespace-nowrap`}>{e.amount > 0 && <span className="text-success-fg">{bkMoney(e.amount, e.currency)}</span>}</td>
                  {showBal && (
                    <td className={`${TDR} whitespace-nowrap`}>
                      <b className={(e.balance ?? 0) < 0 ? 'text-danger-fg' : ''}>{e.balance == null ? '' : bkMoney(e.balance, e.currency)}</b>
                    </td>
                  )}
                  <td className={TD}>
                    {e.reconciled ? (
                      <Tag tone="ok" title={e.statement ? `Statement ${e.statement}` : ''}>
                        <Check size={11} /> {e.statement || 'Yes'}
                      </Tag>
                    ) : (
                      <span className="text-text-muted">No</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {d && <SalonPager page={d.pagination.page} pages={d.pagination.pages} limit={d.pagination.limit} total={d.pagination.total} onPage={setPage} onLimit={(n) => { setLimit(n); setPage(1) }} sizes={[25, 50, 100, 200]} />}
      {acc && d && !showBal && <p className="px-4 pb-4 text-xs text-text-muted">The running balance shows when no other filter than the dates is used.</p>}
    </Panel>
  )
}

export function SalonBank() {
  const boot = useSalonBoot()
  const [tab, setTab] = useState<'accounts' | 'entries'>('accounts')
  const [acc, setAcc] = useState('')
  if (boot.data && !boot.data.rights['ecuenta.bank.read']) return <Empty big={'Seeing the bank needs the permission "Read bank accounts".'} />
  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Bank sections" className="inline-flex overflow-hidden rounded-lg border border-border">
        {(
          [
            ['accounts', 'Accounts'],
            ['entries', 'Bank entries'],
          ] as const
        ).map(([t, l]) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`px-4 py-2 text-sm font-medium ${tab === t ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`}>
            {l}
          </button>
        ))}
      </div>
      {tab === 'accounts' ? (
        <BankAccounts
          onEntries={(id) => {
            setAcc(String(id))
            setTab('entries')
          }}
        />
      ) : (
        <BankEntries acc={acc} setAcc={setAcc} />
      )}
    </div>
  )
}
