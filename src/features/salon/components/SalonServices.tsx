import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Clock, Globe, Plus, Search, Tag as TagIcon, X } from 'lucide-react'
import { salonPost } from '../salon.api'
import { useSalonQuery } from '../salon.queries'
import { SalonCategoryManager } from './SalonCategories'
import { ServicePick, useSalonRight, type PickedService } from './SalonPickers'
import { Empty, Field, FillScroll, Panel, SALON_BTN, SALON_BTN_PRIMARY, SALON_INPUT, SalonModal, ScreenHead, TH, money } from './SalonUi'

// Salon & Spa > Services (classic #/services, "Service menu"): the salon's services grouped by category with a category filter and a search, from action=menu.
// Wired: Categories (serviceCategorySave / serviceCategoryDelete), Deactivate / Activate and the "make online" tag (serviceDetailSave with the service's own values, only
// Active / Online changed, as the live app does) and Salon details (serviceDetailSave, plus per-stylist pricing serviceStaffPriceSave, variations serviceVariationSave /
// serviceVariationDelete and add-ons serviceAddonSave / serviceAddonDelete, which save at once as in the live window). New service, Edit service and View are shown but not wired: the live
// New / Edit service form posts to Ecuenta's own product page and registers the item with ZRA (and "cannot be deleted" after that).
interface Service {
  id: number
  product_id: number
  ref?: string
  label: string
  description?: string | null
  buffer_minutes?: number
  category_id?: number | null
  active: boolean
  online_bookable: boolean
  duration_minutes: number
  processing_minutes?: number
  price: number
  price_override?: number | null
  catalog_price?: number
  staff_prices: { staff_id: number; price: number | null; duration_minutes: number | null }[]
  addons: { link_id: number; product_id?: number; label: string; price: number }[]
  variations?: { id: number; label: string; price: number; duration_minutes: number; active?: boolean }[]
}
interface Stylist {
  id: number
  name: string
  color?: string
  active?: boolean
  bookable?: boolean
}
interface Category {
  id: number
  name: string
  color: string
  service_count: number
}
interface Menu {
  categories: Category[]
  services: Service[]
  currency: string
}

