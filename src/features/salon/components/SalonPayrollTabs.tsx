import { useState } from 'react'
import { Search } from 'lucide-react'
import { useSalonQuery } from '../salon.queries'
import { Empty, Panel, SalonModal, SALON_INPUT, SalonPager, TD, TDR, TH, THR, fmtDT, money } from './SalonUi'

// Payroll attendance devices and device IDs (classic AttendanceDevices), read side only: the device answer (action=deviceList). Adding / editing /
// testing / removing devices or setting a person's device ID are writes and are not wired yet. The Setup tab is in SalonPayrollSetup.tsx.
const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const NOTE = 'Saving is not wired yet'
const SAVE = 'rounded-lg border border-border bg-surface px-4 py-2 text-sm font-semibold text-text disabled:opacity-60'
interface Device {
  id: number
  name: string
  ip: string
  port: string
  active: boolean
  brand: number
  brand_label: string
  https: boolean
  mode: string
  last_sync: string | null
  last_error: string | null
  status: string
  push_url: string | null
}
interface DevStaff {
  id: number
  name: string
  user_id: number | null
  login: string | null
  uid: string
  device_id: number
}
const STATUS: Record<string, [string, string]> = {
  online: ['Online', 'bg-success-bg text-success-fg'],
  idle: ['Idle', 'bg-warning-bg text-warning-fg'],
  offline: ['Offline', 'bg-danger-bg text-danger-fg'],
}
const ACT = 'rounded-lg px-2 py-1.5 text-sm font-medium text-text-muted opacity-60'
const seg = (on: boolean) => `px-3 py-1.5 text-sm font-medium ${on ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`

