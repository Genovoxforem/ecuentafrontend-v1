import { useState } from 'react'
import { salonPost } from '../salon.api'
import { Field, SALON_BTN, SALON_BTN_PRIMARY, SALON_INPUT, SalonModal } from './SalonUi'

// Payroll > Staff pay & PIN > Edit ("Pay & PIN · name" of the live app): base pay, days off (the same as everyone, or this person's own), the clock-in PIN and which
// of NAPSA, NHIMA and PAYE are taken off. Saves with staffPaySave and, when a PIN was typed, staffPinSet. Not run on the live salon.
export interface StaffPayRow {
  staff_id: number
  name: string
  has_pin: boolean
  base_salary: number
  overtime_rate: number
  off_days?: number[] | null
  no_statutory?: boolean
  stat?: { napsa: boolean; nhima: boolean; paye: boolean }
}
export interface OffRuleLike {
  mode: 'days' | 'count'
  days: number[]
  count: number
}
const WD_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const pad = (n: number) => String(n).padStart(2, '0')
const wdInMonth = (ym: string, rule: OffRuleLike, off: number[]) => {
  const [y, m] = ym.split('-').map(Number)
  const dim = new Date(y, m, 0).getDate()
  if (rule.mode === 'count') return Math.max(1, dim - Math.round((dim * (Number(rule.count) || 0)) / 7))
  let n = 0
  for (let i = 1; i <= dim; i++) if (!off.includes(new Date(y, m - 1, i).getDay())) n++
  return Math.max(1, n)
}
const ymAdd = (k: number) => {
  const t = new Date()
  const d = new Date(t.getFullYear(), t.getMonth() + k, 1)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}
const ymLabel = (ym: string) => new Date(`${ym}-01T12:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })

export function DayPicks({ value, onChange, label }: { value: number[]; onChange: (v: number[]) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {WD_NAMES.map((n, i) => (
        <label key={n} className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${value.includes(i) ? 'border-brand bg-brand/10 text-brand' : 'border-border text-text-muted'}`}>
          <input type="checkbox" className="sr-only" checked={value.includes(i)} onChange={(e) => onChange(e.target.checked ? [...value, i].sort() : value.filter((x) => x !== i))} />
          {value.includes(i) ? '✓ ' : ''}
          {n.slice(0, 3)}
        </label>
      ))}
    </div>
  )
}

export function StaffPayEditModal({ s, rule, onClose, onSaved }: { s: StaffPayRow; rule?: OffRuleLike; onClose: () => void; onSaved: (text: string) => void }) {
  const r: OffRuleLike = rule ?? { mode: 'days', days: [0], count: 1 }
  const [base, setBase] = useState(String(s.base_salary ?? ''))
  const [own, setOwn] = useState(s.off_days != null)
  const [off, setOff] = useState<number[]>(s.off_days ?? r.days)
  const [pin, setPin] = useState('')
  const [stat, setStat] = useState(s.stat ?? { napsa: !s.no_statutory, nhima: !s.no_statutory, paye: !s.no_statutory })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const save = async () => {
    setBusy(true)
    setErr('')
    try {
      await salonPost('staffPaySave', {
        staff_id: s.staff_id,
        base_salary: base || 0,
        overtime_rate: s.overtime_rate || 0,
        off_days: own ? off.join(',') : 'default',
        stat_napsa: stat.napsa ? 1 : 0,
        stat_nhima: stat.nhima ? 1 : 0,
        stat_paye: stat.paye ? 1 : 0,
      })
      if (pin) await salonPost('staffPinSet', { staff_id: s.staff_id, pin })
      onSaved(`Saved ${s.name}`)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save.')
    } finally {
      setBusy(false)
    }
  }
  const eff = own ? off : r.days
  const statNames = (['napsa', 'nhima', 'paye'] as const).filter((k) => stat[k]).map((k) => k.toUpperCase())
  return (
    <SalonModal
      title={`Pay & PIN · ${s.name}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={SALON_BTN} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={SALON_BTN_PRIMARY} disabled={busy} onClick={() => void save()}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Base pay per month (K)">
          <input type="number" step="0.01" className={`${SALON_INPUT} w-48`} value={base} onChange={(e) => setBase(e.target.value)} />
        </Field>
        {r.mode === 'days' ? (
          <div className="space-y-2">
            <div className="text-xs font-semibold text-text-muted">Day(s) off each week</div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={!own} onChange={(e) => { setOwn(!e.target.checked); if (!off.length) setOff(r.days) }} />
              Same as everyone ({r.days.map((i) => WD_NAMES[i]).join(', ') || 'none'})
            </label>
            {own && <DayPicks value={off} label={`Days off for ${s.name}`} onChange={setOff} />}
            <div className="text-xs text-text-muted">Working days: {[0, 1].map((k) => ymAdd(k)).map((ym) => `${ymLabel(ym)} ${wdInMonth(ym, r, eff)}`).join(' · ')}</div>
          </div>
        ) : (
          <p className="rounded-lg bg-surface-hover px-3 py-2 text-sm text-text-muted">
            Days off: {r.count} per week for everyone (Payroll setup).
            {s.off_days ? ` This person’s own day(s) off (${s.off_days.map((i) => WD_NAMES[i]).join(', ')}) are kept but not used; they apply again if the rule goes back to fixed days.` : ''} Working days:{' '}
            {[0, 1].map((k) => ymAdd(k)).map((ym) => `${ymLabel(ym)} ${wdInMonth(ym, r, [])}`).join(' · ')}.
          </p>
        )}
        <Field label={`${s.has_pin ? 'New PIN (leave blank to keep)' : 'PIN'} — 4 to 8 digits, used to clock in and to sign in on the till`}>
          <input type="password" inputMode="numeric" autoComplete="new-password" maxLength={8} className={`${SALON_INPUT} w-48`} value={pin} onChange={(e) => setPin(e.target.value.replace(/[^0-9]/g, ''))} />
        </Field>
        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold text-text-muted">Deductions for this person</legend>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['napsa', 'NAPSA'],
                ['nhima', 'NHIMA'],
                ['paye', 'PAYE tax'],
              ] as const
            ).map(([k, l]) => (
              <label key={k} className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${stat[k] ? 'border-brand bg-brand/10 text-brand' : 'border-border text-text-muted'}`}>
                <input type="checkbox" className="sr-only" checked={stat[k]} onChange={(e) => setStat({ ...stat, [k]: e.target.checked })} />
                {stat[k] ? '✓ ' : ''}
                {l}
              </label>
            ))}
          </div>
          <div className="text-xs text-text-muted">
            {statNames.length === 3 ? 'All three are taken off.' : statNames.length ? `Only ${statNames.join(' and ')} taken off.` : 'Exempt: nothing is taken off.'} Unticked = not deducted (employer share too).
          </div>
        </fieldset>
        <p className="text-xs text-text-muted">Commission % is set once on the Commissions page and is added automatically. NAPSA, NHIMA and PAYE are worked out with the rates set on the NAPSA, NHIMA, PAYE &amp; holidays tab.</p>
        {err && (
          <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
            {err}
          </p>
        )}
      </div>
    </SalonModal>
  )
}
