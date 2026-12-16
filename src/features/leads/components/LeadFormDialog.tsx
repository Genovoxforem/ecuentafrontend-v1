import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, X } from 'lucide-react'
import { inputClasses } from '../../../shared/components/forms/FormField'
import { SearchableSelect } from '../../../shared/components/forms/SearchableSelect'
import { errorText } from '../../fixedAsset/assetService'
import { DANGER_BTN, GHOST_BTN, PRIMARY_BTN, useDebounced } from '../../fixedAsset/assetUiHelpers'
import { searchLeads, useStates } from '../leads.data'
import { LeadsApiError, lookupCustomers } from '../leadsService'
import { dyn, isGroup, isLeadSection, missingRequired, shownValues, str, type FormDialogSpec, type LeadField, type LeadFormValues, type Opt, type Options } from '../leadsForm'

// LDUI.formDialog of the classic page as a React modal: sections, every field type the lead forms use, labels/choices that follow the
// activity type, required fields, field errors from a refused save under their fields, and the calendar clash (409 + data.can_force):
// the overlapping activities are listed and "Schedule anyway" sends the same values again with force=1.

interface Overlap {
  subject?: string
  owner?: string
  start?: string
  end?: string
}

function OptionList({ options }: { options: Options }) {
  return (
    <>
      {options.map((o) =>
        isGroup(o) ? (
          <optgroup key={`g-${o.group}`} label={o.group}>
            {o.items.map((x) => (
              <option key={String(x.id)} value={String(x.id)}>
                {x.label}
              </option>
            ))}
          </optgroup>
        ) : (
          <option key={String(o.id)} value={String(o.id)}>
            {o.label}
          </option>
        ),
      )}
    </>
  )
}

// A search box over the server (customers by name/code/email/phone, or leads by name/company/phone/ref); the picked id is the value.
function AsyncPicker({ id, label, value, pickedLabel, kind, onChange }: { id: string; label: string; value: string; pickedLabel?: string; kind: 'customer' | 'lead'; onChange: (v: string) => void }) {
  const [text, setText] = useState('')
  const [shown, setShown] = useState(pickedLabel ?? '')
  const [open, setOpen] = useState(false)
  const [hits, setHits] = useState<Opt[]>([])
  const [busy, setBusy] = useState(false)
  const q = useDebounced(text, 250)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const ctl = new AbortController()
    setBusy(true)
    const run =
      kind === 'customer'
        ? lookupCustomers(q, ctl.signal).then((r) => r.map((c) => ({ id: c.id, label: c.text || c.name })))
        : searchLeads(q, ctl.signal).then((r) => r.map((l) => ({ id: l.id, label: `${l.ref ? `${l.ref} - ` : ''}${l.name}${l.company ? ` (${l.company})` : ''}` })))
    run
      .then(setHits)
      .catch(() => setHits([]))
      .finally(() => setBusy(false))
    return () => ctl.abort()
  }, [q, open, kind])

  useEffect(() => {
    const onDown = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [])

  const placeholder = kind === 'customer' ? 'Search customers by name, code, email or phone' : 'Search leads by name, company, phone or ref'
  return (
    <div ref={box} className="relative">
      <div className="flex gap-1">
        <input
          id={id}
          aria-label={label}
          className={inputClasses}
          value={open ? text : shown}
          placeholder={placeholder}
          onFocus={() => {
            setOpen(true)
            setText('')
          }}
          onChange={(e) => setText(e.target.value)}
        />
        {value && (
          <button
            type="button"
            aria-label="Clear"
            onClick={() => {
              onChange('')
              setShown('')
            }}
            className="rounded-md px-2 text-text-faint hover:bg-surface-hover"
          >
            <X size={14} />
          </button>
        )}
      </div>
      {open && (
        <ul role="listbox" className="absolute z-10 mt-1 max-h-60 w-full overflow-auto rounded-lg border border-border bg-surface shadow-lg">
          {busy && <li className="px-3 py-2 text-sm text-text-muted">Searching…</li>}
          {!busy && hits.length === 0 && <li className="px-3 py-2 text-sm text-text-muted">No results</li>}
          {!busy &&
            hits.map((h) => (
              <li key={String(h.id)}>
                <button
                  type="button"
                  role="option"
                  aria-selected={String(h.id) === value}
                  className="w-full px-3 py-1.5 text-left text-sm text-text hover:bg-surface-hover"
                  onClick={() => {
                    onChange(String(h.id))
                    setShown(h.label)
                    setOpen(false)
                  }}
                >
                  {h.label}
                </button>
              </li>
            ))}
        </ul>
      )}
    </div>
  )
}

const flat = (options: Options): Opt[] => options.flatMap((o) => (isGroup(o) ? o.items : [o]))

