import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { salonPost } from '../salon.api'
import { useSalonQuery } from '../salon.queries'
import { Empty, Field, Panel, QueryGate, SALON_BTN, SALON_BTN_PRIMARY, SALON_INPUT, TD, TH } from './SalonUi'

// Salon & Spa > Resources (classic #/resources): "Add a resource" (resourceSave) and "All resources" (resourceList). Rooms, chairs and equipment a service can need;
// a resource that is turned off can no longer be booked. The Branch box shows only when the salon has more than one branch.
interface Resource {
  id: number
  label: string
  kind: string
  branch_id?: number | null
  capacity?: number
  cleaning_minutes: number
  active: boolean
}
const BADGE = 'inline-block rounded-full px-2 py-0.5 text-xs font-medium'
const KINDS: Array<[string, string]> = [['room', 'Room'], ['chair', 'Chair'], ['equipment', 'Equipment']]
const blank = { id: 0, branch_id: '', kind: 'room', label: '', capacity: '1', cleaning_minutes: '10' }

export function SalonResources() {
  const qc = useQueryClient()
  const list = useSalonQuery<{ resources: Resource[] }>('resourceList')
  const branches = useSalonQuery<{ branches: Array<{ id: number; label: string }> }>('branches')
  const blist = branches.data?.branches ?? []
  const [f, setF] = useState(blank)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const rows = list.data?.resources ?? []
  const save = async (params: Record<string, string | number>, done: string) => {
    setBusy(true)
    setMsg(null)
    try {
      await salonPost('resourceSave', params)
      setMsg({ ok: true, text: done })
      await qc.invalidateQueries({ queryKey: ['salon', 'resourceList'] })
      return true
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not save.' })
      return false
    } finally {
      setBusy(false)
    }
  }
  const submit = async () => {
    if (!f.label.trim()) return setMsg({ ok: false, text: 'A label is required.' })
    if (await save({ ...(f.id ? { id: f.id } : {}), branch_id: f.branch_id, kind: f.kind, label: f.label, capacity: f.capacity, cleaning_minutes: f.cleaning_minutes }, 'Resource saved')) setF({ ...blank, branch_id: f.branch_id })
  }
  const toggle = (r: Resource) =>
    void save({ id: r.id, branch_id: r.branch_id ?? '', kind: r.kind, label: r.label, capacity: r.capacity ?? 1, cleaning_minutes: r.cleaning_minutes, active: r.active ? 0 : 1 }, r.active ? `${r.label} turned off: it can no longer be booked` : `${r.label} turned on`)
  return (
    <div className="space-y-4">
      <Panel flat title={f.id ? `Change ${f.label}` : 'Add a resource'}>
        <div className="p-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {blist.length > 1 && (
              <Field label="Branch">
                <select className={`${SALON_INPUT} w-full`} value={f.branch_id} onChange={(e) => setF({ ...f, branch_id: e.target.value })}>
                  <option value="">Select…</option>
                  {blist.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Field label="Kind">
              <select aria-label="Kind" className={`${SALON_INPUT} w-full`} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
                {KINDS.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Label">
              <input className={`${SALON_INPUT} w-full`} placeholder="Room 1" value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} />
            </Field>
            <Field label="Cleaning (min)">
              <input className={`${SALON_INPUT} w-full`} inputMode="numeric" value={f.cleaning_minutes} onChange={(e) => setF({ ...f, cleaning_minutes: e.target.value })} />
            </Field>
          </div>
          {msg && (
            <p role={msg.ok ? 'status' : 'alert'} className={`mt-3 rounded-lg px-3 py-2 text-sm ${msg.ok ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg'}`}>
              {msg.text}
            </p>
          )}
          <div className="mt-4 flex gap-2">
            {f.id ? (
              <button type="button" className={SALON_BTN} onClick={() => { setF({ ...blank, branch_id: f.branch_id }); setMsg(null) }}>
                Cancel
              </button>
            ) : null}
            <button type="button" className={SALON_BTN_PRIMARY} disabled={busy} onClick={() => void submit()}>
              {f.id ? 'Save changes' : 'Save'}
            </button>
          </div>
        </div>
      </Panel>
      <QueryGate q={list} label="Loading…">
        <Panel title="All resources">
          {rows.length ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-alt">
                  <th className={TH}>Label</th>
                  <th className={TH}>Kind</th>
                  <th className={TH}>Cleaning</th>
                  <th className={TH}>Status</th>
                  <th className={TH}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-border last:border-0">
                    <td className={TD}>
                      <b>{r.label}</b>
                    </td>
                    <td className={TD}>
                      <span className={`${BADGE} bg-warning-bg text-warning-fg`}>{r.kind}</span>
                    </td>
                    <td className={`${TD} text-text-muted`}>{r.cleaning_minutes} min</td>
                    <td className={TD}>{r.active ? <span className={`${BADGE} bg-success-bg text-success-fg`}>Active</span> : <span className={`${BADGE} bg-surface-hover text-text-muted`}>Off</span>}</td>
                    <td className={`${TD} whitespace-nowrap text-right`}>
                      <button
                        type="button"
                        className="rounded-lg px-2 py-1.5 text-sm font-medium text-text hover:bg-surface-hover"
                        onClick={() => {
                          setF({ id: r.id, branch_id: String(r.branch_id ?? ''), kind: r.kind, label: r.label, capacity: String(r.capacity ?? 1), cleaning_minutes: String(r.cleaning_minutes) })
                          setMsg(null)
                          document.querySelector('.salon-main')?.scrollTo({ top: 0 })
                        }}
                      >
                        Edit
                      </button>
                      <button type="button" disabled={busy} className="rounded-lg px-2 py-1.5 text-sm font-medium text-text hover:bg-surface-hover disabled:opacity-50" onClick={() => toggle(r)}>
                        {r.active ? 'Turn off' : 'Turn on'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty big="No resources yet." />
          )}
        </Panel>
      </QueryGate>
    </div>
  )
}
