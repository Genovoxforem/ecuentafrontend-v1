import { useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Plus, X } from 'lucide-react'
import { salonPost } from '../salon.api'
import { useSalonQuery } from '../salon.queries'
import { DayPicks } from './SalonPayrollEdit'
import { Empty, Field, Panel, SALON_BTN, SALON_BTN_PRIMARY, SALON_INPUT, SalonModal, TD, TDR, TH, THR, fmtD, money } from './SalonUi'

// Payroll > NAPSA, NHIMA, PAYE & holidays (classic PayrollSetup). Reads action=payrollSetup; every save is one write that answers the refreshed setup:
// payrollSetupSave {part: statutory | paye | workdays | payout | overtime, …} and payrollHolidaySave {id, date, name, recurring | id, do:'delete'}.
// Copied from the live app; none of these saves has been run on the live salon.
interface Rule {
  code: string
  name: string
  employer: boolean
  basis: string
  rate: number
  ceiling: number | null
}
interface Band {
  to: number | null
  rate: number
}
interface Holiday {
  id: number
  date: string
  name: string
  recurring: boolean
  paid: boolean
}
interface OffRule {
  mode: 'days' | 'count'
  days: number[]
  count: number
}
interface Overtime {
  monthly_hours?: number
  ot_multiplier: number
  holiday_multiplier: number
  half_day_below: number
  half_day_mode?: string
}
interface Setup {
  rules: Record<string, Rule>
  year: number
  years: number[]
  bands: Band[]
  holidays: Holiday[]
  overtime: Overtime
  off_rule: OffRule
  payout?: { bank_id: number; paytype_id: number; options: { banks: Array<{ id: number; label: string; cash?: boolean }>; paytypes: Array<{ id: number; label: string }> } }
}
type Str = string | number | null | undefined
const SAVE = SALON_BTN_PRIMARY
const num = 'text-right'
const pad = (n: number) => String(n).padStart(2, '0')
const ymAdd = (k: number) => {
  const t = new Date()
  const d = new Date(t.getFullYear(), t.getMonth() + k, 1)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}
