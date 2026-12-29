import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Pencil, Search } from 'lucide-react'
import { salonPost } from '../salon.api'
import { useSalonQuery } from '../salon.queries'
import { Empty, Field, Panel, SALON_BTN, SALON_BTN_PRIMARY, SALON_INPUT, SalonModal, SalonPager, StatusBadge, TD, TH, fmtD, money, useDebounced } from './SalonUi'

// Salon & Spa > Clients (classic #/clients): search the customer master (action=customerSearch) and open a client's profile (action=clientProfile):
// visits, spend, upcoming and past visits, package balances and notes. New client (customerCreate) and Edit (customerUpdate) save; saving notes and the Forms & photos tab are not wired yet.
interface Customer {
  id: number
  name: string
  tpin?: string | null
  phone?: string | null
  email?: string | null
  group?: string | null
}
interface Profile {
  client: { name: string; phone?: string | null; email?: string | null; town?: string | null }
  crm: { notes?: string | null; tags?: string | null; vip?: boolean; blocked?: boolean }
  stats: { visits: number; total_spend: number; no_shows: number; last_visit?: string | null }
  currency?: string
  upcoming: Array<{ id: number; date: string; start: string; status: string; total?: number; services: Array<{ label: string }> }>
  history: Array<{ id: number; date: string; start: string; status: string; total?: number; services: Array<{ label: string; staff?: string | null }> }>
  entitlements: Array<{ label: string; state: string; expires_at?: string | null; balances: Array<{ service_id: number; remaining: number }> }>
}

function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  const s = size === 'lg' ? 'h-14 w-14 text-lg' : size === 'sm' ? 'h-7 w-7 text-xs' : 'h-9 w-9 text-sm'
  return <span className={`grid shrink-0 place-items-center rounded-full bg-brand/10 font-bold text-brand ${s}`}>{(name || '?').trim().slice(0, 1).toUpperCase()}</span>
}