// A <select>. Without a blank choice, a value that is not among the choices becomes the first choice, as the browser submits a classic
// <select> (the classic forms rely on it: a new stage defaults to the first stage, a flag to "No").
function SelectControl({ id, label, value, options, blank, onChange }: { id: string; label: string; value: string; options: Options; blank: string | undefined; onChange: (v: string) => void }) {
  const list = flat(options)
  const first = list[0] ? String(list[0].id) : ''
  const missing = blank === undefined && first !== '' && !list.some((o) => String(o.id) === value)
  useEffect(() => {
    if (missing) onChange(first)
  }, [missing, first, onChange])
  return (
    <select id={id} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={inputClasses}>
      {blank !== undefined && <option value="">{blank}</option>}
      <OptionList options={options} />
    </select>
  )
}

function StateControl({ id, label, value, countryId, onChange }: { id: string; label: string; value: string; countryId: string; onChange: (v: string) => void }) {
  const states = useStates(countryId)
  const list = states.data ?? []
  const blank = !countryId ? '- Select country first -' : states.isLoading ? 'Loading…' : states.isError ? 'Could not load states' : list.length ? '- Select state -' : '- No states listed for this country -'
  return (
    <select id={id} aria-label={label} value={value} disabled={!countryId || states.isLoading} onChange={(e) => onChange(e.target.value)} className={inputClasses}>
      <option value="">{blank}</option>
      {list.map((s) => (
        <option key={s.id} value={String(s.id)}>
          {s.label}
        </option>
      ))}
    </select>
  )
}

function FieldControl({ f, values, set }: { f: LeadField; values: LeadFormValues; set: (k: string, v: string | string[]) => void }) {
  const id = `lf_${f.key}`
  const label = dyn(f.label, values)
  const v = values[f.key]
  const common = { id, 'aria-label': label }
  switch (f.type) {
    case 'select':
      return <SelectControl id={id} label={label} value={str(v)} options={dyn(f.options ?? [], values)} blank={dyn(f.blank, values)} onChange={(x) => set(f.key, x)} />
    case 'state':
      return <StateControl id={id} label={label} value={str(v)} countryId={str(values.country_id)} onChange={(x) => set(f.key, x)} />
    case 'search': {
      const blank = dyn(f.blank, values)
      const list = dyn(f.options ?? [], values).filter((o): o is Opt => !isGroup(o))
      return (
        <div aria-label={label}>
          <SearchableSelect value={str(v)} onChange={(x) => set(f.key, x)} options={[...(blank !== undefined ? [{ value: '', label: blank }] : []), ...list.map((o) => ({ value: String(o.id), label: o.label }))]} placeholder={blank ?? 'Select…'} />
        </div>
      )
    }
    case 'multiselect': {
      const picked = Array.isArray(v) ? v : v ? [v] : []
      const list = dyn(f.options ?? [], values).filter((o): o is Opt => !isGroup(o))
      return (
        <div role="group" aria-label={label} className="flex max-h-36 flex-wrap gap-1.5 overflow-auto rounded-md border border-input-border bg-input-bg p-2">
          {list.map((o) => {
            const on = picked.includes(String(o.id))
            return (
              <button
                key={String(o.id)}
                type="button"
                aria-pressed={on}
                onClick={() => set(f.key, on ? picked.filter((x) => x !== String(o.id)) : [...picked, String(o.id)])}
                className={`rounded-full border px-2.5 py-0.5 text-xs ${on ? 'border-brand bg-brand text-white' : 'border-border text-text hover:bg-surface-hover'}`}
              >
                {o.label}
              </button>
            )
          })}
        </div>
      )
    }
    case 'textarea':
      return <textarea {...common} rows={3} value={str(v)} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} className={inputClasses} />
    case 'customer':
    case 'lead':
      return <AsyncPicker id={id} label={label} value={str(v)} pickedLabel={f.pickedLabel} kind={f.type} onChange={(x) => set(f.key, x)} />
    case 'readonly':
      return <div className={`${inputClasses} bg-surface-hover`}>{str(v) || '—'}</div>
    default:
      return (
        <input
          {...common}
          type={f.type === 'date' ? 'date' : f.type === 'time' ? 'time' : f.type === 'email' ? 'email' : f.type === 'tel' ? 'tel' : 'text'}
          inputMode={f.type === 'num' ? 'decimal' : undefined}
          value={str(v)}
          placeholder={f.placeholder}
          onChange={(e) => set(f.key, e.target.value)}
          className={inputClasses}
        />
      )
  }
}

