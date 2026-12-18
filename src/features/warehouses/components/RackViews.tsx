import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link, NavLink, useSearchParams } from 'react-router-dom'
import { Ban, Boxes, ChevronLeft, ChevronRight, ClipboardList, Layers, Link2, ListOrdered, Plus, Search, Trash2, X } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { LegacyErrorCard, LegacyLoadingCard } from '../../products/components/LegacyReportStates'
import { ROUTES } from '../../../routes'
import { shortDay } from '../inventoryList.data'
import { usePlacements, useRackAction, useRackCards, useRackProductSearch, type RackCard, type RackShelf, type RackWarehouse } from '../rackViews.data'

// The live Racks module (custom/racks/racksindex.php) as four tabs: Racks (one card per rack with its shelves and
// occupancy), Shelves, Racks list ("Placements — what is where") and Assign products. Labels, messages and the
// write bodies are the live page's; the data is custom/racks/fapi (rackViews.data.ts).

const CONTROL = 'w-full rounded-md border border-input-border bg-input-bg px-3 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'
const BTN = 'inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs text-text hover:bg-surface-hover'
const PRIMARY = 'inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60'
const n = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 3 })

const TABS = [
  { to: ROUTES.racksArea, label: 'Racks', icon: Boxes },
  { to: ROUTES.shelvesList, label: 'Shelves', icon: Layers },
  { to: ROUTES.racksList, label: 'Racks list', icon: ListOrdered },
  { to: ROUTES.productRackAssign, label: 'Assign products', icon: Link2 },
]

function RackTabs() {
  return (
    <nav className="flex flex-wrap gap-4 border-b border-border">
      {TABS.map(({ to, label, icon: Icon }) => (
        <NavLink key={to} to={to} end className={({ isActive }) => `flex items-center gap-1.5 border-b-2 pb-2 text-sm ${isActive ? 'border-brand font-semibold text-text' : 'border-transparent text-text-muted hover:text-text'}`}>
          <Icon size={14} /> {label}
        </NavLink>
      ))}
    </nav>
  )
}

function Panel({ title, extra, children }: { title: ReactNode; extra?: ReactNode; children: ReactNode }) {
  return (
    <Card className="!p-0">
      <div data-banner-keep className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-text!">{title}</h3>
        {extra && <div className="flex flex-wrap gap-1.5">{extra}</div>}
      </div>
      <div className="p-4">{children}</div>
    </Card>
  )
}

function Empty({ icon: Icon, text, children }: { icon: typeof Boxes; text: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 py-6 text-sm text-text-muted" role="status">
      <Icon size={22} />
      <div>{text}</div>
      {children}
    </div>
  )
}