export function SalonPayrollDevices({ view }: { view: 'devices' | 'ids' }) {
  const q = useSalonQuery<{ available: boolean; devices: Device[]; staff: DevStaff[] }>('deviceList')
  const [text, setText] = useState('')
  const [f, setF] = useState('')
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const d = q.data
  const title = view === 'devices' ? 'Attendance devices' : 'Staff device IDs'
  if (q.isError) return <Panel title={title}><Empty big="Couldn't load the devices" text={q.error instanceof Error ? q.error.message : 'Unknown error.'} /></Panel>
  if (!d) return <Panel title={title}><Empty big="Loading…" /></Panel>
  if (!d.available) return <Panel title={title}><Empty big="Payroll devices are not set up on this system, so they cannot be managed here." /></Panel>
  const ql = text.toLowerCase()
  const devs = d.devices.filter((x) => (!ql || `${x.name} ${x.ip}`.toLowerCase().includes(ql)) && (!f || (f === 'zk' ? x.brand === 1 : f === 'hik' ? x.brand === 2 : x.status !== 'online')))
  const staff = d.staff.filter((x) => (!ql || `${x.name} ${x.login ?? ''} ${x.uid}`.toLowerCase().includes(ql)) && (!f || (f === 'set' ? !!(x.uid && x.device_id) : f === 'missing' ? !!x.user_id && !(x.uid && x.device_id) : !x.user_id)))
  const list = view === 'devices' ? devs : staff
  const pages = Math.max(1, Math.ceil(list.length / limit))
  const pg = Math.min(page, pages)
  const chips: Array<[string, string, number?]> =
    view === 'devices'
      ? [['', 'All'], ['zk', 'ZKTeco', d.devices.filter((x) => x.brand === 1).length], ['hik', 'Hikvision', d.devices.filter((x) => x.brand === 2).length], ['off', 'Not online', d.devices.filter((x) => x.status !== 'online').length]]
      : [['', 'All'], ['set', 'ID set', d.staff.filter((x) => x.uid && x.device_id).length], ['missing', 'No ID yet', d.staff.filter((x) => x.user_id && !(x.uid && x.device_id)).length], ['nouser', 'Not linked', d.staff.filter((x) => !x.user_id).length]]
  return (
    <Panel
      title={title}
      action={
        view === 'devices' ? (
          <button type="button" disabled title={NOTE} className={SAVE}>
            + Add device
          </button>
        ) : undefined
      }
    >
      <p className="px-4 pt-3 text-sm text-text-muted">{view === 'devices' ? 'Fingerprint / face terminals (ZKTeco, Hikvision).' : 'The ID each person has on the device (their enrolment number). Punches are matched by this ID and device.'}</p>
      <div className="flex flex-wrap items-center gap-3 border-b border-border p-4">
        <label className="relative w-64">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
          <input type="search" placeholder={view === 'devices' ? 'Search name or IP…' : 'Search staff, user or ID…'} aria-label={view === 'devices' ? 'Search devices' : 'Search staff'} value={text} onChange={(e) => { setText(e.target.value); setPage(1) }} className={`${SALON_INPUT} w-full pl-9`} />
        </label>
        <div role="group" aria-label="Filter" className="ml-auto inline-flex overflow-hidden rounded-lg border border-border">
          {chips.map(([k, l, n]) => (
            <button key={k || 'all'} type="button" aria-pressed={f === k} className={seg(f === k)} onClick={() => { setF(k); setPage(1) }}>
              {l}
              {n ? <span className="ml-1.5 text-xs opacity-75">{n}</span> : null}
            </button>
          ))}
        </div>
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-surface-alt">
            {view === 'devices' ? (
              ['Device', 'Brand', 'Address', 'Mode', 'Status', ''].map((h, i) => (
                <th key={i} className={TH}>
                  {h}
                </th>
              ))
            ) : (
              ['Staff', 'User', 'Device', 'ID on device', ''].map((h, i) => (
                <th key={i} className={TH}>
                  {h}
                </th>
              ))
            )}
          </tr>
        </thead>
        <tbody>
          {!list.length ? (
            <tr>
              <td colSpan={6}>
                <Empty big={(view === 'devices' ? d.devices : d.staff).length ? 'Nothing matches.' : view === 'devices' ? 'No devices yet.' : 'No active staff.'} />
              </td>
            </tr>
          ) : view === 'devices' ? (
            (devs.slice((pg - 1) * limit, pg * limit)).map((dv) => {
              const st = STATUS[dv.status]
              return (
                <tr key={dv.id} className="border-b border-border last:border-0">
                  <td className={TD}>
                    <b>{dv.name}</b>
                    {!dv.active && <span className="ml-2 rounded-full bg-surface-hover px-2 py-0.5 text-xs text-text-muted">Inactive</span>}
                    {dv.last_error && <div className="text-xs text-danger-fg">{dv.last_error}</div>}
                  </td>
                  <td className={TD}>{dv.brand_label}</td>
                  <td className={`${TD} text-text-muted`}>
                    {dv.https ? 'https://' : ''}
                    {dv.ip}:{dv.port}
                  </td>
                  <td className={TD}>{dv.mode === 'push' ? 'Push (device sends)' : 'Pull (we fetch)'}</td>
                  <td className={TD}>
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold ${st ? st[1] : 'bg-surface-hover text-text'}`}>
                      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
                      {st ? st[0] : 'No contact yet'}
                    </span>
                    {dv.last_sync && <div className="text-xs text-text-muted">{fmtDT(dv.last_sync)}</div>}
                  </td>
                  <td className={`${TD} whitespace-nowrap text-right`} title={NOTE}>
                    {dv.brand === 2 && <span className={ACT}>Test</span>}
                    <span className={ACT}>Edit</span>
                    <span className={ACT}>Remove</span>
                  </td>
                </tr>
              )
            })
          ) : (
            staff.slice((pg - 1) * limit, pg * limit).map((s) => (
              <tr key={s.id} className="border-b border-border last:border-0">
                <td className={TD}>
                  <b>{s.name}</b>
                </td>
                <td className={`${TD} text-text-muted`}>{s.login || <span className="text-warning-fg">not linked</span>}</td>
                <td className={TD}>
                  {s.user_id ? (
                    <select disabled className={`${SALON_INPUT} w-full max-w-md disabled:cursor-default disabled:opacity-100`} aria-label={`Device for ${s.name}`} value={s.device_id ? String(s.device_id) : ''} onChange={() => undefined}>
                      <option value="">—</option>
                      {d.devices.map((dv) => (
                        <option key={dv.id} value={String(dv.id)}>
                          {dv.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    '—'
                  )}
                </td>
                <td className={TD}>{s.user_id ? <input readOnly disabled className={`${SALON_INPUT} w-36 disabled:cursor-default disabled:opacity-100`} aria-label={`Device ID for ${s.name}`} placeholder="e.g. 12" value={s.uid || ''} /> : ''}</td>
                <td className={`${TD} text-right`}>{s.user_id ? <span className={ACT} title={NOTE}>Save</span> : null}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      <SalonPager page={pg} pages={pages} limit={limit} total={list.length} onPage={setPage} onLimit={(n) => { setLimit(n); setPage(1) }} sizes={[10, 25, 50]} />
    </Panel>
  )
}

// Pay history of one person (action=staffPayHistory): base pay and days off now, the paid months, and the changes saved to pay and days off.
interface History {
  name: string
  now: { base: number; own_off: boolean | null; off_days: number[] | null; working_days: number; stat: { napsa: boolean; nhima: boolean; paye: boolean } } | null
  off_rule: { mode: 'days' | 'count'; days: number[]; count: number }
  months: Array<{ month: string; base: number; off_days?: number[] | null; off_estimated?: boolean; working_days?: number; day_rate?: number; present?: number; absent?: number; gross?: number; net?: number; status?: string }>
  changes: Array<{ at: string; by?: string | null; base?: number | null; off?: number[] | 'default' | null; working_days?: number | null; stat?: Record<string, boolean> | null }>
}
const ymLabel = (ym: string) => new Date(`${ym}-01T12:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
export function PayHistoryModal({ staffId, name, onClose }: { staffId: number; name: string; onClose: () => void }) {
  const q = useSalonQuery<History>('staffPayHistory', { staff_id: staffId })
  const d = q.data
  const days = (v: number[] | 'default' | null | undefined, rule?: History['off_rule']) => (v === 'default' || v == null ? `Same as everyone${rule?.mode === 'days' ? ` (${rule.days.map((i) => WD[i].slice(0, 3)).join(', ')})` : ''}` : v.length ? v.map((i) => WD[i].slice(0, 3)).join(', ') : '—')
  return (
    <SalonModal wide title={`Pay history · ${name}`} onClose={onClose} footer={<button type="button" className={SAVE} onClick={onClose}>Close</button>}>
      {q.isError ? (
        <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
          {q.error instanceof Error ? q.error.message : 'Unknown error.'}
        </p>
      ) : !d ? (
        <Empty big="Loading…" />
      ) : (
        <div className="space-y-5">
          {d.now && (
            <div className="grid gap-4 rounded-xl border border-border p-4 sm:grid-cols-3">
              <div>
                <span className="block text-xs text-text-muted">Base pay now</span>
                <b>K{money(d.now.base)}</b>
              </div>
              <div>
                <span className="block text-xs text-text-muted">Days off now</span>
                <b>{d.off_rule.mode === 'count' ? `${d.off_rule.count} a week (any day)` : days(d.now.off_days ?? [])}</b>
              </div>
              <div>
                <span className="block text-xs text-text-muted">Working days this month</span>
                <b>{d.now.working_days}</b>
              </div>
            </div>
          )}
          <div>
            <h3 className="mb-2 text-sm font-bold text-text!">Month by month (paid months)</h3>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-alt">
                  <th className={TH}>Month</th>
                  <th className={THR}>Base pay</th>
                  <th className={TH}>Days off</th>
                  <th className={THR}>Working days</th>
                  <th className={THR}>Gross</th>
                  <th className={THR}>Net</th>
                </tr>
              </thead>
              <tbody>
                {d.months.length ? (
                  d.months.map((m) => (
                    <tr key={m.month} className="border-b border-border last:border-0">
                      <td className={`${TD} whitespace-nowrap`}>
                        <b>{ymLabel(m.month)}</b>
                      </td>
                      <td className={TDR}>{money(m.base)}</td>
                      <td className={TD}>{m.off_days ? days(m.off_days) : '—'}</td>
                      <td className={TDR}>{m.working_days ?? '—'}</td>
                      <td className={TDR}>{m.gross != null ? money(m.gross) : '—'}</td>
                      <td className={TDR}>{m.net != null ? money(m.net) : '—'}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className={`${TD} text-text-muted`}>
                      No paid months yet. A month shows here once it is paid on Month-end pay.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div>
            <h3 className="mb-2 text-sm font-bold text-text!">Changes to pay and days off</h3>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-alt">
                  <th className={TH}>Changed on</th>
                  <th className={TH}>By</th>
                  <th className={THR}>Base pay</th>
                  <th className={TH}>Days off / working days</th>
                  <th className={TH}>NAPSA, NHIMA, PAYE</th>
                </tr>
              </thead>
              <tbody>
                {d.changes.length ? (
                  d.changes.map((c, i) => (
                    <tr key={i} className="border-b border-border last:border-0">
                      <td className={`${TD} whitespace-nowrap`}>{fmtDT(c.at)}</td>
                      <td className={TD}>{c.by || '—'}</td>
                      <td className={TDR}>{c.base != null ? money(c.base) : '—'}</td>
                      <td className={TD}>{c.off != null ? days(c.off, d.off_rule) : c.working_days ? `${c.working_days} working days (typed, old way)` : '—'}</td>
                      <td className={TD}>{c.stat ? (['napsa', 'nhima', 'paye'].filter((k) => c.stat?.[k]).map((k) => k.toUpperCase()).join(', ') || 'Exempt') : '—'}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className={`${TD} text-text-muted`}>
                      No changes saved yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </SalonModal>
  )
}
