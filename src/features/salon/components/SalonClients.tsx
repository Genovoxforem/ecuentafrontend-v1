import { useState } from 'react'
import { Search } from 'lucide-react'
import { useSalonQuery } from '../salon.queries'
import { Empty, Panel, SALON_BTN, SALON_INPUT, SalonModal, StatusBadge, TD, TH, fmtD, money } from './SalonUi'

// Salon & Spa > Clients (classic #/clients): search the customer master (action=customerSearch) and open a client's profile (action=clientProfile):
// visits, spend, upcoming and past visits, package balances and notes. Read-only here: New client, saving notes and the Forms & photos tab are not wired yet.
interface Customer {
  id: number
  name: string
  tpin?: string | null
  phone?: string | null
  email?: string | null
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

export function SalonClients() {
  const [q, setQ] = useState('')
  const [submitted, setSubmitted] = useState<string | null>(null)
  const [sel, setSel] = useState<number | null>(null)
  const res = useSalonQuery<{ customers: Customer[] }>('customerSearch', { q: submitted ?? '', limit: 25 }, submitted !== null)
  return (
    <div className="space-y-4">
      <Panel title="Find a client">
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap gap-2">
            <input className={`${SALON_INPUT} w-full max-w-sm`} placeholder="Name, phone, email or TPIN…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && setSubmitted(q)} aria-label="Search clients" />
            <button type="button" className={SALON_BTN} onClick={() => setSubmitted(q)}>
              <Search size={14} /> Search
            </button>
          </div>
          {submitted !== null &&
            (res.isError ? (
              <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
                {res.error instanceof Error ? res.error.message : 'Unknown error.'}
              </p>
            ) : !res.data ? (
              <Empty big="Searching…" />
            ) : res.data.customers.length ? (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className={TH}>Name</th>
                    <th className={TH}>TPIN</th>
                    <th className={TH}>Phone</th>
                    <th className={TH}>Email</th>
                  </tr>
                </thead>
                <tbody>
                  {res.data.customers.map((r) => (
                    <tr key={r.id} onClick={() => setSel(r.id)} className="cursor-pointer border-b border-border last:border-0 hover:bg-surface-hover">
                      <td className={TD}>
                        <div className="flex items-center gap-2.5">
                          <Avatar name={r.name} size="sm" />
                          <b>{r.name}</b>
                        </div>
                      </td>
                      <td className={`${TD} font-mono`}>{r.tpin || <span className="text-text-muted">—</span>}</td>
                      <td className={TD}>{r.phone || <span className="text-text-muted">—</span>}</td>
                      <td className={TD}>{r.email || <span className="text-text-muted">—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty big="No matches." />
            ))}
        </div>
      </Panel>
      {sel != null && <ClientProfile socId={sel} onClose={() => setSel(null)} />}
    </div>
  )
}
