import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { salonPost } from '../salon.api'
import { useSalonQuery } from '../salon.queries'
import { Empty, Field, Panel, SALON_BTN, SALON_BTN_PRIMARY, SALON_INPUT, SalonModal, SalonPager, TD, TDR, TH, THR, Tag, money } from './SalonUi'

// Salon & Spa > Customer groups (classic #/customergroups): a group gives its clients a discount at checkout. action=clientGroups lists the groups
// ({groups, can_manage}); action=clientGroupMembers&id= lists the clients of one. New group / Edit save with clientGroupSave {id, label, discount_percent, applies_to},
// Switch on / Switch off / Delete with clientGroupState {id, do: on|off|delete} (each answers the new list). A group with clients can only be switched off.
interface Group {
  id: number
  label: string
  discount_percent: number
  applies_to: 'service' | 'product' | 'all' | string
  members: number
  active: boolean
}
interface GroupList {
  groups: Group[]
  can_manage: boolean
}
interface Member {
  id: number
  name: string
  code?: string | null
  phone?: string | null
  email?: string | null
}

const SCOPE: Record<string, string> = { service: 'services', product: 'products', all: 'services and products' }
const SCOPE_CHOICES: Array<[string, string, string]> = [
  ['service', 'Services only', 'Hair, nails and other services. Products sold on the same bill keep their price.'],
  ['product', 'Products only', 'Retail products. Services keep their price.'],
  ['all', 'Services and products', 'Everything on the bill.'],
]

