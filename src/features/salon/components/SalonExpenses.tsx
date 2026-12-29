import { useState } from 'react'
import { Download, Pencil, Plus, Search, X } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { salonPost } from '../salon.api'
import { useSalonBoot, useSalonQuery } from '../salon.queries'
import { Empty, Field, Panel, SALON_BTN, SALON_BTN_PRIMARY, SALON_INPUT, SalonModal, SalonPager, ScreenHead, TD, TDR, TH, THR, Tag, downloadCsv, kMoney, useDebounced, type TagTone } from './SalonUi'

// Salon & Spa > Expenses (classic #/expenses and #/expensetypes, Ecuenta's Expenses inside the salon app).
// Expense reports: action=expenseList (filters status, q, type_id, date_from, date_to; page, limit) -> {items, counts, pagination, types, sum}.
// Expense types: action=expenseTypes -> {types, can_edit, ...}; New / Edit (expenseTypeSave: id, code, label) and Switch on/off / Delete (expenseTypeState: id, do)
// are POSTs that answer with the new list (classic ExpenseTypes, written from its code; not run against the live server). Expense reports stay read-only:
// New expense report, Open and Print are not wired yet.

const EXP_ST: Record<string, [string, TagTone]> = {
  draft: ['Draft', 'muted'],
  submitted: ['Waiting for approval', 'warn'],
  approved: ['Approved · to pay', 'info'],
  paid: ['Paid', 'ok'],
  refused: ['Refused', 'bad'],
  cancelled: ['Cancelled', 'muted'],
}
const STATUS_OPTS: Array<[string, string]> = [
  ['', 'All'],
  ['mine_to_approve', 'Waiting for my approval'],
  ['draft', 'Draft'],
  ['submitted', 'Waiting for approval'],
  ['approved', 'Approved · to pay'],
  ['paid', 'Paid'],
  ['refused', 'Refused'],
  ['cancelled', 'Cancelled'],
]
const expD = (v?: string | null) => (v ? new Date(`${v}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—')
const expPeriod = (a?: string | null, b?: string | null) => (a === b ? expD(a) : `${expD(a)} – ${expD(b)}`)

interface ExpenseReport {
  id: number
  ref: string
  user: string
  approver?: string | null
  approved_by?: string | null
  refused_by?: string | null
  from?: string | null
  to?: string | null
  status: string
  total: number
  paid?: number | null
  note?: string | null
  type_total?: number | null
}
interface ExpenseList {
  items: ExpenseReport[]
  counts: Record<string, number>
  pagination: { page: number; limit: number; total: number; pages: number }
  types: Array<{ id: number; label: string; active: boolean }>
  sum: { total: number; type_total: number | null }
}
const F0 = { status: '', type_id: '', date_from: '', date_to: '' }

export function SalonExpenseReports() {
  const boot = useSalonBoot()
  const can = !!boot.data?.rights['ecuenta.expense.read']
  const [f, setF] = useState(F0)
  const [qIn, setQIn] = useState('')
  const q = useDebounced(qIn.trim(), 300)
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(25)
  const list = useSalonQuery<ExpenseList>('expenseList', { ...f, q, page, limit }, can)
  if (boot.data && !can) return <Empty big={'Expense reports need the permission "Read expense reports".'} />
  const d = list.data
  const c = d?.counts ?? {}
  const filtered = !!(q || f.status || f.type_id || f.date_from || f.date_to)
  const setFl = (k: keyof typeof F0, v: string) => {
    setF((x) => {
      const n = { ...x, [k]: v }
      if (k === 'date_from' && v && n.date_to && n.date_to < v) n.date_to = v
      if (k === 'date_to' && v && n.date_from && n.date_from > v) n.date_from = v
      return n
    })
    setPage(1)
  }
  const typeName = f.type_id && d ? (d.types.find((t) => String(t.id) === f.type_id)?.label ?? '') : ''
  const chips: Array<[string, string, TagTone]> = (
    [
      ['mine_to_approve', 'waiting for my approval', 'warn'],
      ['submitted', 'waiting for approval', 'warn'],
      ['approved', 'approved · to pay', 'info'],
      ['draft', 'draft', 'muted'],
    ] as Array<[string, string, TagTone]>
  ).filter(([k]) => c[k] && f.status !== k)

  return (
    <div className="space-y-4">
      <ScreenHead
        title="Expense reports"
        actions={
          <button
            type="button"
            className={SALON_BTN}
            disabled={!d || !d.items.length}
            title="Download the reports on this page as a CSV file"
            onClick={() =>
              d &&
              downloadCsv(
                'expense-reports.csv',
                ['Reference', 'For', 'Approver', 'From', 'To', 'Status', 'Total (K)', 'Paid (K)', 'To pay (K)', 'Note'],
                d.items.map((r) => [r.ref, r.user, r.approver ?? '', r.from ?? '', r.to ?? '', (EXP_ST[r.status] ?? [r.status])[0], r.total.toFixed(2), (r.paid ?? 0).toFixed(2), r.status === 'approved' ? Math.max(0, r.total - (r.paid ?? 0)).toFixed(2) : '0.00', r.note ?? '']),
              )
            }
          >
            <Download size={14} /> Export CSV
          </button>
        }
      />
      <Panel>
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="relative w-72">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
              <input type="search" placeholder="Reference, staff member or note…" aria-label="Search expense reports" value={qIn} onChange={(e) => { setQIn(e.target.value); setPage(1) }} className={`${SALON_INPUT} w-full pl-9`} />
            </label>
            <Field label="Status">
              <select value={f.status} onChange={(e) => setFl('status', e.target.value)} className={SALON_INPUT}>
                {STATUS_OPTS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                    {v && c[v] ? ` (${c[v]})` : ''}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Expense type">
              <select value={f.type_id} onChange={(e) => setFl('type_id', e.target.value)} className={SALON_INPUT}>
                <option value="">All types</option>
                {(d?.types ?? []).map((t) => (
                  <option key={t.id} value={String(t.id)}>
                    {t.label}
                    {t.active ? '' : ' (switched off)'}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="From">
              <input type="date" aria-label="Expenses from" max={f.date_to || undefined} value={f.date_from} onChange={(e) => setFl('date_from', e.target.value)} className={SALON_INPUT} />
            </Field>
            <Field label="To">
              <input type="date" aria-label="Expenses to" min={f.date_from || undefined} value={f.date_to} onChange={(e) => setFl('date_to', e.target.value)} className={SALON_INPUT} />
            </Field>
          </div>
          {d && (chips.length > 0 || filtered) && (
            <div className="flex flex-wrap items-center gap-2" role="status">
              {chips.map(([k, l, tone]) => (
                <button key={k} type="button" onClick={() => setFl('status', k)}>
                  <Tag tone={tone}>
                    {c[k]} {l}
                  </Tag>
                </button>
              ))}
              {filtered && (
                <span className="text-sm text-text-muted">
                  {d.pagination.total} report{d.pagination.total === 1 ? '' : 's'} · {kMoney(d.sum.total)}
                  {typeName && d.sum.type_total != null ? ` · ${typeName} ${kMoney(d.sum.type_total)}` : ''}
                </span>
              )}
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
                <th className={TH}>Report</th>
                <th className={TH}>For</th>
                <th className={TH}>Period</th>
                <th className={TH}>Status</th>
                <th className={THR}>Total</th>
                <th className={THR}>Paid</th>
              </tr>
            </thead>
            <tbody>
              {list.isError ? (
                <tr>
                  <td colSpan={6}>
                    <Empty big="Couldn't load the expense reports" text={list.error instanceof Error ? list.error.message : 'Unknown error.'} />
                  </td>
                </tr>
              ) : !d ? (
                <tr>
                  <td colSpan={6}>
                    <Empty big="Loading expense reports…" />
                  </td>
                </tr>
              ) : !d.items.length ? (
                <tr>
                  <td colSpan={6}>
                    <Empty big={filtered ? 'No expense reports match.' : 'No expense reports yet. Staff who spend their own money for the salon (transport, supplies, meals) claim it back here.'} />
                  </td>
                </tr>
              ) : (
                d.items.map((r) => {
                  const [stText, stTone] = EXP_ST[r.status] ?? [r.status, 'muted' as TagTone]
                  const left = r.total - (r.paid ?? 0)
                  return (
                    <tr key={r.id} className="border-b border-border last:border-0">
                      <td className={TD}>
                        <b className="font-mono">{r.ref}</b>
                        {r.note && <div className="text-xs text-text-muted">{r.note}</div>}
                      </td>
                      <td className={TD}>
                        {r.user}
                        {r.approver && <div className="text-xs text-text-muted">Approver: {r.approver}</div>}
                        {r.approved_by && ['approved', 'paid'].includes(r.status) ? <div className="text-xs text-text-muted">Approved by: {r.approved_by}</div> : r.refused_by && r.status === 'refused' ? <div className="text-xs text-text-muted">Refused by: {r.refused_by}</div> : null}
                      </td>
                      <td className={`${TD} whitespace-nowrap`}>{expPeriod(r.from, r.to)}</td>
                      <td className={TD}>
                        <Tag tone={stTone}>{stText}</Tag>
                      </td>
                      <td className={`${TDR} whitespace-nowrap`}>
                        <b>{kMoney(r.total)}</b>
                        {r.type_total != null && typeName && <div className="text-xs text-text-muted">{typeName} {kMoney(r.type_total)}</div>}
                      </td>
                      <td className={`${TDR} whitespace-nowrap`}>
                        {r.paid ? kMoney(r.paid) : <span className="text-text-muted">—</span>}
                        {r.status === 'approved' && left > 0.004 && <div className="text-xs text-text-muted">{kMoney(left)} to pay</div>}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
        {d && <SalonPager page={d.pagination.page} pages={d.pagination.pages} limit={d.pagination.limit} total={d.pagination.total} onPage={setPage} onLimit={(n) => { setLimit(n); setPage(1) }} sizes={[25, 50, 100]} />}
      </Panel>
    </div>
  )
}

interface ExpenseType {
  id: number
  code: string
  label: string
  account?: string
  account_label?: string
  account_ok?: boolean
  active: boolean
  used: number
}

export function SalonExpenseTypes() {
  const list = useSalonQuery<{ types: ExpenseType[]; can_edit: boolean }>('expenseTypes')
  const [q, setQ] = useState('')
  const [show, setShow] = useState<'on' | 'off' | 'all'>('on')
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(25)
  const d = list.data
  const qc = useQueryClient()
  const [edit, setEdit] = useState<ExpenseType | 'new' | null>(null)
  const [busy, setBusy] = useState('')
  const [ask, setAsk] = useState(0)
  const [note, setNote] = useState('')
  const canEdit = !!d?.can_edit
  // Switch on / off / delete: the answer is the new list, which replaces the cached one.
  const state = async (t: ExpenseType, what: 'on' | 'off' | 'delete') => {
    setBusy(what + t.id)
    setNote('')
    try {
      const r = await salonPost<{ types: ExpenseType[]; can_edit: boolean }>('expenseTypeState', { id: t.id, do: what })
      qc.setQueryData(['salon', 'expenseTypes', {}], r)
      setAsk(0)
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not save.')
    } finally {
      setBusy('')
    }
  }
  const ql = q.trim().toLowerCase()
  const test = { on: (t: ExpenseType) => t.active, off: (t: ExpenseType) => !t.active, all: () => true }[show]
  const rows = d ? d.types.filter((t) => test(t) && (!ql || `${t.code} ${t.label}`.toLowerCase().includes(ql))) : undefined
  const pages = rows ? Math.max(1, Math.ceil(rows.length / limit)) : 1
  const pg = Math.min(page, pages)
  const shown = rows?.slice((pg - 1) * limit, pg * limit)

  return (
    <div className="space-y-4">
      {edit && (
        <ExpenseTypeModal
          t={edit === 'new' ? null : edit}
          onClose={() => setEdit(null)}
          onSaved={(r) => {
            qc.setQueryData(['salon', 'expenseTypes', {}], r)
            setEdit(null)
          }}
        />
      )}
      <Panel
        title="Expense types"
        action={
          canEdit ? (
            <button type="button" className={SALON_BTN_PRIMARY} onClick={() => setEdit('new')}>
              <Plus size={14} /> New expense type
            </button>
          ) : undefined
        }
      >
        <div className="space-y-3 p-4">
          {note && (
            <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
              {note}
            </p>
          )}
          <p className="text-sm text-text-muted">The types staff choose on an expense.{d && !d.can_edit ? ' Only an administrator can change them.' : ''}</p>
          <div className="flex flex-wrap items-end gap-3">
            <label className="relative w-72">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
              <input type="search" placeholder="Code or name…" aria-label="Search expense types" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} className={`${SALON_INPUT} w-full pl-9`} />
            </label>
            <Field label="Show">
              <select value={show} onChange={(e) => { setShow(e.target.value as typeof show); setPage(1) }} className={SALON_INPUT}>
                <option value="on">Switched on</option>
                <option value="off">Switched off</option>
                <option value="all">All</option>
              </select>
            </Field>
          </div>
        </div>
        <div className="overflow-x-auto border-t border-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-alt">
                <th className={TH}>Code</th>
                <th className={TH}>Name</th>
                <th className={THR}>Used</th>
                <th className={TH}>Status</th>
                {canEdit && (
                  <th className={TH}>
                    <span className="sr-only">Actions</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {list.isError ? (
                <tr>
                  <td colSpan={canEdit ? 5 : 4}>
                    <Empty big="Couldn't load the expense types" text={list.error instanceof Error ? list.error.message : 'Unknown error.'} />
                  </td>
                </tr>
              ) : !shown ? (
                <tr>
                  <td colSpan={canEdit ? 5 : 4}>
                    <Empty big="Loading expense types…" />
                  </td>
                </tr>
              ) : !shown.length ? (
                <tr>
                  <td colSpan={canEdit ? 5 : 4}>
                    <Empty big={ql ? `No expense types match "${q.trim()}"${show !== 'all' ? ' in this view' : ''}.` : show === 'off' ? 'No switched-off expense types.' : 'No expense types.'} />
                    {(ql || show !== 'on') && (
                      <p className="-mt-6 pb-6 text-center text-sm">
                        <button type="button" className="text-brand hover:underline" onClick={() => { setQ(''); setShow('all'); setPage(1) }}>
                          Show all expense types
                        </button>
                      </p>
                    )}
                  </td>
                </tr>
              ) : (
                shown.map((t) => (
                  <tr key={t.id} className={`border-b border-border last:border-0 ${t.active ? '' : 'opacity-60'}`}>
                    <td className={`${TD} whitespace-nowrap font-mono`}>{t.code}</td>
                    <td className={TD}>
                      <b>{t.label}</b>
                    </td>
                    <td className={TDR}>{t.used ? `${t.used} line${t.used === 1 ? '' : 's'}` : <span className="text-text-muted">Never</span>}</td>
                    <td className={TD}>{t.active ? <Tag tone="ok">On</Tag> : <Tag>Off</Tag>}</td>
                    {canEdit && (
                      <td className={`${TD} whitespace-nowrap text-right`}>
                        {ask === t.id ? (
                          <span role="group" aria-label={`Delete ${t.label}?`} className="inline-flex items-center gap-2">
                            <button type="button" disabled={!!busy} className="rounded-lg bg-danger-fg px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50" onClick={() => void state(t, 'delete')}>
                              {busy === `delete${t.id}` ? 'Deleting…' : 'Delete'}
                            </button>
                            <button type="button" disabled={!!busy} className={SALON_BTN} onClick={() => setAsk(0)}>
                              Keep
                            </button>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <button type="button" disabled={!!busy} aria-label={`Edit ${t.label}`} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm font-medium text-text-muted hover:bg-surface-hover disabled:opacity-50" onClick={() => setEdit(t)}>
                              <Pencil size={13} /> Edit
                            </button>
                            <button type="button" disabled={!!busy} className="rounded-lg px-2 py-1.5 text-sm font-medium text-text-muted hover:bg-surface-hover disabled:opacity-50" onClick={() => void state(t, t.active ? 'off' : 'on')}>
                              {busy === `${t.active ? 'off' : 'on'}${t.id}` ? '…' : t.active ? 'Switch off' : 'Switch on'}
                            </button>
                            {t.used ? (
                              <span className="inline-block w-8" title={`Used on ${t.used} expense line${t.used === 1 ? '' : 's'} - it can only be switched off`} aria-hidden="true" />
                            ) : (
                              <button type="button" disabled={!!busy} aria-label={`Delete ${t.label}`} title="Delete" className="rounded-lg p-2 text-danger-fg hover:bg-surface-hover disabled:opacity-50" onClick={() => setAsk(t.id)}>
                                <X size={14} />
                              </button>
                            )}
                          </span>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {rows && rows.length > 0 && <SalonPager page={pg} pages={pages} limit={limit} total={rows.length} onPage={setPage} onLimit={(n) => { setLimit(n); setPage(1) }} sizes={[25, 50, 100]} />}
      </Panel>
    </div>
  )
}

// New / Edit expense type: a short code and a name; the accounting account is set by the back end.
function ExpenseTypeModal({ t, onClose, onSaved }: { t: ExpenseType | null; onClose: () => void; onSaved: (r: { types: ExpenseType[]; can_edit: boolean }) => void }) {
  const [code, setCode] = useState(t?.code ?? '')
  const [label, setLabel] = useState(t?.label ?? '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<{ field: string; msg: string } | null>(null)
  const bad = (k: string) => (err?.field === k ? 'border-danger-fg!' : '')
  const save = async () => {
    if (!code.trim()) return setErr({ field: 'code', msg: 'Enter a short code, for example TRAVEL.' })
    if (!label.trim()) return setErr({ field: 'label', msg: 'Enter the name of the expense type.' })
    setBusy(true)
    setErr(null)
    try {
      onSaved(await salonPost<{ types: ExpenseType[]; can_edit: boolean }>('expenseTypeSave', { id: t ? t.id : 0, code: code.trim(), label: label.trim() }))
    } catch (e) {
      setErr({ field: (e as { field?: string }).field ?? '', msg: e instanceof Error ? e.message : 'Could not save.' })
      setBusy(false)
    }
  }
  return (
    <SalonModal
      title={t ? `Edit expense type · ${t.label}` : 'New expense type'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={SALON_BTN} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={SALON_BTN_PRIMARY} disabled={busy} onClick={() => void save()}>
            {busy ? 'Saving…' : t ? 'Save changes' : 'Add expense type'}
          </button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Code *">
          <input className={`${SALON_INPUT} w-full font-mono ${bad('code')}`} maxLength={12} placeholder="TRAVEL" value={code} onChange={(e) => { setCode(e.target.value.toUpperCase().replace(/\s/g, '')); setErr(null) }} />
          <small className="text-xs text-text-muted">Up to 12 letters or digits.{t?.used ? ` Already on ${t.used} expense line${t.used === 1 ? '' : 's'}.` : ''}</small>
        </Field>
        <Field label="Name *">
          <input className={`${SALON_INPUT} w-full ${bad('label')}`} maxLength={30} placeholder="Transport" value={label} onChange={(e) => { setLabel(e.target.value); setErr(null) }} />
          <small className="text-xs text-text-muted">What staff see, up to 30 characters.</small>
        </Field>
        {err && (
          <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg sm:col-span-2">
            {err.msg}
          </p>
        )}
      </div>
    </SalonModal>
  )
}