// Maps a refused save onto the form: a field error under its field, anything left over in the line under the form.
function serverErrors(spec: FormDialogSpec, e: unknown): { fields: Record<string, string>; message: string } {
  if (!(e instanceof LeadsApiError)) return { fields: {}, message: e instanceof Error ? e.message : 'Request failed' }
  const known = new Set(spec.items.filter((i): i is LeadField => !isLeadSection(i)).map((i) => i.key))
  const fields: Record<string, string> = {}
  const left: string[] = []
  for (const [k, raw] of Object.entries(e.errors)) {
    const text = errorText(raw)
    if (!text) continue
    if (known.has(k)) fields[k] = text
    else left.push(text)
  }
  return { fields, message: left.length ? `${e.message} - ${left.join(' ')}` : e.message }
}

export function LeadFormDialog({ spec, onClose }: { spec: FormDialogSpec; onClose: () => void }) {
  const [values, setValues] = useState<LeadFormValues>(spec.initial)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState('')
  const [clash, setClash] = useState<Overlap[] | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  const set = useCallback(
    (k: string, v: string | string[]) =>
      setValues((cur) => {
        if (str(cur[k]) === str(v)) return cur
        const next = { ...cur, [k]: v }
        const f = spec.items.find((i): i is LeadField => !isLeadSection(i) && i.key === k)
        for (const c of f?.clears ?? []) next[c] = ''
        return next
      }),
    [spec.items],
  )

  async function submit(force: boolean) {
    const out = shownValues(spec.items, values)
    const missing = missingRequired(spec.items, values)
    setErrors(missing)
    setMessage('')
    setClash(null)
    if (Object.keys(missing).length) return
    setBusy(true)
    try {
      await spec.onSave(force ? { ...out, force: '1' } : out)
      onClose()
    } catch (e) {
      setBusy(false)
      if (e instanceof LeadsApiError && e.status === 409 && e.data && typeof e.data === 'object' && (e.data as { can_force?: unknown }).can_force) {
        setClash(((e.data as { overlaps?: Overlap[] }).overlaps ?? []) as Overlap[])
        return
      }
      const r = serverErrors(spec, e)
      setErrors(r.fields)
      setMessage(r.message)
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={spec.title} className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-2xl border border-border bg-surface-alt shadow-xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <h3 className="text-base font-bold text-text!">{spec.title}</h3>
          <button type="button" aria-label="Close" onClick={onClose} disabled={busy} className="rounded-md p-1.5 text-text-faint hover:bg-surface-hover hover:text-text">
            <X size={16} />
          </button>
        </div>
        <div className="space-y-4 overflow-y-auto px-5 py-4">
          {spec.warning && <div className="rounded-lg border border-warning/30 bg-warning-bg px-3 py-2 text-sm text-warning-fg">{spec.warning}</div>}
          {spec.intro && <div className="text-sm text-text-muted">{spec.intro}</div>}
          {spec.items.length > 0 && (
            <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
              {spec.items.map((i, idx) => {
                if (isLeadSection(i)) {
                  return (
                    <div key={`s${idx}`} className="col-span-full mt-1 border-t border-border pt-3 text-sm font-bold text-text!">
                      {i.section}
                    </div>
                  )
                }
                if (i.show && !i.show(values)) return null
                const err = errors[i.key]
                return (
                  <div key={i.key} className={`flex flex-col gap-1 ${i.full || i.type === 'textarea' ? 'col-span-full' : ''}`}>
                    <label htmlFor={`lf_${i.key}`} className="text-sm text-text">
                      {dyn(i.label, values)}
                      {dyn(i.required ?? false, values) && <span className="text-danger"> *</span>}
                    </label>
                    <FieldControl f={i} values={values} set={set} />
                    {(err || i.hint) && <span className={`text-xs ${err ? 'text-danger' : 'text-text-faint'}`}>{err || i.hint}</span>}
                  </div>
                )
              })}
            </div>
          )}
          {clash && (
            <div role="alert" className="rounded-lg border border-warning/30 bg-warning-bg px-3 py-2 text-sm text-warning-fg">
              <b>Time clash.</b> This time overlaps with:
              <ul className="ml-5 mt-1 list-disc">
                {clash.map((o, n) => (
                  <li key={n}>
                    {o.subject} - {o.owner ?? ''}, {String(o.start ?? '').slice(0, 16)} to {String(o.end ?? '').slice(11, 16)}
                  </li>
                ))}
              </ul>
              <button type="button" onClick={() => submit(true)} disabled={busy} className={`${PRIMARY_BTN} mt-2`}>
                Schedule anyway
              </button>
            </div>
          )}
          {message && (
            <p role="alert" className="rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-sm text-danger-fg">
              {message}
            </p>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-border px-5 py-3.5">
          <button type="button" onClick={onClose} disabled={busy} className={GHOST_BTN}>
            Cancel
          </button>
          <button type="button" onClick={() => submit(false)} disabled={busy} className={spec.danger ? DANGER_BTN : PRIMARY_BTN}>
            {busy && <Loader2 size={14} className="animate-spin" />} {spec.okLabel ?? 'Save'}
          </button>
        </div>
      </div>
    </div>
  )
}