const ymLabel = (ym: string) => new Date(`${ym}-01T12:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
const wdInMonth = (ym: string, rule: { mode: string; count: Str }, off: number[]) => {
  const [y, m] = ym.split('-').map(Number)
  const dim = new Date(y, m, 0).getDate()
  if (rule.mode === 'count') return Math.max(1, dim - Math.round((dim * (Number(rule.count) || 0)) / 7))
  let n = 0
  for (let i = 1; i <= dim; i++) if (!off.includes(new Date(y, m - 1, i).getDay())) n++
  return Math.max(1, n)
}
const rule = (r: Setup['rules'], c: string): Partial<Rule> => r[c] ?? {}

function Fld({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block min-w-0 text-xs font-semibold text-text">
      <span className="mb-1.5 block">{label}</span>
      {children}
      {hint && <span className="mt-1 block font-normal text-text-muted">{hint}</span>}
    </label>
  )
}
const Alert = ({ text }: { text?: string }) =>
  text ? (
    <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
      {text}
    </p>
  ) : null

export function SalonPayrollSetup() {
  const [year, setYear] = useState(new Date().getFullYear())
  const q = useSalonQuery<Setup>('payrollSetup', { year })
  if (q.isError) return <Panel title="NAPSA, NHIMA, PAYE & holidays"><Empty big="Couldn't load the payroll setup" text={q.error instanceof Error ? q.error.message : 'Unknown error.'} /></Panel>
  if (!q.data) return <Panel title="NAPSA, NHIMA, PAYE & holidays"><Empty big="Loading…" /></Panel>
  return <SetupForm key={year} d={q.data} year={year} setYear={setYear} />
}

function SetupForm({ d, year, setYear }: { d: Setup; year: number; setYear: (y: number) => void }) {
  const qc = useQueryClient()
  const g = (c: string) => rule(d.rules, c)
  const [st, setSt] = useState<Record<string, Str>>({
    napsa_basis: g('NAPSA_EMP').basis === 'basic' ? 'basic' : 'gross',
    napsa_employee: g('NAPSA_EMP').rate,
    napsa_employer: g('NAPSA_EMPLOYER').rate,
    napsa_ceiling: g('NAPSA_EMP').ceiling ?? '',
    nhima_basis: g('NHIMA_EMP').basis === 'basic' ? 'basic' : 'gross',
    nhima_employee: g('NHIMA_EMP').rate,
    nhima_employer: g('NHIMA_EMPLOYER').rate,
    nhima_ceiling: g('NHIMA_EMP').ceiling ?? '',
  })
  const [ot, setOt] = useState<Record<string, Str>>({ ...d.overtime })
  const [wr, setWr] = useState<{ mode: 'days' | 'count'; days: number[]; count: Str }>({ ...d.off_rule })
  const [po, setPo] = useState({ bank_id: String(d.payout?.bank_id || ''), paytype_id: String(d.payout?.paytype_id || '') })
  const [bands, setBands] = useState<Array<{ to: Str; rate: Str }>>(d.bands.length ? d.bands.map((b) => ({ to: b.to ?? '', rate: b.rate })) : [{ to: '', rate: 0 }])
  const [hol, setHol] = useState<{ id: number; date: string; name: string; recurring: boolean } | null>(null)
  const [err, setErr] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState('')
  const [saved, setSaved] = useState('')

  const save = async (key: string, action: string, params: Record<string, unknown>) => {
    setBusy(key)
    setErr((v) => ({ ...v, [key]: '' }))
    setSaved('')
    try {
      const x = await salonPost<Setup>(action, params as never)
      qc.setQueryData(['salon', 'payrollSetup', { year }], x)
      void qc.invalidateQueries({ queryKey: ['salon', 'payrollMonth'] })
      void qc.invalidateQueries({ queryKey: ['salon', 'staffPayList'] })
      setSaved('Saved')
      return x
    } catch (e) {
      setErr((v) => ({ ...v, [key]: e instanceof Error ? e.message : 'Could not save.' }))
      return null
    } finally {
      setBusy('')
    }
  }
  const input = (o: Record<string, Str>, set: (v: Record<string, Str>) => void, k: string, ph?: string, extra: object = {}) => (
    <input type="number" step="any" min="0" className={`${SALON_INPUT} w-full ${num}`} placeholder={ph} aria-label={ph} value={o[k] ?? ''} onChange={(e) => set({ ...o, [k]: e.target.value })} {...extra} />
  )
  const basis = (k: string, label: string) => (
    <select aria-label={label} className={`${SALON_INPUT} w-full`} value={String(st[k])} onChange={(e) => setSt({ ...st, [k]: e.target.value })}>
      <option value="gross">Gross pay (base + commission + overtime − absent)</option>
      <option value="basic">Basic pay (base − absent)</option>
    </select>
  )
  const statRow = (name: string, p: 'napsa' | 'nhima') => (
    <div key={name} className="grid items-end gap-4 md:grid-cols-[5rem_2fr_1fr_1fr_1fr]">
      <b className="pb-3 text-sm text-text!">{name}</b>
      <Fld label="Worked out on">{basis(`${p}_basis`, `${name} worked out on`)}</Fld>
      <Fld label="Employee %">{input(st, setSt, `${p}_employee`, `${name} employee %`)}</Fld>
      <Fld label="Employer %">{input(st, setSt, `${p}_employer`, `${name} employer %`)}</Fld>
      <Fld label="Monthly limit per person (K)">{input(st, setSt, `${p}_ceiling`, 'no limit')}</Fld>
    </div>
  )

  const years = [...new Set([...d.years, new Date().getFullYear(), new Date().getFullYear() + 1, year])].sort((a, b) => b - a)
  const prevTo = (i: number) => (i === 0 ? 0 : parseFloat(String(bands[i - 1].to)) || 0)
  const bandErrs = bands
    .map((b, i) => {
      if (i < bands.length - 1 && !(parseFloat(String(b.to)) > prevTo(i))) return `Band ${i + 1}: "Up to" must be more than K${money(prevTo(i))}.`
      if (b.rate === '' || Number(b.rate) < 0 || Number(b.rate) > 100) return `Band ${i + 1}: enter a tax % from 0 to 100.`
      return ''
    })
    .filter(Boolean)
  let rem = 10000
  let tax = 0
  bands.forEach((b, i) => {
    if (rem <= 0) return
    const last = i === bands.length - 1
    const w = last ? rem : Math.min(rem, (parseFloat(String(b.to)) || 0) - prevTo(i))
    if (w > 0) {
      tax += (w * (Number(b.rate) || 0)) / 100
      rem -= w
    }
  })
  const hm = String(ot.half_day_mode || 'hours')
  const radio = (name: string, on: boolean, set: () => void, title: string, text: string) => (
    <label className="flex items-start gap-2 text-sm text-text">
      <input type="radio" name={name} checked={on} onChange={set} className="mt-1" />
      <span>
        <b>{title}</b>
        <span className="text-text-muted"> — {text}</span>
      </span>
    </label>
  )
  const HF = { id: 0, date: '', name: '', recurring: false }

  return (
    <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto pb-2">
      {saved && (
        <p role="status" className="rounded-lg bg-success-bg px-3 py-2 text-sm text-success-fg">
          {saved}
        </p>
      )}
      <Panel flat title="NAPSA and NHIMA">
        <div className="space-y-5 p-4">
          {statRow('NAPSA', 'napsa')}
          {statRow('NHIMA', 'nhima')}
          <p className="text-xs text-text-muted">Each is the % above of the pay it is worked out on, for the employee and the employer, and never more than the monthly limit (if one is set). Update the % and limit here when NAPSA or NHIMA change them.</p>
          <Alert text={err.st} />
          <button type="button" disabled={busy === 'st'} className={SAVE} onClick={() => void save('st', 'payrollSetupSave', { part: 'statutory', ...st })}>
            Save NAPSA and NHIMA
          </button>
        </div>
      </Panel>
      <Panel
        flat
        title="PAYE tax bands"
        action={
          <select aria-label="Tax year" className={`${SALON_INPUT} w-28`} value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        }
      >
        <div className="space-y-3 p-4">
          {!d.bands.length && <p className="text-xs text-text-muted">No bands for {year} yet. Until you add them, the latest earlier year is used.</p>}
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className={TH}>Band</th>
                <th className={THR}>Monthly pay from (K)</th>
                <th className={THR}>Up to (K)</th>
                <th className={THR}>Tax %</th>
                <th className={TH}>
                  <span className="sr-only">Remove</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {bands.map((b, i) => {
                const last = i === bands.length - 1
                const bad = !last && b.to !== '' && !(parseFloat(String(b.to)) > prevTo(i))
                const badR = b.rate !== '' && (Number(b.rate) < 0 || Number(b.rate) > 100)
                const set = (patch: Partial<{ to: Str; rate: Str }>) => setBands(bands.map((x, j) => (j === i ? { ...x, ...patch } : x)))
                return (
                  <tr key={i} className="border-b border-border last:border-0">
                    <td className={TD}>{i + 1}</td>
                    <td className={TDR}>{money(i === 0 ? 0 : prevTo(i) + 0.01)}</td>
                    <td className={TDR}>
                      {last ? (
                        <span className="text-text-muted">and above</span>
                      ) : (
                        <input type="number" step="0.01" min="0" placeholder="e.g. 5100" aria-invalid={bad} aria-label={`Band ${i + 1} up to (K)`} className={`${SALON_INPUT} inline-block w-28 ${num} ${bad ? 'border-danger' : ''}`} value={b.to ?? ''} onChange={(e) => set({ to: e.target.value })} />
                      )}
                    </td>
                    <td className={TDR}>
                      <span className="inline-flex items-center gap-1">
                        <input type="number" step="0.01" min="0" max="100" aria-invalid={badR} aria-label={`Band ${i + 1} tax %`} className={`${SALON_INPUT} inline-block w-20 ${num} ${badR ? 'border-danger' : ''}`} value={b.rate ?? ''} onChange={(e) => set({ rate: e.target.value })} />%
                      </span>
                    </td>
                    <td className={TD}>
                      {bands.length > 1 && (
                        <button type="button" aria-label={`Remove band ${i + 1}`} title="Remove band" className="rounded-lg p-1.5 text-text-muted hover:bg-surface-hover" onClick={() => setBands(bands.filter((_, j) => j !== i))}>
                          <X size={14} />
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {bandErrs.length ? <Alert text={bandErrs[0]} /> : (
            <p className="text-sm text-text">
              Check: gross pay of K{money(10000)} → PAYE <b>K{money(tax)}</b> with these bands.
            </p>
          )}
          <button type="button" className={`${SALON_BTN} inline-flex items-center gap-1`} onClick={() => setBands([...bands.slice(0, -1), { to: '', rate: bands[bands.length - 1].rate }, { to: '', rate: '' }])}>
            <Plus size={14} />
            Add band
          </button>
          <p className="text-xs text-text-muted">PAYE is worked out on each person&apos;s gross pay for the month, band by band: the part of pay inside each band is taxed at that band&apos;s %. The last band has no upper limit. Enter the bands for each tax year; a year without bands uses the latest earlier year.</p>
          <Alert text={err.paye} />
          <button
            type="button"
            className={SAVE}
            disabled={busy === 'paye' || bandErrs.length > 0}
            onClick={() =>
              void save('paye', 'payrollSetupSave', { part: 'paye', year, bands: JSON.stringify(bands) }).then((x) => {
                if (x) setBands(x.bands.length ? x.bands.map((b) => ({ to: b.to ?? '', rate: b.rate })) : bands)
              })
            }
          >
            {busy === 'paye' ? 'Saving…' : `Save ${year} bands`}
          </button>
        </div>
      </Panel>
      <Panel flat title="Working days and days off">
        <div className="space-y-3 p-4">
          {radio('wdmode', wr.mode === 'days', () => setWr({ ...wr, mode: 'days' }), 'Fixed day(s) off each week', 'e.g. every Sunday. You can give a person a different day off on Staff pay & PIN.')}
          {wr.mode === 'days' && (
            <div className="pl-6">
              <DayPicks value={wr.days} label="Days off for everyone" onChange={(v) => setWr({ ...wr, days: v })} />
            </div>
          )}
          {radio('wdmode', wr.mode === 'count', () => setWr({ ...wr, mode: 'count' }), 'Number of days off each week', 'staff take their days off on any day.')}
          {wr.mode === 'count' && (
            <div className="max-w-52 pl-6">
              <Fld label="Days off per week">
                <input type="number" step="1" min="0" max="6" className={`${SALON_INPUT} w-full ${num}`} value={wr.count ?? ''} onChange={(e) => setWr({ ...wr, count: e.target.value })} />
              </Fld>
            </div>
          )}
          <p className="text-xs text-text-muted">
            Working days are worked out for every month on their own — nobody has to type them. {[0, 1, 2].map((k) => ymAdd(k)).map((ym) => `${ymLabel(ym)}: ${wdInMonth(ym, wr, wr.days)} days`).join(' · ')}. Day rate = base pay ÷ that month&apos;s working days (used for absent days and public holiday pay).
          </p>
          <Alert text={err.wd} />
          <button
            type="button"
            className={SAVE}
            disabled={busy === 'wd' || (wr.mode === 'days' && !wr.days.length) || wr.days.length > 6}
            onClick={() => void save('wd', 'payrollSetupSave', { part: 'workdays', mode: wr.mode, days: wr.days.join(','), count: wr.count })}
          >
            Save working days
          </button>
        </div>
      </Panel>
      {d.payout && (
        <Panel flat title="Paying staff">
          <div className="space-y-3 p-4">
            <p className="text-xs text-text-muted">Every payroll payment goes out of this account, by this method, dated the day it is paid and recorded as paid by the person who presses Pay.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Fld label="Pay out of">
                <select className={`${SALON_INPUT} w-full`} value={po.bank_id} onChange={(e) => setPo({ ...po, bank_id: e.target.value })}>
                  <option value="">Choose bank account…</option>
                  {d.payout.options.banks.map((b) => (
                    <option key={b.id} value={String(b.id)}>
                      {b.label}
                      {b.cash ? ' (cash)' : ''}
                    </option>
                  ))}
                </select>
              </Fld>
              <Fld label="Paid by">
                <select className={`${SALON_INPUT} w-full`} value={po.paytype_id} onChange={(e) => setPo({ ...po, paytype_id: e.target.value })}>
                  <option value="">Choose…</option>
                  {d.payout.options.paytypes.map((t) => (
                    <option key={t.id} value={String(t.id)}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </Fld>
            </div>
            <Alert text={err.po} />
            <button type="button" className={SAVE} disabled={busy === 'po' || !po.bank_id || !po.paytype_id} onClick={() => void save('po', 'payrollSetupSave', { part: 'payout', bank_id: po.bank_id, paytype_id: po.paytype_id })}>
              {busy === 'po' ? 'Saving…' : 'Save'}
            </button>
          </div>
        </Panel>
      )}
      <Panel flat title="Overtime and public holiday pay">
        <div className="space-y-4 p-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Fld label="Overtime multiplier" hint="Pay per overtime hour = base ÷ month’s working hours × this. E.g. K5,000 ÷ 273 h × 1.5 = K27.47">
              {input(ot, setOt, 'ot_multiplier', 'Overtime multiplier')}
            </Fld>
            <Fld label="Public holiday multiplier" hint="2 = double pay, 1 = normal day pay, 0 = no extra">
              {input(ot, setOt, 'holiday_multiplier', 'Public holiday multiplier')}
            </Fld>
          </div>
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-semibold text-text">Half days (½ day rate taken off)</legend>
            {radio('hdmode', hm === 'marked', () => setOt({ ...ot, half_day_mode: 'marked' }), 'Marked by manager', 'mark "Half day" on Clock in / out → attendance. Clock times are not used.')}
            {radio('hdmode', hm === 'hours', () => setOt({ ...ot, half_day_mode: 'hours' }), 'By hours worked', 'a day with fewer hours than below (clock in to clock out).')}
            {hm === 'hours' && (
              <div className="max-w-64 pl-6">
                <Fld label="Half day: worked under (hours)">{input(ot, setOt, 'half_day_below', 'Half day under hours')}</Fld>
              </div>
            )}
            {radio('hdmode', hm === 'off', () => setOt({ ...ot, half_day_mode: 'off' }), 'Off', 'no half-day deduction.')}
          </fieldset>
          <Alert text={err.ot} />
          <button type="button" className={SAVE} disabled={busy === 'ot'} onClick={() => void save('ot', 'payrollSetupSave', { part: 'overtime', ...ot })}>
            Save overtime &amp; half days
          </button>
        </div>
      </Panel>
      <Panel
        flat
        title="Public holidays"
        action={
          <button type="button" className={`${SALON_BTN} inline-flex items-center gap-1`} onClick={() => { setErr((v) => ({ ...v, hol: '' })); setHol({ ...HF }) }}>
            <Plus size={14} />
            Add holiday
          </button>
        }
      >
        <p className="px-4 py-3 text-sm text-text-muted">A paid public holiday is a day off with pay: nobody is marked absent. Someone who clocks in on it gets public holiday pay on top.</p>
        <Alert text={err.hd} />
        <table className="w-full text-sm">
          <thead>
            <tr className="border-y border-border bg-surface-alt">
              <th className={TH}>Date</th>
              <th className={TH}>Holiday</th>
              <th className={TH}>Repeats</th>
              <th className={TH} />
            </tr>
          </thead>
          <tbody>
            {d.holidays.length ? (
              d.holidays.map((h) => (
                <tr key={h.id} className="border-b border-border last:border-0">
                  <td className={`${TD} whitespace-nowrap`}>{h.recurring ? new Date(`${h.date}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : fmtD(h.date)}</td>
                  <td className={TD}>{h.name}</td>
                  <td className={TD}>{h.recurring ? 'Every year' : <span className="text-text-muted">This year only</span>}</td>
                  <td className={`${TD} whitespace-nowrap text-right`}>
                    <button type="button" aria-label={`Edit ${h.name}`} className="rounded-lg px-2 py-1 text-sm text-text-muted hover:bg-surface-hover" onClick={() => { setErr((v) => ({ ...v, hol: '' })); setHol({ id: h.id, date: h.date, name: h.name, recurring: h.recurring }) }}>
                      Edit
                    </button>
                    <button type="button" aria-label={`Remove ${h.name}`} className="rounded-lg px-2 py-1 text-sm text-text-muted hover:bg-surface-hover" onClick={() => void save('hd', 'payrollHolidaySave', { id: h.id, do: 'delete' })}>
                      Remove
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={4}>
                  <Empty big="No public holidays yet." />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Panel>
      {hol && (
        <SalonModal
          title={hol.id ? 'Edit holiday' : 'Add public holiday'}
          onClose={() => setHol(null)}
          footer={
            <>
              <button type="button" className={SALON_BTN} onClick={() => setHol(null)}>
                Cancel
              </button>
              <button
                type="button"
                className={SALON_BTN_PRIMARY}
                disabled={busy === 'hol'}
                onClick={() =>
                  void save('hol', 'payrollHolidaySave', { id: hol.id, date: hol.date, name: hol.name, recurring: hol.recurring ? 1 : 0 }).then((x) => {
                    if (x) setHol(null)
                  })
                }
              >
                Save
              </button>
            </>
          }
        >
          <div className="space-y-3">
            <Field label="Date">
              <input type="date" className={`${SALON_INPUT} w-full`} value={hol.date} onChange={(e) => setHol({ ...hol, date: e.target.value })} />
            </Field>
            <Field label="Name">
              <input className={`${SALON_INPUT} w-full`} placeholder="e.g. Independence Day" value={hol.name} onChange={(e) => setHol({ ...hol, name: e.target.value })} />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={hol.recurring} onChange={(e) => setHol({ ...hol, recurring: e.target.checked })} /> Same date every year
            </label>
            <Alert text={err.hol} />
          </div>
        </SalonModal>
      )}
    </div>
  )
}