function ClientProfile({ socId, onClose }: { socId: number; onClose: () => void }) {
  const q = useSalonQuery<Profile>('clientProfile', { soc_id: socId })
  const [tab, setTab] = useState<'overview' | 'packages' | 'notes'>('overview')
  const d = q.data
  return (
    <SalonModal wide title="Client profile" onClose={onClose}>
      {q.isError ? (
        <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
          {q.error instanceof Error ? q.error.message : 'Unknown error.'}
        </p>
      ) : !d ? (
        <Empty big="Loading client…" />
      ) : (
        <div className="space-y-4">
          <div className="flex items-start gap-4">
            <Avatar name={d.client.name} size="lg" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-lg font-bold text-text!">
                {d.client.name}
                {d.crm.vip && <span className="rounded-full bg-warning-bg px-2 py-0.5 text-xs text-warning-fg">VIP</span>}
                {d.crm.blocked && <span className="rounded-full bg-danger-bg px-2 py-0.5 text-xs text-danger-fg">Blocked</span>}
              </div>
              <div className="flex flex-wrap gap-x-4 text-sm text-text-muted">
                {d.client.phone && <span>{d.client.phone}</span>}
                {d.client.email && <span>{d.client.email}</span>}
                {d.client.town && <span>{d.client.town}</span>}
              </div>
              {(d.crm.tags ?? '').split(',').map((t) => t.trim()).filter(Boolean).length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {(d.crm.tags ?? '').split(',').map((t) => t.trim()).filter(Boolean).map((t) => (
                    <span key={t} className="rounded-full border border-border px-2 py-0.5 text-xs text-text-muted">
                      {t}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              [d.stats.visits, 'Visits'],
              [money(d.stats.total_spend), `Spent · ${d.currency ?? ''}`],
              [d.stats.no_shows, 'No-shows'],
              [d.stats.last_visit || '—', 'Last visit'],
            ].map(([v, l]) => (
              <div key={l as string} className="rounded-xl border border-border p-3">
                <div className="text-lg font-bold text-text!">{v}</div>
                <div className="text-xs text-text-muted">{l}</div>
              </div>
            ))}
          </div>
          <div className="inline-flex overflow-hidden rounded-lg border border-border" role="tablist">
            {(
              [
                ['overview', 'Overview'],
                ['packages', 'Packages'],
                ['notes', 'Notes'],
              ] as const
            ).map(([t, l]) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`px-3 py-2 text-sm font-medium ${tab === t ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`}>
                {l}
              </button>
            ))}
          </div>
          {tab === 'overview' && (
            <div className="space-y-4">
              <Panel title="Upcoming">
                {d.upcoming.length ? (
                  <div className="divide-y divide-border">
                    {d.upcoming.map((a) => (
                      <div key={a.id} className="flex items-center gap-3 px-4 py-3">
                        <span className="w-12 text-sm font-semibold text-text-muted">{a.start}</span>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-text!">{fmtD(a.date)}</div>
                          <div className="truncate text-xs text-text-muted">{a.services.map((x) => x.label).join(', ') || 'No services'}</div>
                        </div>
                        <StatusBadge status={a.status} />
                        <b className="text-sm">{money(a.total)}</b>
                      </div>
                    ))}
                  </div>
                ) : (
                  <Empty big="No upcoming visits." />
                )}
              </Panel>
              <Panel title="Recent visits">
                {d.history.length ? (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border">
                        <th className={TH}>Date</th>
                        <th className={TH}>Services · staff</th>
                        <th className={TH}>Status</th>
                        <th className={TH}>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.history.map((a) => (
                        <tr key={a.id} className="border-b border-border last:border-0">
                          <td className={TD}>
                            <b>{fmtD(a.date)}</b>
                            <div className="text-xs text-text-muted">{a.start}</div>
                          </td>
                          <td className={TD}>{a.services.map((x) => x.label + (x.staff ? ` · ${x.staff}` : '')).join(', ') || '—'}</td>
                          <td className={TD}>
                            <StatusBadge status={a.status} />
                          </td>
                          <td className={TD}>
                            <b>{money(a.total)}</b>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <Empty big="No past visits yet." />
                )}
              </Panel>
            </div>
          )}
          {tab === 'packages' &&
            (d.entitlements.length ? (
              d.entitlements.map((en) => (
                <Panel key={`${en.label}${en.expires_at}`} title={`${en.label} · ${en.state}`} action={en.expires_at ? <span className="text-xs text-text-muted">expires {en.expires_at}</span> : undefined}>
                  {en.balances.length ? (
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border">
                          <th className={TH}>Service</th>
                          <th className={TH}>Remaining</th>
                        </tr>
                      </thead>
                      <tbody>
                        {en.balances.map((b) => (
                          <tr key={b.service_id}>
                            <td className={TD}>#{b.service_id}</td>
                            <td className={TD}>
                              <b>{b.remaining}</b>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <Empty big="No balances." />
                  )}
                </Panel>
              ))
            ) : (
              <Empty big="No packages for this client." />
            ))}
          {tab === 'notes' && (
            <div className="space-y-2 text-sm">
              <div className="text-xs font-semibold text-text-muted">Notes</div>
              <p className="whitespace-pre-wrap rounded-xl border border-border p-3 text-text!">{d.crm.notes || '—'}</p>
            </div>
          )}
        </div>
      )}
    </SalonModal>
  )
}

const TPIN_OK = (v: string) => /^[0-9]{10}$/.test(v)
const SCOPE: Record<string, string> = { service: 'services', product: 'products', all: 'services and products' }

// Edit name, phone, email or TPIN of a client (customerUpdate). Invoices already sent to ZRA keep the details they were issued with.
function EditClient({ c, onClose, onDone }: { c: Customer; onClose: () => void; onDone: () => void }) {
  const had = !!c.tpin
  const [f, setF] = useState({ name: c.name, phone: c.phone ?? '', email: c.email ?? '', tpin: c.tpin ?? '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const tpinOk = TPIN_OK(f.tpin) || (!had && f.tpin === '')
  const save = async () => {
    if (!f.name.trim()) return setErr('A name is required.')
    if (!tpinOk) return setErr('TPIN must be exactly 10 digits.')
    setBusy(true)
    setErr('')
    try {
      await salonPost('customerUpdate', { id: c.id, name: f.name.trim(), phone: f.phone.trim(), email: f.email.trim(), tpin: f.tpin })
      onDone()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save.')
      setBusy(false)
    }
  }
  const w = `${SALON_INPUT} w-full`
  return (
    <SalonModal
      title={`Edit client · ${c.name}`}
      onClose={() => !busy && onClose()}
      footer={
        <>
          <button type="button" className={SALON_BTN} disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={SALON_BTN_PRIMARY} disabled={busy || !f.name.trim() || !tpinOk} onClick={() => void save()}>
            {busy ? 'Saving…' : 'Save changes'}
          </button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name *">
          <input className={w} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="Phone">
          <input className={w} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        </Field>
        <Field label="Email">
          <input className={w} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        </Field>
        <Field label={had ? 'TPIN *' : 'TPIN'}>
          <input className={w} inputMode="numeric" maxLength={10} placeholder="10 digits" value={f.tpin} onChange={(e) => setF({ ...f, tpin: e.target.value.replace(/[^0-9]/g, '').slice(0, 10) })} />
          <small className={f.tpin && !tpinOk ? 'text-danger-fg' : 'text-text-muted'}>{f.tpin.length}/10 digits</small>
        </Field>
      </div>
      <p className="mt-3 text-xs text-text-muted">Invoices already sent to ZRA keep the details they were issued with. New invoices use the updated details.</p>
      {err && (
        <p role="alert" className="mt-3 rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
          {err}
        </p>
      )}
    </SalonModal>
  )
}

// "New client": name, phone, email, TPIN (required, 10 digits) and, when the user can manage groups, an optional customer group.
function NewClient({ onCreated }: { onCreated: (id: number) => void }) {
  const groups = useSalonQuery<{ can_manage?: boolean; groups: Array<{ id: number; label: string; discount_percent: number; applies_to: string; active: boolean }> }>('clientGroups')
  const opts = groups.data?.can_manage ? groups.data.groups.filter((g) => g.active) : []
  const BLANK = { name: '', phone: '', email: '', tpin: '', group_id: '' }
  const [f, setF] = useState(BLANK)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const ok = TPIN_OK(f.tpin)
  const create = async () => {
    if (!f.name.trim()) return setMsg({ ok: false, text: 'A name is required.' })
    if (!ok) return setMsg({ ok: false, text: 'TPIN is required and must be exactly 10 digits.' })
    setBusy(true)
    setMsg(null)
    try {
      const d = await salonPost<{ id: number; group?: string }>('customerCreate', { ...f })
      setMsg({ ok: true, text: `Client created (#${d.id})${d.group ? ` in ${d.group}` : ''}` })
      setF(BLANK)
      onCreated(d.id)
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not save.' })
    } finally {
      setBusy(false)
    }
  }
  const w = `${SALON_INPUT} w-full`
  return (
    <Panel flat title="New client">
      <div className="space-y-3 p-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Name">
            <input className={w} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </Field>
          <Field label="Phone">
            <input className={w} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
          </Field>
          <Field label="Email">
            <input className={w} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          </Field>
          <Field label="TPIN *">
            <input className={w} inputMode="numeric" maxLength={10} required placeholder="10 digits" value={f.tpin} onChange={(e) => setF({ ...f, tpin: e.target.value.replace(/[^0-9]/g, '').slice(0, 10) })} />
            <small className={f.tpin && !ok ? 'text-danger-fg' : 'text-text-muted'}>{f.tpin.length}/10 digits</small>
          </Field>
          {opts.length > 0 && (
            <Field label="Customer group (optional)">
              <select className={w} value={f.group_id} onChange={(e) => setF({ ...f, group_id: e.target.value })}>
                <option value="">No group</option>
                {opts.map((g) => (
                  <option key={g.id} value={g.id}>{`${g.label} · ${g.discount_percent}% off ${SCOPE[g.applies_to] ?? g.applies_to}`}</option>
                ))}
              </select>
            </Field>
          )}
        </div>
        <p className="text-xs text-text-muted">Clients are saved in the customer list used for invoices.</p>
        {msg && (
          <p role={msg.ok ? 'status' : 'alert'} className={`rounded-lg px-3 py-2 text-sm ${msg.ok ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg'}`}>
            {msg.text}
          </p>
        )}
        <button type="button" className={SALON_BTN_PRIMARY} disabled={busy || !f.name.trim() || !ok} onClick={() => void create()}>
          {busy ? 'Creating…' : 'Create client'}
        </button>
      </div>
    </Panel>
  )
}

export function SalonClients() {
  const qc = useQueryClient()
  const [editing, setEditing] = useState<Customer | null>(null)
  const refresh = () => void qc.invalidateQueries({ queryKey: ['salon', 'customerSearch'] })
  // Live: the list loads on open (every client, 25 a page) and narrows as you type (300 ms), with a pager.
  const [q, setQ] = useState('')
  const term = useDebounced(q, 300).trim()
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(25)
  const [sel, setSel] = useState<number | null>(null)
  const res = useSalonQuery<{ customers: Customer[]; pagination?: { page: number; limit: number; total: number; pages: number } }>('customerSearch', { q: term, page, limit })
  const p = res.data?.pagination
  return (
    <div className="space-y-4">
      <Panel title="Find a client">
        <div className="p-4">
          <label className="relative block w-full max-w-md">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
            <input type="search" autoComplete="off" className={`${SALON_INPUT} w-full pl-9`} placeholder="Search by name, phone, email or TPIN…" aria-label="Search clients" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} />
          </label>
        </div>
        <div>
          {res.isError ? (
            <p role="alert" className="mx-4 mb-4 rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
              {res.error instanceof Error ? res.error.message : 'Unknown error.'}
            </p>
          ) : !res.data ? (
            <p className="px-4 pb-4 text-xs text-text-muted">Loading clients…</p>
          ) : res.data.customers.length ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className={TH}>Name</th>
                  <th className={TH}>TPIN</th>
                  <th className={TH}>Phone</th>
                  <th className={TH}>Email</th>
                  <th className={TH}>
                    <span className="sr-only">Edit</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {res.data.customers.map((r) => (
                  <tr key={r.id} onClick={() => setSel(r.id)} className="cursor-pointer border-b border-border last:border-0 hover:bg-surface-hover">
                    <td className={TD}>
                      <div className="flex items-center gap-2.5">
                        <Avatar name={r.name} size="sm" />
                        <b>{r.name}</b>
                        {r.group && <span className="rounded-full bg-brand/10 px-2 py-0.5 text-xs font-medium text-brand">{r.group}</span>}
                      </div>
                    </td>
                    <td className={`${TD} font-mono`}>{r.tpin || <span className="text-text-muted">—</span>}</td>
                    <td className={TD}>{r.phone || <span className="text-text-muted">—</span>}</td>
                    <td className={TD}>{r.email || <span className="text-text-muted">—</span>}</td>
                    <td className={`${TD} whitespace-nowrap text-right`}>
                      <button type="button" title="Edit name, phone, email or TPIN" aria-label={`Edit ${r.name}`} className={SALON_BTN} onClick={(e) => { e.stopPropagation(); setEditing(r) }}>
                        <Pencil size={13} /> Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty big={term ? 'No matches.' : 'No clients yet.'} />
          )}
        </div>
        {p && <SalonPager page={p.page} pages={p.pages} limit={p.limit} total={p.total} onPage={setPage} onLimit={(n) => { setLimit(n); setPage(1) }} sizes={[10, 25, 50, 100]} />}
      </Panel>
      <NewClient onCreated={(id) => { setSel(id); refresh() }} />
      {editing && <EditClient c={editing} onClose={() => setEditing(null)} onDone={() => { setEditing(null); refresh() }} />}
      {sel != null && <ClientProfile socId={sel} onClose={() => setSel(null)} />}
    </div>
  )
}