function Occupancy({ used, cap }: { used: number; cap: number | null }) {
  if (cap == null || cap <= 0) return <span className="text-xs text-text-muted">—</span>
  const pct = Math.min(100, Math.round((100 * used) / cap))
  const tone = used > cap ? 'bg-red-500' : pct >= 80 ? 'bg-amber-500' : 'bg-emerald-500'
  return (
    <div className="min-w-[90px]">
      <div className="h-2 rounded bg-surface-hover">
        <div className={`h-2 rounded ${tone}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs text-text-muted">
        {n(used)} / {n(cap)}
      </span>
    </div>
  )
}

// A small dialog: title, body, Cancel and the primary button; the primary handler returns false to keep it open.
function Dialog({ title, children, primary, onPrimary, onClose, busy }: { title: string; children: ReactNode; primary: string; onPrimary: () => void; onClose: () => void; busy?: boolean }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [onClose])
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="w-full max-w-lg rounded-lg border border-border bg-surface shadow-xl">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h3 className="text-sm font-semibold text-text!">{title}</h3>
          <button type="button" aria-label="Close" onClick={onClose} className="text-text-muted hover:text-text">
            <X size={16} />
          </button>
        </div>
        <form
          className="space-y-3 p-4"
          onSubmit={(e) => {
            e.preventDefault()
            onPrimary()
          }}
        >
          {children}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="rounded-md border border-border px-3 py-1.5 text-sm text-text hover:bg-surface-hover">
              Cancel
            </button>
            <button type="submit" disabled={busy} className={PRIMARY}>
              {primary}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}

function Lbl({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-xs text-text-muted">
      {label}
      {children}
    </label>
  )
}

function Notice({ msg, onClose }: { msg: { ok: boolean; text: string } | null; onClose: () => void }) {
  if (!msg) return null
  return (
    <div className={`flex items-center justify-between rounded-md px-3 py-2 text-sm ${msg.ok ? 'bg-emerald-500/10 text-emerald-700' : 'bg-red-500/10 text-red-700'}`} role="status">
      {msg.text}
      <button type="button" aria-label="Dismiss" onClick={onClose}>
        <X size={14} />
      </button>
    </div>
  )
}

const errText = (e: unknown) => (e instanceof Error ? e.message : 'Request failed.')
const whLabel = (w: RackWarehouse) => w.ref + (w.location ? ` — ${w.location}` : '')

type RackDraft = { id?: number; name: string; shortName: string; warehouseId: string; status: string }
type ShelfDraft = { id?: number; rackId: string; ref: string; capacity: string }

function useRackDialogs(racks: RackCard[], warehouses: RackWarehouse[], setMsg: (m: { ok: boolean; text: string }) => void) {
  const act = useRackAction()
  const confirm = useConfirm()
  const [rack, setRack] = useState<RackDraft | null>(null)
  const [shelf, setShelf] = useState<ShelfDraft | null>(null)
  const run = (target: 'racks' | 'assignments', body: Record<string, unknown> & { action: string }, done?: () => void, fallback = 'Saved') =>
    act.mutate(
      { target, body },
      {
        onSuccess: (d) => {
          setMsg({ ok: true, text: (d && typeof d === 'object' && 'message' in d && String((d as { message?: string }).message)) || fallback })
          done?.()
        },
        onError: (e) => setMsg({ ok: false, text: errText(e) }),
      },
    )
  const openRack = (r?: RackCard) => setRack(r ? { id: r.id, name: r.name, shortName: r.shortName, warehouseId: r.warehouse ? String(r.warehouse.id) : '', status: String(r.status) } : { name: '', shortName: '', warehouseId: '', status: '1' })
  const openShelf = (s?: RackShelf, rackId?: number) => setShelf(s ? { id: s.id, rackId: String(s.rackId), ref: s.ref, capacity: s.capacity == null ? '' : String(s.capacity) } : { rackId: String(rackId ?? racks[0]?.id ?? ''), ref: '', capacity: '' })
  const delRack = async (r: RackCard) => {
    if (!(await confirm({ title: `Delete ${r.name}?`, message: 'The rack, its shelves and their placements are deleted. Stock levels are untouched.', confirmLabel: 'Delete', variant: 'danger', warningTitle: '' }))) return
    act.mutate(
      { target: 'racks', body: { action: 'delete_rack', id: r.id } },
      {
        onSuccess: () => setMsg({ ok: true, text: 'Deleted' }),
        onError: async (e) => {
          // The live page asks again when the server wants a confirm (the shelves still hold placements).
          if (!/confirm/i.test(errText(e))) return setMsg({ ok: false, text: errText(e) })
          if (await confirm({ title: `Delete ${r.name}?`, message: `${errText(e)} — everything on its shelves is deleted with it. Stock levels are untouched.`, confirmLabel: 'Delete anyway', variant: 'danger', warningTitle: '' }))
            run('racks', { action: 'delete_rack', id: r.id, confirm: true }, undefined, 'Deleted')
        },
      },
    )
  }
  const delShelf = async (s: RackShelf) => {
    if (await confirm({ title: `Delete shelf ${s.ref}?`, message: 'The shelf and its placements are removed. Stock levels are untouched.', confirmLabel: 'Delete', variant: 'danger', warningTitle: '' }))
      run('racks', { action: 'delete_shelf', shelf_id: s.id }, undefined, 'Deleted')
  }
  const dialogs = (
    <>
      {rack && (
        <Dialog
          title={rack.id ? `Edit rack — ${rack.name}` : 'New rack'}
          primary={rack.id ? 'Save' : 'Create'}
          busy={act.isPending}
          onClose={() => setRack(null)}
          onPrimary={() => {
            if (!rack.name.trim()) return setMsg({ ok: false, text: 'A rack needs a name' })
            run('racks', { action: rack.id ? 'update_rack' : 'create_rack', ...(rack.id ? { id: rack.id } : {}), name: rack.name.trim(), short_name: rack.shortName.trim(), warehouse_id: Number(rack.warehouseId) || 0, status: rack.status }, () => setRack(null))
          }}
        >
          <Lbl label="Name *">
            <input value={rack.name} maxLength={255} onChange={(e) => setRack({ ...rack, name: e.target.value })} className={CONTROL} />
          </Lbl>
          <Lbl label="Short name">
            <input value={rack.shortName} maxLength={255} onChange={(e) => setRack({ ...rack, shortName: e.target.value })} className={CONTROL} />
          </Lbl>
          <div className="grid grid-cols-2 gap-3">
            <Lbl label={rack.id ? 'Warehouse' : 'Warehouse *'}>
              <select value={rack.warehouseId} onChange={(e) => setRack({ ...rack, warehouseId: e.target.value })} className={CONTROL}>
                <option value="">—</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {whLabel(w)}
                  </option>
                ))}
              </select>
            </Lbl>
            <Lbl label="Status">
              <select value={rack.status} onChange={(e) => setRack({ ...rack, status: e.target.value })} className={CONTROL}>
                <option value="1">Active</option>
                <option value="0">Inactive</option>
              </select>
            </Lbl>
          </div>
        </Dialog>
      )}
      {shelf && (
        <Dialog
          title={shelf.id ? `Edit shelf — ${shelf.ref}` : 'New shelf'}
          primary={shelf.id ? 'Save' : 'Create'}
          busy={act.isPending}
          onClose={() => setShelf(null)}
          onPrimary={() => {
            if (!shelf.ref.trim()) return setMsg({ ok: false, text: 'A shelf needs a reference' })
            run('racks', { action: shelf.id ? 'update_shelf' : 'create_shelf', ...(shelf.id ? { shelf_id: shelf.id } : {}), rack_id: Number(shelf.rackId), ref: shelf.ref.trim(), capacity: shelf.capacity }, () => setShelf(null))
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <Lbl label="Rack *">
              <select value={shelf.rackId} onChange={(e) => setShelf({ ...shelf, rackId: e.target.value })} className={CONTROL}>
                {racks.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </Lbl>
            <Lbl label="Reference *">
              <input value={shelf.ref} maxLength={255} onChange={(e) => setShelf({ ...shelf, ref: e.target.value })} className={CONTROL} />
            </Lbl>
            <Lbl label="Capacity">
              <input type="number" min={0} step="any" value={shelf.capacity} onChange={(e) => setShelf({ ...shelf, capacity: e.target.value })} className={CONTROL} />
            </Lbl>
          </div>
        </Dialog>
      )}
    </>
  )
  return { openRack, openShelf, delRack, delShelf, dialogs }
}

function ShelfActions({ s, edit, del }: { s: RackShelf; edit: (s: RackShelf) => void; del: (s: RackShelf) => void }) {
  return (
    <span className="flex justify-end gap-1">
      <button type="button" className={BTN} onClick={() => edit(s)}>
        Edit
      </button>
      <button type="button" className={BTN} aria-label="Delete" onClick={() => del(s)}>
        <Trash2 size={12} />
      </button>
    </span>
  )
}

const shelfLink = (id: number) => `${ROUTES.racksList}?shelf=${id}`

/* ---------------- Racks ---------------- */
export function RacksView() {
  const { data, isLoading, error, refetch } = useRackCards()
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const d = useRackDialogs(data?.racks ?? [], data?.warehouses ?? [], setMsg)
  if (isLoading) return <LegacyLoadingCard label="Loading racks…" />
  if (error || !data) return <LegacyErrorCard title="Couldn't load the racks" message={errText(error)} onRetry={() => void refetch()} />
  const W = data.canWrite
  return (
    <div className="space-y-3">
      <RackTabs />
      <Notice msg={msg} onClose={() => setMsg(null)} />
      {W && (
        <div className="flex justify-end">
          <button type="button" className={PRIMARY} onClick={() => d.openRack()}>
            <Plus size={14} /> New rack
          </button>
        </div>
      )}
      {data.racks.length === 0 ? (
        <Empty icon={Boxes} text="No racks yet.">
          {W && (
            <button type="button" className={PRIMARY} onClick={() => d.openRack()}>
              Create the first rack
            </button>
          )}
        </Empty>
      ) : (
        data.racks.map((rk) => (
          <Panel
            key={rk.id}
            title={
              <>
                <Boxes size={16} /> {rk.name}
                {rk.shortName && <span className="text-xs font-normal text-text-muted">({rk.shortName})</span>}
              </>
            }
            extra={
              W && (
                <>
                  <button type="button" className={BTN} onClick={() => d.openShelf(undefined, rk.id)}>
                    <Plus size={12} /> Shelf
                  </button>
                  <button type="button" className={BTN} onClick={() => d.openRack(rk)}>
                    Edit
                  </button>
                  <button type="button" className={BTN} aria-label="Delete" onClick={() => void d.delRack(rk)}>
                    <Trash2 size={12} />
                  </button>
                </>
              )
            }
          >
            <div className="mb-2 text-xs text-text-muted">
              {rk.warehouse ? (
                <>
                  Warehouse{' '}
                  <Link to={ROUTES.warehouseDetail.replace(':id', String(rk.warehouse.id))} className="text-brand hover:underline">
                    {rk.warehouse.ref}
                  </Link>
                </>
              ) : (
                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-700">no warehouse</span>
              )}
              {' · '}
              <span className={`rounded px-1.5 py-0.5 ${rk.active ? 'bg-emerald-500/15 text-emerald-700' : 'bg-gray-500/15 text-text-muted'}`}>{rk.active ? 'Active' : 'Inactive'}</span>
              {` · ${rk.occupancy.shelves} shelf/shelves`}
              {rk.occupancy.capacityTotal != null && ` · ${n(rk.occupancy.usedTotal)} / ${n(rk.occupancy.capacityTotal)} used`}
              {rk.dateCreated && ` · created ${shortDay(rk.dateCreated)}`}
            </div>
            {rk.shelves.length === 0 ? (
              <Empty icon={Layers} text="No shelves in this rack yet." />
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-text-muted">
                    <th className="py-2">Shelf</th>
                    <th className="py-2 text-right">Capacity</th>
                    <th className="py-2 text-right">Used</th>
                    <th className="py-2 pl-4">Occupancy</th>
                    <th className="py-2 text-right">Items</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rk.shelves.map((s) => (
                    <tr key={s.id} className="border-b border-border last:border-0">
                      <td className="py-2">
                        <Link to={shelfLink(s.id)} className="font-semibold text-brand hover:underline">
                          {s.ref}
                        </Link>
                      </td>
                      <td className="py-2 text-right">{s.capacity != null ? n(s.capacity) : <span className="text-text-muted">—</span>}</td>
                      <td className="py-2 text-right">{n(s.usedQty)}</td>
                      <td className="py-2 pl-4">
                        <Occupancy used={s.usedQty} cap={s.capacity} />
                      </td>
                      <td className="py-2 text-right text-xs">{s.entries}</td>
                      <td className="py-2">{W && <ShelfActions s={s} edit={(x) => d.openShelf(x)} del={(x) => void d.delShelf(x)} />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
        ))
      )}
      {d.dialogs}
    </div>
  )
}

/* ---------------- Shelves ---------------- */
export function ShelvesView() {
  const { data, isLoading, error, refetch } = useRackCards()
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const d = useRackDialogs(data?.racks ?? [], data?.warehouses ?? [], setMsg)
  if (isLoading) return <LegacyLoadingCard label="Loading shelves…" />
  if (error || !data) return <LegacyErrorCard title="Couldn't load the shelves" message={errText(error)} onRetry={() => void refetch()} />
  const W = data.canWrite
  const rows = data.racks.flatMap((rk) => rk.shelves.map((s) => ({ rk, s })))
  return (
    <div className="space-y-3">
      <RackTabs />
      <Notice msg={msg} onClose={() => setMsg(null)} />
      <Panel
        title="Shelves"
        extra={
          W &&
          data.racks.length > 0 && (
            <button type="button" className={PRIMARY} onClick={() => d.openShelf()}>
              <Plus size={14} /> New shelf
            </button>
          )
        }
      >
        {rows.length === 0 ? (
          data.racks.length ? (
            <Empty icon={Layers} text="No shelves yet.">
              {W && (
                <button type="button" className={PRIMARY} onClick={() => d.openShelf()}>
                  Create the first shelf
                </button>
              )}
            </Empty>
          ) : (
            <Empty icon={Layers} text="No racks yet — create a rack first.">
              <Link to={ROUTES.racksArea} className={PRIMARY}>
                Go to Racks
              </Link>
            </Empty>
          )
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-text-muted">
                <th className="py-2">Rack</th>
                <th className="py-2">Shelf</th>
                <th className="py-2 text-right">Capacity</th>
                <th className="py-2 text-right">Used</th>
                <th className="py-2 pl-4">Occupancy</th>
                <th className="py-2 text-right">Items</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map(({ rk, s }) => (
                <tr key={s.id} className="border-b border-border last:border-0">
                  <td className="py-2 text-text!">{rk.name}</td>
                  <td className="py-2">
                    <Link to={shelfLink(s.id)} className="font-semibold text-brand hover:underline">
                      {s.ref}
                    </Link>
                  </td>
                  <td className="py-2 text-right">{s.capacity != null ? n(s.capacity) : '—'}</td>
                  <td className="py-2 text-right">{n(s.usedQty)}</td>
                  <td className="py-2 pl-4">
                    <Occupancy used={s.usedQty} cap={s.capacity} />
                  </td>
                  <td className="py-2 text-right text-xs">{s.entries}</td>
                  <td className="py-2">{W && <ShelfActions s={s} edit={(x) => d.openShelf(x)} del={(x) => void d.delShelf(x)} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
      {d.dialogs}
    </div>
  )
}

/* ---------------- Racks list (placements) ---------------- */
type PDraft = { rack: string; shelf: string; warehouse: string; lot: string; product: string; productText: string }

export function PlacementsView() {
  const [sp, setSp] = useSearchParams()
  const q = { rack: sp.get('rack') ?? '', shelf: sp.get('shelf') ?? '', warehouse: sp.get('warehouse') ?? '', lot: sp.get('lot') ?? '', product: sp.get('product') ?? '' }
  const page = Number(sp.get('page')) || 1
  const push = (patch: Record<string, string | number>) => {
    const next = new URLSearchParams(sp)
    for (const [k, v] of Object.entries(patch)) {
      if (v === '' || v == null) next.delete(k)
      else next.set(k, String(v))
    }
    setSp(next)
  }
  const racksQ = useRackCards()
  const { data, isLoading, error, refetch } = usePlacements({ page, limit: 50, ...q })
  const [draft, setDraft] = useState<PDraft>({ ...q, productText: '' })
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [edit, setEdit] = useState<{ id: number; product: string; qty: string; lot: string } | null>(null)
  const [move, setMove] = useState<{ id: number; product: string; shelf: string } | null>(null)
  const search = useRackProductSearch(draft.product ? '' : draft.productText)
  const act = useRackAction()
  const confirm = useConfirm()
  useEffect(() => setDraft((d) => ({ ...d, ...q })), [sp]) // eslint-disable-line react-hooks/exhaustive-deps

  const racks = useMemo(() => racksQ.data?.racks ?? [], [racksQ.data])
  const allShelves = useMemo(() => racks.flatMap((rk) => rk.shelves.map((s) => ({ id: s.id, label: `${rk.name} › ${s.ref}`, rackId: rk.id }))), [racks])
  const W = racksQ.data?.canWrite !== false
  const run = (body: Record<string, unknown> & { action: string }, fallback: string, done?: () => void) =>
    act.mutate({ target: 'assignments', body }, { onSuccess: (r) => (setMsg({ ok: true, text: (r as { message?: string })?.message || fallback }), done?.()), onError: (e) => setMsg({ ok: false, text: errText(e) }) })

  if (isLoading || racksQ.isLoading) return <LegacyLoadingCard label="Loading placements…" />
  if (error || !data) return <LegacyErrorCard title="Couldn't load the placements" message={errText(error)} onRetry={() => void refetch()} />
  const start = (data.page - 1) * 50 + 1
  const end = Math.min(data.total, data.page * 50)

  return (
    <div className="space-y-3">
      <RackTabs />
      <Notice msg={msg} onClose={() => setMsg(null)} />
      <Panel title="Placements — what is where">
        <form
          role="search"
          className="mb-3 grid grid-cols-2 items-end gap-2 md:grid-cols-5"
          onSubmit={(e) => {
            e.preventDefault()
            push({ page: 1, rack: draft.rack, shelf: draft.shelf, warehouse: draft.warehouse, lot: draft.lot, product: draft.product })
          }}
        >
          <Lbl label="Rack">
            <select value={draft.rack} onChange={(e) => push({ rack: e.target.value, shelf: '', page: 1 })} className={CONTROL}>
              <option value="">All racks</option>
              {racks.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </Lbl>
          <Lbl label="Shelf">
            <select value={draft.shelf} onChange={(e) => setDraft({ ...draft, shelf: e.target.value })} className={CONTROL}>
              <option value="">All shelves</option>
              {allShelves
                .filter((s) => !q.rack || String(s.rackId) === q.rack)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
            </select>
          </Lbl>
          <Lbl label="Warehouse">
            <select value={draft.warehouse} onChange={(e) => setDraft({ ...draft, warehouse: e.target.value })} className={CONTROL}>
              <option value="">All</option>
              {(racksQ.data?.warehouses ?? []).map((w) => (
                <option key={w.id} value={w.id}>
                  {whLabel(w)}
                </option>
              ))}
            </select>
          </Lbl>
          <Lbl label="Lot">
            <input value={draft.lot} onChange={(e) => setDraft({ ...draft, lot: e.target.value })} className={CONTROL} />
          </Lbl>
          <Lbl label="Product">
            <span className="relative">
              <input value={draft.productText} onChange={(e) => setDraft({ ...draft, productText: e.target.value, product: '' })} placeholder="ref or name…" className={CONTROL} />
              {!draft.product && draft.productText.trim().length >= 2 && search.data && (
                <span className="absolute left-0 right-0 top-full z-20 mt-1 block rounded-md border border-border bg-surface shadow-lg">
                  {search.data.length === 0 ? (
                    <span className="block px-3 py-1.5 text-xs text-text-muted">No match</span>
                  ) : (
                    search.data.map((p) => (
                      <button key={p.id} type="button" onClick={() => setDraft({ ...draft, product: String(p.id), productText: `${p.ref} ${p.label}` })} className="block w-full px-3 py-1.5 text-left text-xs text-text hover:bg-surface-hover">
                        {p.ref} <span className="text-text-muted">{p.label}</span>
                      </button>
                    ))
                  )}
                </span>
              )}
            </span>
          </Lbl>
          <div className="col-span-2 flex gap-2 md:col-span-5">
            <button type="submit" className={PRIMARY}>
              <Search size={14} /> Apply
            </button>
            <button type="button" className="rounded-md border border-border px-3 py-1.5 text-sm text-text hover:bg-surface-hover" onClick={() => (setDraft({ rack: '', shelf: '', warehouse: '', lot: '', product: '', productText: '' }), push({ rack: '', shelf: '', warehouse: '', lot: '', product: '', page: '' }))}>
              Reset
            </button>
            {q.shelf && W && (
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded-md border border-border px-3 py-1.5 text-sm text-text hover:bg-surface-hover"
                onClick={async () => {
                  if (await confirm({ title: 'Clear this shelf?', message: 'Every placement on it is removed. Stock levels are untouched.', confirmLabel: 'Clear', variant: 'danger', warningTitle: '' })) run({ action: 'clear', shelf_id: Number(q.shelf), confirm: true }, 'Cleared')
                }}
              >
                <Ban size={14} /> Clear this shelf
              </button>
            )}
          </div>
        </form>
        {data.rows.length === 0 ? (
          <Empty icon={ClipboardList} text="No placements match." />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-text-muted">
                <th className="py-2">Rack</th>
                <th className="py-2">Shelf</th>
                <th className="py-2">Product</th>
                <th className="py-2">Lot</th>
                <th className="py-2 text-right">Qty</th>
                <th className="py-2 text-right">Value (cost)</th>
                <th className="py-2 pl-4">Warehouse</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.rows.map((x) => (
                <tr key={x.id} className="border-b border-border last:border-0">
                  <td className="py-2 text-text!">{x.rack.name}</td>
                  <td className="py-2">
                    <button type="button" onClick={() => push({ shelf: x.shelf.id, page: 1 })} className="text-brand hover:underline">
                      {x.shelf.ref}
                    </button>
                  </td>
                  <td className="py-2">
                    {x.product.id ? (
                      <>
                        <Link to={ROUTES.productDetail.replace(':id', String(x.product.id))} className="font-semibold text-brand hover:underline">
                          {x.product.ref}
                        </Link>
                        <div className="text-xs text-text-muted">{x.product.label}</div>
                      </>
                    ) : (
                      <span className="text-text-muted">product gone</span>
                    )}
                  </td>
                  <td className="py-2">{x.lot}</td>
                  <td className="py-2 text-right">{n(x.qty)}</td>
                  <td className="py-2 text-right text-xs">{x.valueAtCost.toLocaleString('en-US', { maximumFractionDigits: 2 })}</td>
                  <td className="py-2 pl-4">{x.warehouse ? x.warehouse.ref : <span className="text-text-muted">—</span>}</td>
                  <td className="py-2">
                    {W && (
                      <span className="flex justify-end gap-1 whitespace-nowrap">
                        <button type="button" className={BTN} onClick={() => setEdit({ id: x.id, product: x.product.ref, qty: String(x.qty), lot: x.lot })}>
                          Edit
                        </button>
                        <button type="button" className={BTN} onClick={() => setMove({ id: x.id, product: x.product.ref, shelf: String(allShelves[0]?.id ?? '') })}>
                          Move
                        </button>
                        <button
                          type="button"
                          className={BTN}
                          aria-label="Remove"
                          onClick={async () => {
                            if (await confirm({ title: 'Remove placement?', message: `The product ${x.product.ref} is removed from the shelf. Stock levels are untouched.`, confirmLabel: 'Remove', variant: 'danger', warningTitle: '' })) run({ action: 'remove', id: x.id }, 'Removed')
                          }}
                        >
                          <X size={12} />
                        </button>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
          <span>{data.total ? `${start}–${end} of ${data.total.toLocaleString('en-US')} · qty ${n(data.qtyOnPage)} on this page` : '0 results'}</span>
          <span className="flex items-center gap-2">
            <button type="button" aria-label="Previous page" disabled={data.page <= 1} onClick={() => push({ page: data.page - 1 })} className="rounded-md border border-border p-1 disabled:opacity-40">
              <ChevronLeft size={14} />
            </button>
            Page {data.page} / {Math.max(1, data.pages)}
            <button type="button" aria-label="Next page" disabled={data.page >= data.pages} onClick={() => push({ page: data.page + 1 })} className="rounded-md border border-border p-1 disabled:opacity-40">
              <ChevronRight size={14} />
            </button>
          </span>
        </div>
      </Panel>
      <p className="text-xs text-text-muted">A placement is a location record only — it does not move or reserve stock.</p>
      {edit && (
        <Dialog
          title={`Edit placement — ${edit.product}`}
          primary="Save"
          busy={act.isPending}
          onClose={() => setEdit(null)}
          onPrimary={() => {
            const qty = parseFloat(edit.qty)
            if (!(qty > 0)) return setMsg({ ok: false, text: 'Qty must be above zero' })
            run({ action: 'update', id: edit.id, qty, lot: edit.lot }, 'Updated', () => setEdit(null))
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <Lbl label="Qty *">
              <input type="number" min={0} step={1} value={edit.qty} onChange={(e) => setEdit({ ...edit, qty: e.target.value })} className={CONTROL} />
            </Lbl>
            <Lbl label="Lot">
              <input value={edit.lot} onChange={(e) => setEdit({ ...edit, lot: e.target.value })} className={CONTROL} />
            </Lbl>
          </div>
        </Dialog>
      )}
      {move && (
        <Dialog title={`Move placement — ${move.product}`} primary="Move" busy={act.isPending} onClose={() => setMove(null)} onPrimary={() => run({ action: 'move', id: move.id, shelf_id: Number(move.shelf) }, 'Moved', () => setMove(null))}>
          <Lbl label="To shelf">
            <select value={move.shelf} onChange={(e) => setMove({ ...move, shelf: e.target.value })} className={CONTROL}>
              {allShelves.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </Lbl>
        </Dialog>
      )}
    </div>
  )
}

/* ---------------- Assign products ---------------- */
type ARow = { id: number; ref: string; label: string; lotTracked: boolean; qty: string; lot: string }

export function AssignView() {
  const { data, isLoading, error, refetch } = useRackCards()
  const [rackId, setRackId] = useState('')
  const [shelfId, setShelfId] = useState('')
  const [mode, setMode] = useState('add')
  const [term, setTerm] = useState('')
  const [rows, setRows] = useState<ARow[]>([])
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const search = useRackProductSearch(term)
  const act = useRackAction()
  if (isLoading) return <LegacyLoadingCard label="Loading racks…" />
  if (error || !data) return <LegacyErrorCard title="Couldn't load the racks" message={errText(error)} onRetry={() => void refetch()} />
  if (!data.canWrite) return <LegacyErrorCard title="Assign products" message="You do not have permission to assign products." onRetry={() => void refetch()} />
  const rack = data.racks.find((r) => String(r.id) === rackId)

  function submit(e: React.SubmitEvent) {
    e.preventDefault()
    if (!Number(shelfId)) return setMsg({ ok: false, text: 'Pick the shelf first.' })
    const body = rows.map((p) => ({ product_id: p.id, qty: parseInt(p.qty, 10) || 0, ...(p.lot ? { lot: p.lot } : {}) })).filter((x) => x.qty > 0)
    if (!body.length) return setMsg({ ok: false, text: 'Add at least one product with a qty above zero.' })
    act.mutate(
      { target: 'assignments', body: { action: 'assign', shelf_id: Number(shelfId), rows: body, mode } },
      { onSuccess: (r) => (setMsg({ ok: true, text: (r as { message?: string })?.message || 'Assigned' }), setRows([])), onError: (er) => setMsg({ ok: false, text: errText(er) }) },
    )
  }

  return (
    <div className="space-y-3">
      <RackTabs />
      <Notice msg={msg} onClose={() => setMsg(null)} />
      <Panel title="Assign products to a shelf">
        <form onSubmit={submit} className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Lbl label="Rack *">
            <select value={rackId} onChange={(e) => (setRackId(e.target.value), setShelfId(''))} className={CONTROL}>
              <option value="">Pick a rack…</option>
              {data.racks
                .filter((r) => r.active)
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                    {r.warehouse ? ` (${r.warehouse.ref})` : ''}
                  </option>
                ))}
            </select>
          </Lbl>
          <Lbl label="Shelf *">
            <select value={shelfId} disabled={!rack} onChange={(e) => setShelfId(e.target.value)} className={CONTROL}>
              {!rack ? (
                <option value="">Pick a rack first</option>
              ) : rack.shelves.length ? (
                <>
                  <option value="">Pick a shelf…</option>
                  {rack.shelves.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.ref}
                      {s.capacity != null ? ` (${n(s.usedQty)}/${n(s.capacity)})` : ''}
                    </option>
                  ))}
                </>
              ) : (
                <option value="">No shelves in this rack</option>
              )}
            </select>
          </Lbl>
          <Lbl label="Mode">
            <select value={mode} onChange={(e) => setMode(e.target.value)} className={CONTROL}>
              <option value="add">Add to existing qty</option>
              <option value="replace">Replace the shelf's rows for these products</option>
            </select>
          </Lbl>
          <div className="relative md:col-span-3">
            <Lbl label="Add products">
              <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Type a ref, name or barcode, then pick — adds a row" className={CONTROL} />
            </Lbl>
            {term.trim().length >= 2 && search.data && (
              <div className="absolute left-0 right-0 top-full z-20 mt-1 rounded-md border border-border bg-surface shadow-lg">
                {search.data.length === 0 ? (
                  <div className="px-3 py-1.5 text-xs text-text-muted">No match</div>
                ) : (
                  search.data.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        if (!rows.some((x) => x.id === p.id)) setRows([...rows, { id: p.id, ref: p.ref, label: p.label, lotTracked: p.lotTracked, qty: '1', lot: '' }])
                        setTerm('')
                      }}
                      className="block w-full px-3 py-1.5 text-left text-xs text-text hover:bg-surface-hover"
                    >
                      {p.ref} <span className="text-text-muted">{p.label}</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
          <table className="w-full text-sm md:col-span-3">
            <thead>
              <tr className="border-b border-border text-left text-xs text-text-muted">
                <th className="py-2">Product</th>
                <th className="w-[120px] py-2">Qty *</th>
                <th className="w-[200px] py-2">Lot</th>
                <th className="w-[60px]" />
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-2 text-xs text-text-muted">
                    No products yet — search above to add.
                  </td>
                </tr>
              ) : (
                rows.map((p, i) => (
                  <tr key={p.id} className="border-b border-border last:border-0">
                    <td className="py-1.5">
                      <span className="font-semibold text-text!">{p.ref}</span> <span className="text-text-muted">{p.label}</span>
                    </td>
                    <td className="py-1.5 pr-2">
                      <input type="number" min={1} step={1} aria-label="Qty" value={p.qty} onChange={(e) => setRows(rows.map((r, j) => (j === i ? { ...r, qty: e.target.value } : r)))} className={CONTROL} />
                    </td>
                    <td className="py-1.5 pr-2">
                      <input aria-label="Lot" value={p.lot} placeholder={p.lotTracked ? 'required — lot-tracked' : undefined} onChange={(e) => setRows(rows.map((r, j) => (j === i ? { ...r, lot: e.target.value } : r)))} className={CONTROL} />
                    </td>
                    <td className="py-1.5">
                      <button type="button" aria-label="Remove row" className={BTN} onClick={() => setRows(rows.filter((_, j) => j !== i))}>
                        <X size={12} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          <div className="flex items-center gap-2 md:col-span-3">
            <button type="submit" disabled={act.isPending} className={PRIMARY}>
              <Link2 size={14} /> Assign
            </button>
            <span className="text-xs text-text-muted">Integer quantities only; a placement is a location record, not a stock move.</span>
          </div>
        </form>
      </Panel>
    </div>
  )
}