const mins = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m}m`)
const NOT_WIRED = 'Not wired yet: the live form saves through Ecuenta\'s own product page and registers the item with ZRA'
const TAG = 'inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs text-text-muted'

// What serviceDetailSave takes: the service's own values. Changing one of them (Active, Online, or the details window) sends all of them again.
const detailParams = (s: Service) => ({
  id: s.id,
  category_id: s.category_id || 0,
  duration_minutes: s.duration_minutes,
  buffer_minutes: s.buffer_minutes ?? 0,
  processing_minutes: s.processing_minutes ?? 0,
  price_override: s.price_override != null ? s.price_override : '',
  online_bookable: s.online_bookable ? 1 : 0,
  active: s.active ? 1 : 0,
  description: s.description || '',
})

function SalonDetails({ svc, categories, staff, cc, onClose }: { svc: Service; categories: Category[]; staff: Stylist[]; cc: string; onClose: () => void }) {
  const qc = useQueryClient()
  const [f, setF] = useState({
    category_id: svc.category_id ? String(svc.category_id) : '',
    duration_minutes: String(svc.duration_minutes),
    buffer_minutes: String(svc.buffer_minutes ?? 0),
    processing_minutes: String(svc.processing_minutes ?? 0),
    price_override: svc.price_override != null ? String(svc.price_override) : '',
    online_bookable: svc.online_bookable,
    active: svc.active,
    description: svc.description ?? '',
  })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const [sp, setSp] = useState<Record<number, { price: string; duration: string }>>(() => {
    const m: Record<number, { price: string; duration: string }> = {}
    svc.staff_prices.forEach((p) => {
      m[p.staff_id] = { price: p.price != null ? String(p.price) : '', duration: p.duration_minutes != null ? String(p.duration_minutes) : '' }
    })
    return m
  })
  const spVal = (id: number) => sp[id] ?? { price: '', duration: '' }
  const setSpVal = (id: number, k: 'price' | 'duration', v: string) => setSp({ ...sp, [id]: { ...spVal(id), [k]: v } })
  const [vf, setVf] = useState({ label: '', price: '', duration_minutes: String(svc.duration_minutes) })
  const [ve, setVe] = useState<{ id: number; label: string; price: string; duration_minutes: string } | null>(null)
  const [addon, setAddon] = useState<PickedService | null>(null)
  // The sections below save at once (not with "Save details"), like the live window.
  const act = async (action: string, params: Record<string, string | number>, done: string, after?: () => void) => {
    setErr('')
    setOk('')
    try {
      await salonPost(action, params)
      await qc.invalidateQueries({ queryKey: ['salon'] })
      setOk(done)
      after?.()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save.')
    }
  }
  const saveVar = () => {
    if (!vf.label.trim()) return setErr('Variation name required.')
    if (!(parseFloat(vf.price) > 0)) return setErr('Enter the variation price (more than 0).')
    void act('serviceVariationSave', { service_id: svc.product_id, label: vf.label, price: vf.price, duration_minutes: vf.duration_minutes || svc.duration_minutes }, 'Variation saved', () => setVf({ label: '', price: '', duration_minutes: String(svc.duration_minutes) }))
  }
  const saveVe = () => {
    if (!ve) return
    if (!ve.label.trim()) return setErr('Variation name required.')
    if (!(parseFloat(ve.price) > 0)) return setErr('Enter the variation price (more than 0).')
    void act('serviceVariationSave', { id: ve.id, service_id: svc.product_id, label: ve.label, price: ve.price, duration_minutes: ve.duration_minutes || svc.duration_minutes }, 'Variation updated', () => setVe(null))
  }
  const save = async () => {
    setBusy(true)
    setErr('')
    try {
      await salonPost('serviceDetailSave', { id: svc.id, category_id: f.category_id || 0, duration_minutes: f.duration_minutes, buffer_minutes: f.buffer_minutes, processing_minutes: f.processing_minutes, price_override: f.price_override, online_bookable: f.online_bookable ? 1 : 0, active: f.active ? 1 : 0, description: f.description })
      await qc.invalidateQueries({ queryKey: ['salon'] })
      onClose()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save.')
      setBusy(false)
    }
  }
  const num = (k: 'duration_minutes' | 'buffer_minutes' | 'processing_minutes') => <input type="number" className={`${SALON_INPUT} w-full`} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
  return (
    <SalonModal
      wide
      title={svc.label}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={SALON_BTN} onClick={onClose}>
            Close
          </button>
          <button type="button" className={SALON_BTN_PRIMARY} disabled={busy} onClick={() => void save()}>
            Save details
          </button>
        </>
      }
    >
      <p className="mb-4 text-sm text-text-muted">
        Catalog price{' '}
        <b className="text-text">
          {money(svc.catalog_price)} {cc}
        </b>{' '}
        · ref {svc.ref || '—'}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Category">
          <select className={`${SALON_INPUT} w-full`} value={f.category_id} onChange={(e) => setF({ ...f, category_id: e.target.value })}>
            <option value="">Uncategorised</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={`Menu price override (${cc})`}>
          <input type="number" step="0.01" className={`${SALON_INPUT} w-full`} placeholder={`catalog ${money(svc.catalog_price)}`} value={f.price_override} onChange={(e) => setF({ ...f, price_override: e.target.value })} />
        </Field>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <Field label="Duration (min)">{num('duration_minutes')}</Field>
        <Field label="Processing/gap (min)">{num('processing_minutes')}</Field>
        <Field label="Buffer after (min)">{num('buffer_minutes')}</Field>
      </div>
      <div className="mt-4">
        <Field label="Description">
          <textarea rows={3} className="w-full rounded-lg border border-input-border bg-input-bg px-3 py-2 text-sm text-text outline-none focus:border-brand" placeholder="Shown on the booking page…" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </Field>
      </div>
      <div className="mt-4 flex flex-wrap gap-6 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={f.online_bookable} onChange={(e) => setF({ ...f, online_bookable: e.target.checked })} /> Bookable online
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Active - can be booked
        </label>
      </div>
      <div className="mt-5 space-y-4">
        <Panel title="Per-stylist pricing">
          {staff.length ? (
            <>
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    <th className={TH}>Stylist</th>
                    <th className={TH}>Price ({cc})</th>
                    <th className={TH}>Duration</th>
                    <th className={TH} />
                  </tr>
                </thead>
                <tbody>
                  {staff.map((t) => (
                    <tr key={t.id} className="border-t border-border">
                      <td className="px-3 py-2">
                        <span className="flex items-center gap-2 font-bold">
                          <span className="grid h-6 w-6 place-items-center rounded-full text-[10px] text-white" style={{ background: t.color || '#c9a66b' }} aria-hidden="true">
                            {t.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()}
                          </span>
                          {t.name}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        <input type="number" step="0.01" aria-label={`Price for ${t.name}`} placeholder="default" className={`${SALON_INPUT} w-28`} value={spVal(t.id).price} onChange={(e) => setSpVal(t.id, 'price', e.target.value)} />
                      </td>
                      <td className="px-3 py-2">
                        <input type="number" aria-label={`Duration for ${t.name}`} placeholder={String(svc.duration_minutes)} className={`${SALON_INPUT} w-24`} value={spVal(t.id).duration} onChange={(e) => setSpVal(t.id, 'duration', e.target.value)} />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button type="button" className={SALON_BTN} onClick={() => void act('serviceStaffPriceSave', { product_id: svc.product_id, staff_id: t.id, price: spVal(t.id).price, duration_minutes: spVal(t.id).duration }, 'Stylist pricing saved')}>
                          Save
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="px-4 pb-3 text-xs text-text-muted">Leave both blank and Save to clear a stylist's override.</p>
            </>
          ) : (
            <Empty big="Add team members first." />
          )}
        </Panel>
        <Panel title="Variations">
          <div className="px-4 py-3">
            {(svc.variations ?? []).length ? (
              <table className="mb-2 w-full text-sm">
                <tbody>
                  {(svc.variations ?? []).map((v) =>
                    ve && ve.id === v.id ? (
                      <tr key={v.id}>
                        <td className="py-1 pr-2">
                          <input aria-label="Variation name" className={`${SALON_INPUT} w-full`} value={ve.label} onChange={(e) => setVe({ ...ve, label: e.target.value })} />
                        </td>
                        <td className="py-1 pr-2">
                          <input type="number" min="0.01" step="0.01" aria-label="Variation price" className={`${SALON_INPUT} w-28`} value={ve.price} onChange={(e) => setVe({ ...ve, price: e.target.value })} />
                        </td>
                        <td className="py-1 pr-2">
                          <input type="number" min="5" aria-label="Variation duration in minutes" className={`${SALON_INPUT} w-24`} value={ve.duration_minutes} onChange={(e) => setVe({ ...ve, duration_minutes: e.target.value })} />
                        </td>
                        <td className="whitespace-nowrap py-1 text-right">
                          <button type="button" className={SALON_BTN_PRIMARY} onClick={saveVe}>
                            Save
                          </button>
                          <button type="button" className={SALON_BTN} onClick={() => setVe(null)}>
                            Cancel
                          </button>
                        </td>
                      </tr>
                    ) : (
                      <tr key={v.id} className="border-t border-border">
                        <td className="py-2 font-bold">{v.label}</td>
                        <td className="py-2">
                          {Number(v.price) > 0 ? (
                            <>
                              {money(v.price)} {cc}
                            </>
                          ) : (
                            <span className="rounded-full bg-warning-bg px-2 py-0.5 text-xs text-warning-fg" title="Not offered in bookings until it has a price">
                              No price
                            </span>
                          )}
                        </td>
                        <td className="py-2 text-text-muted">{v.duration_minutes}m</td>
                        <td className="whitespace-nowrap py-2 text-right">
                          <button type="button" className="rounded-lg px-2 py-1 text-sm text-text-muted hover:bg-surface-hover" onClick={() => setVe({ id: v.id, label: v.label, price: Number(v.price) > 0 ? String(v.price) : '', duration_minutes: String(v.duration_minutes) })}>
                            edit
                          </button>
                          <button type="button" className="rounded-lg px-2 py-1 text-sm text-text-muted hover:bg-surface-hover" onClick={() => void act('serviceVariationDelete', { id: v.id }, 'Variation removed')}>
                            remove
                          </button>
                        </td>
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            ) : (
              <p className="mb-2 text-sm text-text-muted">No variations — the standard price/duration applies.</p>
            )}
            <div className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
              <Field label="Name">
                <input className={`${SALON_INPUT} w-full`} placeholder="Long hair" value={vf.label} onChange={(e) => setVf({ ...vf, label: e.target.value })} />
              </Field>
              <Field label={`Price (${cc}) *`}>
                <input type="number" min="0.01" step="0.01" placeholder="More than 0" className={`${SALON_INPUT} w-full`} value={vf.price} onChange={(e) => setVf({ ...vf, price: e.target.value })} />
              </Field>
              <Field label="Duration (min)">
                <input type="number" className={`${SALON_INPUT} w-full`} value={vf.duration_minutes} onChange={(e) => setVf({ ...vf, duration_minutes: e.target.value })} />
              </Field>
              <button type="button" className={SALON_BTN_PRIMARY} onClick={saveVar}>
                Add
              </button>
            </div>
          </div>
        </Panel>
        <Panel title="Add-ons">
          <div className="px-4 py-3">
            {svc.addons.length ? (
              <div className="mb-3 flex flex-wrap gap-2">
                {svc.addons.map((a) => (
                  <span key={a.link_id} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-xs">
                    {a.label} · {money(a.price)}
                    <button type="button" aria-label={`Remove ${a.label}`} className="text-text-muted hover:text-text" onClick={() => void act('serviceAddonDelete', { id: a.link_id }, 'Add-on removed')}>
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <p className="mb-3 text-sm text-text-muted">No add-ons yet.</p>
            )}
            <div className="grid items-end gap-3 sm:grid-cols-[1fr_auto]">
              <Field label="Link an add-on service">
                <ServicePick value={addon} onPick={setAddon} placeholder="Search add-on service…" clearable />
              </Field>
              <button
                type="button"
                className={SALON_BTN}
                onClick={() => {
                  if (!addon) return setErr('Pick an add-on service.')
                  void act('serviceAddonSave', { product_id: svc.product_id, addon_product_id: addon.id }, 'Add-on linked', () => setAddon(null))
                }}
              >
                Add
              </button>
            </div>
          </div>
        </Panel>
      </div>
      {ok && (
        <p role="status" className="mt-4 rounded-lg bg-success-bg px-3 py-2 text-sm text-success-fg">
          {ok}
        </p>
      )}
      {err && (
        <p role="alert" className="mt-4 rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
          {err}
        </p>
      )}
    </SalonModal>
  )
}

export function SalonServices() {
  const qc = useQueryClient()
  const right = useSalonRight()
  const canDetails = right('service.details')
  const canView = right('service.view')
  const canEdit = right('service.edit')
  const [cats, setCats] = useState(false)
  const [detailsId, setDetailsId] = useState<number | null>(null)
  const [toggling, setToggling] = useState<number | null>(null)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const q = useSalonQuery<Menu>('menu')
  const staffQ = useSalonQuery<{ staff: Stylist[] }>('staffList')
  const staff = (staffQ.data?.staff ?? []).filter((t) => t.active && t.bookable !== false)
  const [filter, setFilter] = useState('')
  const [text, setText] = useState('')
  const d = q.data ?? { categories: [], services: [], currency: '' }
  const details = detailsId != null ? (d.services.find((x) => x.id === detailsId) ?? null) : null
  const needle = text.trim().toLowerCase()
  const shown = d.services.filter((s) => (!needle || (s.label || '').toLowerCase().includes(needle)) && (filter === '' || (filter === 'none' ? !s.category_id : String(s.category_id) === filter)))
  const used = d.categories.filter((c) => d.services.some((s) => s.category_id === c.id))
  const uncategorised = d.services.filter((s) => !s.category_id).length
  const groups = [...used.map((c) => ({ cat: c as Category | null, items: shown.filter((s) => s.category_id === c.id) })), { cat: null, items: shown.filter((s) => !s.category_id) }].filter((g) => g.items.length)
  const active = d.services.filter((s) => s.active).length
  const online = d.services.filter((s) => s.active && s.online_bookable).length
  const toggle = async (s: Service, what: 'active' | 'online') => {
    setToggling(s.id)
    setNote(null)
    const p = detailParams(s)
    if (what === 'active') p.active = s.active ? 0 : 1
    else p.online_bookable = s.online_bookable ? 0 : 1
    try {
      await salonPost('serviceDetailSave', p)
      await qc.invalidateQueries({ queryKey: ['salon'] })
      setNote({ ok: true, text: what === 'active' ? (s.active ? `“${s.label}” is inactive - it cannot be booked until you activate it` : `“${s.label}” is active - it can be booked again`) : s.online_bookable ? `“${s.label}” is no longer on the online booking page` : `“${s.label}” can now be booked online` })
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : 'Could not save.' })
    } finally {
      setToggling(null)
    }
  }
  const chip = (on: boolean) => `inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${on ? 'border-brand bg-brand/10 text-brand' : 'border-border text-text-muted hover:bg-surface-hover'}`

  return (
    <div className="space-y-4">
      {cats && <SalonCategoryManager categories={d.categories} onClose={() => setCats(false)} />}
      {details && <SalonDetails key={details.id} svc={details} categories={d.categories} staff={staff} cc={d.currency || 'K'} onClose={() => setDetailsId(null)} />}
      <ScreenHead
        sub={`${d.services.length} services · ${active} active · ${online} bookable online`}
        actions={
          <>
            <button type="button" className={SALON_BTN} onClick={() => setCats(true)}>
              <TagIcon size={14} /> Categories
            </button>
            {canEdit && (
              <button type="button" className={SALON_BTN_PRIMARY} disabled title={NOT_WIRED}>
                <Plus size={14} /> New service
              </button>
            )}
          </>
        }
      />
      {note && (
        <p role={note.ok ? 'status' : 'alert'} className={`rounded-lg px-3 py-2 text-sm ${note.ok ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg'}`}>
          {note.text}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative w-72">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
          <input type="search" placeholder="Search services…" aria-label="Search services" value={text} onChange={(e) => setText(e.target.value)} className={`${SALON_INPUT} w-full pl-9`} />
        </label>
        <div role="group" aria-label="Filter by category" className="flex flex-wrap gap-2">
          <button type="button" className={chip(filter === '')} aria-pressed={filter === ''} onClick={() => setFilter('')}>
            All <span className="text-text-faint">{d.services.length}</span>
          </button>
          {used.map((c) => (
            <button key={c.id} type="button" className={chip(filter === String(c.id))} aria-pressed={filter === String(c.id)} onClick={() => setFilter(String(c.id))}>
              <i className="h-2 w-2 rounded-full" style={{ background: c.color }} aria-hidden="true" />
              {c.name} <span className="text-text-faint">{c.service_count}</span>
            </button>
          ))}
          {uncategorised > 0 && (
            <button type="button" className={chip(filter === 'none')} aria-pressed={filter === 'none'} onClick={() => setFilter('none')}>
              Uncategorised <span className="text-text-faint">{uncategorised}</span>
            </button>
          )}
        </div>
      </div>

      {q.isError ? (
        <Panel>
          <Empty big="Couldn't load the services" text={q.error instanceof Error ? q.error.message : 'Unknown error.'} />
        </Panel>
      ) : q.isLoading ? (
        <Panel>
          <Empty big="Loading services…" />
        </Panel>
      ) : !d.services.length ? (
        <Panel>
          <Empty big="No services yet" text="Services created in Ecuenta appear here automatically." />
        </Panel>
      ) : !groups.length ? (
        <Panel>
          <Empty big={`No services match${text ? ` “${text}”` : ''}.`} />
          <p className="-mt-6 pb-6 text-center">
            <button
              type="button"
              className="text-sm text-brand hover:underline"
              onClick={() => {
                setText('')
                setFilter('')
              }}
            >
              Clear filters
            </button>
          </p>
        </Panel>
      ) : (
        <FillScroll>
          {groups.map((g) => (
          <section key={g.cat?.id ?? 'none'} className="overflow-clip rounded-2xl border border-border bg-surface">
            <header className="sticky top-0 z-10 flex items-center gap-2 border-b border-border bg-surface-alt px-4 py-3">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: g.cat?.color ?? '#c9c2b6' }} aria-hidden="true" />
              <h3 className="text-sm font-bold text-text!">{g.cat?.name ?? 'Uncategorised'}</h3>
              <span className="ml-auto text-xs text-text-muted">
                {g.items.length} service{g.items.length === 1 ? '' : 's'}
              </span>
            </header>
            <table className="w-full text-sm">
              <thead className="sr-only">
                <tr>
                  <th>Service</th>
                  <th>Duration</th>
                  <th>Price ({d.currency || 'K'})</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {g.items.map((s) => (
                  <tr key={s.id} className={`border-b border-border last:border-0 ${s.active ? '' : 'opacity-60'}`}>
                    <td className="px-4 py-3 align-top">
                      {canDetails ? (
                        <button type="button" className="font-bold text-text! hover:underline" onClick={() => setDetailsId(s.id)}>
                          {s.label}
                        </button>
                      ) : (
                        <b className="text-text!">{s.label}</b>
                      )}
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {!s.active ? (
                          <span className={TAG} title="Not offered for new bookings (staff or online). Activate it to book it again.">
                            <X size={11} /> Inactive · not bookable
                          </span>
                        ) : !s.online_bookable ? (
                          canDetails ? (
                            <button type="button" disabled={toggling === s.id} className={`${TAG} border-warning-fg/40 text-warning-fg hover:bg-warning-bg`} title="Clients cannot book this on the online booking page. Click to allow it." onClick={() => void toggle(s, 'online')}>
                              <Globe size={11} /> Not online · make online
                            </button>
                          ) : (
                            <span className={TAG}>
                              <Globe size={11} /> Not online
                            </span>
                          )
                        ) : canDetails ? (
                          <button type="button" disabled={toggling === s.id} className={`${TAG} border-success-fg/40 text-success-fg hover:bg-success-bg`} title="Clients can book this on the online booking page. Click to take it off." onClick={() => void toggle(s, 'online')}>
                            <Globe size={11} /> Online
                          </button>
                        ) : (
                          <span className={`${TAG} text-success-fg`}>
                            <Globe size={11} /> Online
                          </span>
                        )}
                        {s.staff_prices.length > 0 && (
                          <span className={TAG}>
                            {s.staff_prices.length} stylist price{s.staff_prices.length === 1 ? '' : 's'}
                          </span>
                        )}
                        {s.addons.length > 0 && (
                          <span className={TAG}>
                            +{s.addons.length} add-on{s.addons.length === 1 ? '' : 's'}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="w-32 whitespace-nowrap px-4 py-3 align-top text-text-muted">
                      <Clock size={13} className="mr-1 inline" />
                      {mins(s.duration_minutes)}
                      {s.processing_minutes ? <span> +{mins(s.processing_minutes)}</span> : null}
                    </td>
                    <td className="w-32 whitespace-nowrap px-4 py-3 text-right align-top tabular-nums">
                      {s.price_override != null && <span className="mr-2 text-text-muted line-through">{money(s.catalog_price)}</span>}
                      <b>{money(s.price)}</b>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right align-top">
                      {canDetails && (
                        <button type="button" disabled={toggling === s.id} className="rounded-lg px-2 py-1.5 text-sm font-medium text-text-muted hover:bg-surface-hover" title={s.active ? 'Stop new bookings of this service' : 'Allow bookings of this service again'} onClick={() => void toggle(s, 'active')}>
                          {toggling === s.id ? '…' : s.active ? 'Deactivate' : 'Activate'}
                        </button>
                      )}
                      {canView && (
                        <button type="button" disabled title="Not wired yet: the product card (components, history) is not built" className="rounded-lg px-2 py-1.5 text-sm font-medium text-text-muted opacity-50">
                          View
                        </button>
                      )}
                      {canDetails && (
                        <button type="button" className="rounded-lg px-2 py-1.5 text-sm font-medium text-text-muted hover:bg-surface-hover" onClick={() => setDetailsId(s.id)}>
                          Salon details
                        </button>
                      )}
                      {canEdit && (
                        <button type="button" disabled title={NOT_WIRED} className="rounded-lg px-2 py-1.5 text-sm font-medium text-text-muted opacity-50">
                          Edit service
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          ))}
        </FillScroll>
      )}
    </div>
  )
}