function GroupForm({ g, onClose }: { g: Group | null; onClose: () => void }) {
  const qc = useQueryClient()
  const [f, setF] = useState({ label: g?.label ?? '', pct: g ? String(g.discount_percent) : '', scope: g?.applies_to ?? 'service' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<{ field: string; msg: string } | null>(null)
  const set = (k: keyof typeof f, v: string) => {
    setF((x) => ({ ...x, [k]: v }))
    setErr(null)
  }
  const bad = (k: string) => (err?.field === k ? 'border-danger-fg!' : '')
  const p = parseFloat(String(f.pct).replace(',', '.'))
  const ex = p > 0 && p < 100 ? Math.round(100 * p) / 100 : 0
  const save = async () => {
    if (!f.label.trim()) return setErr({ field: 'label', msg: 'Enter the group name, for example Platinum.' })
    if (!(p > 0 && p < 100)) return setErr({ field: 'discount_percent', msg: 'Enter the discount: more than 0% and less than 100%.' })
    setBusy(true)
    setErr(null)
    try {
      await salonPost('clientGroupSave', { id: g ? g.id : 0, label: f.label.trim(), discount_percent: p, applies_to: f.scope })
      await qc.invalidateQueries({ queryKey: ['salon'] })
      onClose()
    } catch (e) {
      setErr({ field: (e as { field?: string }).field ?? '', msg: e instanceof Error ? e.message : 'Could not save.' })
      setBusy(false)
    }
  }
  return (
    <SalonModal
      title={g ? `Edit customer group · ${g.label}` : 'New customer group'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={SALON_BTN} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={SALON_BTN_PRIMARY} disabled={busy} onClick={() => void save()}>
            {busy ? 'Saving…' : g ? 'Save changes' : 'Add group'}
          </button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Group name *">
          <input className={`${SALON_INPUT} w-full ${bad('label')}`} maxLength={64} placeholder="Platinum" value={f.label} onChange={(e) => set('label', e.target.value)} />
        </Field>
        <Field label="Discount % *">
          <input type="number" min="0.01" max="99.99" step="0.01" inputMode="decimal" className={`${SALON_INPUT} w-full ${bad('discount_percent')}`} placeholder="10" value={f.pct} onChange={(e) => set('pct', e.target.value)} />
        </Field>
        <fieldset className="space-y-2 sm:col-span-2">
          <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-text-muted">Applies to</legend>
          {SCOPE_CHOICES.map(([v, l, h]) => (
            <label key={v} className="flex cursor-pointer items-start gap-2 text-sm">
              <input type="radio" name="cg-scope" className="mt-1" checked={f.scope === v} onChange={() => set('scope', v)} />
              <span>
                <b>{l}</b>
                <span className="block text-xs text-text-muted">{h}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {ex > 0 && (
          <p className="text-xs text-text-muted sm:col-span-2">
            Example: 3 services for K100 and a product for K150 -{' '}
            {f.scope === 'service' ? `K${money((100 * ex) / 100)} off the services; the product stays K150.` : f.scope === 'product' ? `K${money((150 * ex) / 100)} off the product; the services stay K100.` : `K${money((250 * ex) / 100)} off the bill.`}
          </p>
        )}
        {g && g.members > 0 && (
          <p className="text-xs text-text-muted sm:col-span-2">
            {g.members} client{g.members === 1 ? ' is' : 's are'} in this group. A change applies to their bills from now on; bills already invoiced keep their discount.
          </p>
        )}
        {err && (
          <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg sm:col-span-2">
            {err.msg}
          </p>
        )}
      </div>
    </SalonModal>
  )
}

function Members({ g, onClose }: { g: Group; onClose: () => void }) {
  const q = useSalonQuery<{ clients: Member[] }>('clientGroupMembers', { id: g.id })
  const [s, setS] = useState('')
  const rows = useMemo(() => {
    const ql = s.trim().toLowerCase()
    return (q.data?.clients ?? []).filter((c) => !ql || [c.name, c.code, c.phone, c.email].join(' ').toLowerCase().includes(ql))
  }, [q.data, s])
  return (
    <SalonModal title={`Clients in ${g.label} (${g.discount_percent}%)`} onClose={onClose} footer={<button type="button" className={SALON_BTN} onClick={onClose}>Close</button>}>
      {q.data && q.data.clients.length > 8 && (
        <label className="relative mb-3 block">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
          <input type="search" placeholder="Name, code or phone…" aria-label="Search clients in this group" value={s} onChange={(e) => setS(e.target.value)} className={`${SALON_INPUT} w-full pl-9`} />
        </label>
      )}
      {q.isError ? (
        <p className="text-sm text-danger-fg">{q.error instanceof Error ? q.error.message : 'Unknown error.'}</p>
      ) : !q.data ? (
        <p className="text-sm text-text-muted">Loading…</p>
      ) : !rows.length ? (
        <p className="text-sm text-text-muted">{q.data.clients.length ? 'No client matches.' : 'No clients in this group.'}</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border">
              <th className={TH}>Client</th>
              <th className={TH}>Phone</th>
              <th className={TH}>Email</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} className="border-b border-border last:border-0">
                <td className={TD}>
                  <b>{c.name}</b>
                  {c.code && <span className="ml-2 font-mono text-xs text-text-muted">{c.code}</span>}
                </td>
                <td className={TD}>{c.phone || '—'}</td>
                <td className={TD}>{c.email || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </SalonModal>
  )
}

export function SalonCustomerGroups() {
  const list = useSalonQuery<GroupList>('clientGroups')
  const [q, setQ] = useState('')
  const [show, setShow] = useState<'all' | 'on' | 'off'>('all')
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(25)
  const [mem, setMem] = useState<Group | null>(null)
  const [edit, setEdit] = useState<Group | 'new' | null>(null)
  const [ask, setAsk] = useState(0)
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const qc = useQueryClient()
  const d = list.data
  const can = !!d?.can_manage
  const state = async (g: Group, what: 'on' | 'off' | 'delete') => {
    setBusy(what + g.id)
    setNote(null)
    try {
      await salonPost('clientGroupState', { id: g.id, do: what })
      await qc.invalidateQueries({ queryKey: ['salon'] })
      setAsk(0)
      setNote({ ok: true, text: what === 'delete' ? `Deleted: ${g.label}` : `${what === 'on' ? 'Switched on' : 'Switched off'}: ${g.label}` })
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : 'Could not save.' })
    } finally {
      setBusy('')
    }
  }
  const cols = can ? 6 : 5
  const ql = q.trim().toLowerCase()
  const rows = d ? d.groups.filter((g) => (show === 'all' || (show === 'on' ? g.active : !g.active)) && (!ql || g.label.toLowerCase().includes(ql))) : undefined
  const pages = rows ? Math.max(1, Math.ceil(rows.length / limit)) : 1
  const pg = Math.min(page, pages)
  const shown = rows?.slice((pg - 1) * limit, pg * limit)

  return (
    <div className="space-y-4">
      {mem && <Members g={mem} onClose={() => setMem(null)} />}
      {edit && <GroupForm g={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
      <Panel>
        {can && (
          <div className="flex justify-end border-b border-border bg-surface-alt px-4 py-3">
            <button type="button" className={SALON_BTN_PRIMARY} onClick={() => setEdit('new')}>
              <Plus size={14} /> New group
            </button>
          </div>
        )}
        <div className="space-y-3 p-4">
          <p className="text-sm text-text-muted">
            Clients in a group get its discount automatically at checkout, for example Platinum 15% or Silver 5%. The invoice shows it as a discount on each item, so ZRA gets the full price, the discount and the tax on the lower amount.
            {d && !d.can_manage ? ' Only someone with "Apply discounts" can change the groups.' : ''}
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <label className="relative w-72">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
              <input type="search" placeholder="Group name…" aria-label="Search customer groups" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} className={`${SALON_INPUT} w-full pl-9`} />
            </label>
            <Field label="Show">
              <select value={show} onChange={(e) => { setShow(e.target.value as typeof show); setPage(1) }} className={SALON_INPUT}>
                <option value="all">All</option>
                <option value="on">Switched on</option>
                <option value="off">Switched off</option>
              </select>
            </Field>
          </div>
          {note && (
            <p role={note.ok ? 'status' : 'alert'} className={`rounded-lg px-3 py-2 text-sm ${note.ok ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg'}`}>
              {note.text}
            </p>
          )}
        </div>
        <div className="overflow-x-auto border-t border-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-alt">
                <th className={TH}>Group</th>
                <th className={THR}>Discount</th>
                <th className={TH}>Applies to</th>
                <th className={THR}>Clients</th>
                <th className={TH}>Status</th>
                {can && (
                  <th className={TH}>
                    <span className="sr-only">Actions</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {list.isError ? (
                <tr>
                  <td colSpan={cols}>
                    <Empty big="Couldn't load the customer groups" text={list.error instanceof Error ? list.error.message : 'Unknown error.'} />
                  </td>
                </tr>
              ) : !shown ? (
                <tr>
                  <td colSpan={cols}>
                    <Empty big="Loading customer groups…" />
                  </td>
                </tr>
              ) : !shown.length ? (
                <tr>
                  <td colSpan={cols}>
                    <Empty big={d && d.groups.length ? 'No groups match.' : 'No customer groups yet.'} />
                    {d && d.groups.length === 0 && can && (
                      <p className="-mt-6 pb-6 text-center text-sm">
                        <button type="button" className="font-medium text-brand hover:underline" onClick={() => setEdit('new')}>
                          Create the first one
                        </button>
                      </p>
                    )}
                    {d && d.groups.length > 0 && (
                      <p className="-mt-6 pb-6 text-center text-sm">
                        <button type="button" className="text-brand hover:underline" onClick={() => { setQ(''); setShow('all'); setPage(1) }}>
                          Show all groups
                        </button>
                      </p>
                    )}
                  </td>
                </tr>
              ) : (
                shown.map((g) => (
                  <tr key={g.id} className={`border-b border-border last:border-0 ${g.active ? '' : 'opacity-60'}`}>
                    <td className={TD}>
                      <b>{g.label}</b>
                    </td>
                    <td className={TDR}>
                      <b>{g.discount_percent}%</b>
                    </td>
                    <td className={TD}>{SCOPE[g.applies_to] ?? g.applies_to}</td>
                    <td className={TDR}>
                      {g.members ? (
                        <button type="button" className="text-brand hover:underline" aria-label={`Show the ${g.members} client${g.members === 1 ? '' : 's'} in ${g.label}`} onClick={() => setMem(g)}>
                          {g.members} client{g.members === 1 ? '' : 's'}
                        </button>
                      ) : (
                        <span className="text-text-muted">None</span>
                      )}
                    </td>
                    <td className={TD}>{g.active ? <Tag tone="ok">On</Tag> : <Tag>Off</Tag>}</td>
                    {can && (
                      <td className={`${TD} whitespace-nowrap text-right`}>
                        {ask === g.id ? (
                          <span role="group" aria-label={`Delete ${g.label}?`} className="inline-flex gap-1">
                            <button type="button" disabled={!!busy} className="rounded-lg px-2 py-1.5 text-sm font-medium text-danger-fg hover:bg-danger-bg" onClick={() => void state(g, 'delete')}>
                              {busy === `delete${g.id}` ? 'Deleting…' : 'Delete'}
                            </button>
                            <button type="button" className="rounded-lg px-2 py-1.5 text-sm hover:bg-surface-hover" onClick={() => setAsk(0)}>
                              Keep
                            </button>
                          </span>
                        ) : (
                          <>
                            <button type="button" disabled={!!busy} aria-label={`Edit ${g.label}`} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm font-medium hover:bg-surface-hover" onClick={() => setEdit(g)}>
                              <Pencil size={13} /> Edit
                            </button>
                            <button type="button" disabled={!!busy} className="rounded-lg px-2 py-1.5 text-sm font-medium hover:bg-surface-hover" onClick={() => void state(g, g.active ? 'off' : 'on')}>
                              {busy === `${g.active ? 'off' : 'on'}${g.id}` ? '…' : g.active ? 'Switch off' : 'Switch on'}
                            </button>
                            {g.members ? (
                              <span className="inline-block w-8" title={`${g.members} client${g.members === 1 ? '' : 's'} in it - it can only be switched off`} aria-hidden="true" />
                            ) : (
                              <button type="button" disabled={!!busy} aria-label={`Delete ${g.label}`} title="Delete" className="rounded-lg px-2 py-1.5 text-danger-fg hover:bg-danger-bg" onClick={() => setAsk(g.id)}>
                                <Trash2 size={14} />
                              </button>
                            )}
                          </>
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
