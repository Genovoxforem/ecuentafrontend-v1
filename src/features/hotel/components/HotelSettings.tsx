import { useMemo, useState } from 'react'
import { Pencil, Trash2, X, LoaderCircle, Receipt, Smartphone, Coins as CoinsIcon, Lock, RotateCw, AlertTriangle } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import {
  useHotelSettingsBundle,
  useHotelSaveType,
  useHotelDelType,
  useHotelRoomsAdmin,
  useHotelSaveRoom,
  useHotelCreateRoomFormOptions,
  useHotelVatRates,
  useHotelUnits,
  useHotelTlCodes,
  useHotelFeatures,
  useHotelSaveFeatureFull,
  useHotelDelFeature,
  useHotelDelRoom,
  useHotelZraSyncRoom,
  useHotelFxAdmin,
  useHotelQuoteCfg,
  useHotelSaveQuoteCfg,
  useHotelToken,
  type HotelFeatureRow,
  type HotelTypeKind,
  type HotelSettingsTypeRow,
} from '../hotel.queries'
import { useConfirm } from '../../../shared/components/ConfirmDialog'

const fieldCls = 'h-9 px-3 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30'
// api.php sends every status as a string ("1"), so compare with Number() (checked on newecuenta 28 Dec 2026).
const isOn = (s: unknown) => Number(s) === 1

// Real Settings tab (live app.php #settings, checked 28 Dec 2026). Live removed its "Payments / Default bank
// account" card (loadPayCfg: "DEFAULT BANK REMOVED"), so it is gone here too.
// Older note: full property-configuration dashboard. Floors/Room
// Types don't persist (savetype returns ok:true but silently no-ops) and
// "+ Add Suite" fails with "Could not create room product" — both buttons
// stay, matching the real page. "Integrations" is static content.
function TypeSection({ kind, label }: { kind: HotelTypeKind; label: string }) {
  const confirm = useConfirm()
  const { data: settings, isLoading } = useHotelSettingsBundle()
  const { data: token } = useHotelToken()
  const save = useHotelSaveType()
  const del = useHotelDelType()
  const [editing, setEditing] = useState<{ id?: string; name: string; status: 0 | 1 | 2 } | null>(null)
  const [saveError, setSaveError] = useState('')

  const rows: HotelSettingsTypeRow[] = settings?.[kind === 'roomtype' ? 'roomtype' : kind] ?? []

  function handleSave() {
    if (!token || !editing || !editing.name.trim()) return
    setSaveError('')
    save.mutate(
      { kind, id: editing.id, name: editing.name, status: editing.status, token },
      { onSuccess: () => setEditing(null), onError: (e) => setSaveError(e instanceof Error ? e.message : 'Failed to save.') },
    )
  }

  return (
    <Card className="!h-auto">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold text-text!">{label}</h3>
        <button type="button" onClick={() => setEditing({ name: '', status: 1 })} className="rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-hover">
          + Add
        </button>
      </div>

      {editing && (
        <div className="mb-3 flex items-center gap-2">
          <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="Name" className={`flex-1 ${fieldCls}`} />
          <select value={editing.status} onChange={(e) => setEditing({ ...editing, status: Number(e.target.value) as 0 | 1 | 2 })} className={fieldCls}>
            <option value={1}>Active</option>
            <option value={2}>Inactive</option>
          </select>
          <button type="button" disabled={!token || save.isPending} onClick={handleSave} className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-2 text-xs text-white disabled:opacity-50">
            {save.isPending && <LoaderCircle size={12} className="animate-spin" />} Save
          </button>
          <button type="button" onClick={() => setEditing(null)} className="p-2 rounded-md text-text-faint hover:bg-surface-hover">
            <X size={14} />
          </button>
        </div>
      )}
      {saveError && <p className="text-xs text-danger mb-2">{saveError}</p>}

      {isLoading ? (
        <p className="text-sm text-text-faint py-2">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-text-faint italic py-6 text-center">None yet — add one.</p>
      ) : (
        <div className="divide-y divide-border">
          {rows.map((r) => (
            <div key={r.id} className="flex items-center justify-between py-2">
              <span className="text-sm text-text!">{r.name}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!token}
                  onClick={() => token && save.mutate({ kind, id: r.id, name: r.name, status: isOn(r.status) ? 2 : 1, token })}
                  title="Toggle status"
                  className={`text-xs px-2 py-0.5 rounded-full ${isOn(r.status) ? 'bg-success-bg text-success-fg' : 'bg-neutral-bg text-neutral-fg'}`}
                >
                  {isOn(r.status) ? 'Active' : 'Inactive'}
                </button>
                <button type="button" onClick={() => setEditing({ id: r.id, name: r.name, status: Number(r.status) as 0 | 1 | 2 })} className="p-1.5 rounded-md text-text-faint hover:bg-surface-hover">
                  <Pencil size={13} />
                </button>
                <button
                  type="button"
                  disabled={!token}
                  onClick={async () => token && (await confirm(`Delete "${r.name}"?`)) && del.mutate({ kind, id: r.id, token })}
                  className="p-1.5 rounded-md text-danger hover:bg-surface-hover"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}

// Live loadRoomsAdmin(): search over suite/type/floor/status, "N suite(s)", 10 a page, ZRA code + status with Update ZRA,
// delete locked once ZRA has registered the suite.
function SuitesTable({ rows }: { rows: import('../hotel.queries').HotelRoomAdmin[] }) {
  const confirm = useConfirm()
  const { data: token } = useHotelToken()
  const { data: settings } = useHotelSettingsBundle()
  const zra = useHotelZraSyncRoom()
  const del = useHotelDelRoom()
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const floorName = (id: string) => (settings?.floor ?? []).find((f) => String(f.id) === String(id))?.name ?? id
  const ql = q.toLowerCase()
  const fr = rows.filter((r) => `${r.no || ''} ${r.type || ''} ${r.floor || ''} ${isOn(r.status) ? 'active' : 'out of service'}`.toLowerCase().includes(ql))
  const pages = Math.max(1, Math.ceil(fr.length / 10))
  const pg = Math.min(Math.max(1, page), pages)
  const slice = fr.slice((pg - 1) * 10, pg * 10)

  async function syncZra(pid: number) {
    if (!token) return
    if (!pid) return window.alert('No product for this room')
    try {
      const j = (await zra.mutateAsync({ pid: Number(pid), token })) as { itemcd?: string }
      window.alert(`ZRA registered: ${j?.itemcd || ''}`)
    } catch (e) {
      window.alert(`ZRA: ${e instanceof Error ? e.message : 'failed'}`)
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2.5 mb-2.5">
        <input
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setPage(1)
          }}
          placeholder="Search suite, type, floor, status…"
          className={`flex-1 min-w-[220px] max-w-[340px] ${fieldCls}`}
        />
        <span className="text-xs text-text-faint">{fr.length}{q ? ` of ${rows.length}` : ''} suite(s)</span>
      </div>
      <div className="overflow-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border">
              <th className="font-medium px-2 py-2">Suite</th><th className="font-medium px-2 py-2">Type</th><th className="font-medium px-2 py-2">Floor</th>
              <th className="font-medium px-2 py-2">Rate</th><th className="font-medium px-2 py-2">Status</th><th className="font-medium px-2 py-2">ZRA Code</th>
              <th className="font-medium px-2 py-2">ZRA Status</th><th className="px-2 py-2" />
            </tr>
          </thead>
          <tbody>
            {slice.length === 0 ? (
              <tr><td colSpan={8} className="px-2 py-3.5 text-center text-xs text-text-faint">No matches</td></tr>
            ) : (
              slice.map((r) => {
                const ok = r.zracode === '000'
                return (
                  <tr key={r.id} className="border-b border-border last:border-0">
                    <td className="px-2 py-2 font-semibold text-text!">{r.no}</td>
                    <td className="px-2 py-2 text-text-muted">{r.type}</td>
                    <td className="px-2 py-2 text-text-muted">{floorName(r.floor)}</td>
                    <td className="px-2 py-2 text-text-muted tabular-nums">K{Number(r.rate_ttc ?? r.rate ?? 0).toLocaleString()}</td>
                    <td className="px-2 py-2">
                      <span className={`text-xs px-2 py-0.5 rounded-full ${isOn(r.status) ? 'bg-success-bg text-success-fg' : 'bg-warning-bg text-warning-fg'}`}>{isOn(r.status) ? 'Active' : 'Out of service'}</span>
                    </td>
                    <td className="px-2 py-2 text-xs text-text-muted tabular-nums">{r.zraid || '—'}</td>
                    <td className="px-2 py-2 whitespace-nowrap">
                      {ok ? (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-success-bg text-success-fg">{r.zrastatus || 'It is succeeded'}</span>
                      ) : (
                        <>
                          <span title={r.zrastatus || 'Not synced'} className="text-xs px-2 py-0.5 rounded-full bg-warning-bg text-warning-fg">{r.zracode ? `Failed ${r.zracode}` : 'Not synced'}</span>
                          <button type="button" disabled={!token || zra.isPending} onClick={() => syncZra(r.pid)} className="ml-1.5 rounded-md border border-border px-2 py-0.5 text-xs text-text-muted hover:bg-surface-hover disabled:opacity-40">
                            Update ZRA
                          </button>
                        </>
                      )}
                    </td>
                    <td className="px-2 py-2 text-right">
                      {ok ? (
                        <span title="Registered with ZRA (It is succeeded) - cannot be deleted" className="inline-flex p-1.5 text-text-faint opacity-40 cursor-not-allowed"><Lock size={13} /></span>
                      ) : (
                        <button
                          type="button"
                          disabled={!token}
                          onClick={async () => token && (await confirm('Delete this suite?')) && del.mutate({ id: r.id, token })}
                          className="p-1.5 rounded-md text-danger hover:bg-surface-hover"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="flex items-center justify-between mt-2.5 text-xs text-text-faint">
          <button type="button" disabled={pg <= 1} onClick={() => setPage(pg - 1)} className="rounded-md border border-border px-3 py-1.5 disabled:opacity-40">← Prev</button>
          <span>Page {pg} of {pages}</span>
          <button type="button" disabled={pg >= pages} onClick={() => setPage(pg + 1)} className="rounded-md border border-border px-3 py-1.5 disabled:opacity-40">Next →</button>
        </div>
      )}
    </>
  )
}

function RoomsSection() {
  const { data: rooms, isLoading } = useHotelRoomsAdmin()
  const { data: token } = useHotelToken()
  const { data: formOptions } = useHotelCreateRoomFormOptions()
  const { data: vatRates } = useHotelVatRates()
  const { data: units } = useHotelUnits()
  const { data: tlCodes } = useHotelTlCodes()
  const save = useHotelSaveRoom()

  const [showForm, setShowForm] = useState(false)
  const [no, setNo] = useState('')
  const [ty, setTy] = useState('')
  const [floor, setFloor] = useState('')
  const [rate, setRate] = useState('0')
  const [status, setStatus] = useState<0 | 1 | 2>(1)
  const [formError, setFormError] = useState('')

  const qtyUnits = (units ?? []).filter((u) => u.ut === 'qty')
  const packUnits = (units ?? []).filter((u) => u.ut === 'pack')

  function handleSave() {
    if (!token) return
    if (!no.trim() || !ty || !floor) return setFormError('Suite #, Type and Floor are all required.')
    setFormError('')
    const vat = vatRates?.[0]
    const tl = tlCodes?.[0]
    save.mutate(
      {
        no,
        ty,
        floor,
        rate: Number(rate) || 0,
        status,
        cls: 'Service',
        country: '239',
        unit: String(qtyUnits[0]?.id ?? '31'),
        packing: String(packUnits[0]?.id ?? '45'),
        pbt: 'HT',
        tva: Number(vat?.taux ?? 16),
        vatcode: vat?.code ?? '',
        tl: tl ? `${tl.rate} (${tl.code})` : '',
        token,
      },
      {
        onSuccess: () => {
          setShowForm(false)
          setNo('')
          setTy('')
          setFloor('')
          setRate('0')
        },
        onError: (e) => setFormError(e instanceof Error ? e.message : 'Failed to save.'),
      },
    )
  }

  return (
    <Card className="!h-auto">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold text-text!">Rooms</h3>
        <button type="button" onClick={() => setShowForm((v) => !v)} className="rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-hover">
          + Add Suite
        </button>
      </div>

      {showForm && (
        <div className="mb-3 p-3 rounded-lg border border-border">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <input value={no} onChange={(e) => setNo(e.target.value.slice(0, 6))} placeholder="Suite #" className={fieldCls} />
            <select value={ty} onChange={(e) => setTy(e.target.value)} className={fieldCls}>
              <option value="">Type</option>
              {(formOptions?.roomTypes ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <select value={floor} onChange={(e) => setFloor(e.target.value)} className={fieldCls}>
              <option value="">Floor</option>
              {(formOptions?.floors ?? []).map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
            <input type="number" min={0} value={rate} onChange={(e) => setRate(e.target.value)} placeholder="Rate" className={fieldCls} />
            <select value={status} onChange={(e) => setStatus(Number(e.target.value) as 0 | 1 | 2)} className={fieldCls}>
              <option value={1}>Active</option>
              <option value={2}>Out of service</option>
            </select>
          </div>
          {formError && <p className="text-xs text-danger mt-2">{formError}</p>}
          <div className="flex gap-2 mt-2">
            <button
              type="button"
              disabled={!token || save.isPending}
              onClick={handleSave}
              className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-hover disabled:opacity-50"
            >
              {save.isPending && <LoaderCircle size={12} className="animate-spin" />} Save
            </button>
            <button type="button" onClick={() => setShowForm(false)} className="rounded-md border border-border px-3 py-1.5 text-xs font-medium text-text hover:bg-surface-hover">
              Cancel
            </button>
          </div>
        </div>
      )}

      {isLoading ? (
        <p className="text-sm text-text-faint py-2">Loading…</p>
      ) : rooms && rooms.length === 0 ? (
        <p className="text-sm text-text-faint italic py-6 text-center">No suites yet — add one.</p>
      ) : (
        <SuitesTable rows={rooms ?? []} />
      )}
    </Card>
  )
}

function FeaturesSection() {
  const confirm = useConfirm()
  const { data: features, isLoading } = useHotelFeatures()
  const { data: token } = useHotelToken()
  const save = useHotelSaveFeatureFull()
  const del = useHotelDelFeature()

  const [showForm, setShowForm] = useState(false)
  const [featureType, setFeatureType] = useState<'complementary' | 'facility' | 'amenities'>('complementary')
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('0')
  const [status, setStatus] = useState<1 | 2>(1)
  const [formError, setFormError] = useState('')

  const zra = useHotelZraSyncRoom()
  const [q, setQ] = useState('')
  const [stat, setStat] = useState<'all' | 'active' | 'off'>('all')
  const [pages, setPages] = useState<{ comp: number; svc: number }>({ comp: 1, svc: 1 })
  // Live loadFeatures(): two lists — complimentary (not a product, not paid) and chargeable services (products / paid).
  const lists = useMemo(() => {
    const rows = features ?? []
    const ql = q.trim().toLowerCase()
    const keep = (r: HotelFeatureRow) => {
      if (stat === 'active' && !isOn(r.status)) return false
      if (stat === 'off' && isOn(r.status)) return false
      return !ql || String(r.name || '').toLowerCase().includes(ql) || String(r.ref || '').toLowerCase().includes(ql)
    }
    const allComp = rows.filter((r) => r.src !== 'prod' && (r.ftype || '') !== 'paid')
    const allSvc = rows.filter((r) => r.src === 'prod' || (r.ftype || '') === 'paid')
    return { allComp, allSvc, comp: allComp.filter(keep), svc: allSvc.filter(keep) }
  }, [features, q, stat])
  const filtering = q.trim() !== '' || stat !== 'all'
  const resetPages = () => setPages({ comp: 1, svc: 1 })

  async function syncZra(pid: string) {
    if (!token) return
    try {
      const j = (await zra.mutateAsync({ pid: Number(pid), token })) as { itemcd?: string }
      window.alert(`ZRA registered: ${j?.itemcd || ''}`)
    } catch (e) {
      window.alert(`ZRA: ${e instanceof Error ? e.message : 'failed'}`)
    }
  }

  function featureRow(f: HotelFeatureRow) {
    const amt = f.src === 'prod' && f.amount_ttc != null ? f.amount_ttc : f.amount
    const ok = f.zracode === '000'
    const zraLabel = ok ? 'ZRA ✓' : /queued/i.test(f.zrastatus || '') ? 'ZRA queued' : f.zraid ? 'ZRA failed' : 'ZRA pending'
    return (
      <div key={f.id} className="flex items-center gap-2 py-2 text-sm">
        <span className="flex-1 min-w-0 text-text! break-words">
          {f.name}
          {f.ref && <span className="ml-1.5 text-[10px] text-text-faint">{f.ref}</span>}
        </span>
        <span className="min-w-[74px] text-right tabular-nums text-text-muted">{Number(amt) > 0 ? `K${Number(amt).toLocaleString()}` : 'Free'}</span>
        {f.src === 'prod' && (
          <span title={f.zrastatus || ''} className={`text-xs whitespace-nowrap ${ok ? 'text-success-fg' : f.zraid ? 'text-danger' : 'text-text-faint'}`}>{zraLabel}</span>
        )}
        {f.src === 'prod' && !ok && (
          <button type="button" title="Send to ZRA now" disabled={!token || zra.isPending} onClick={() => syncZra(f.id)} className="p-1.5 rounded-md text-text-faint hover:bg-surface-hover disabled:opacity-40">
            <RotateCw size={13} />
          </button>
        )}
        <span className={`text-xs px-2 py-0.5 rounded-full ${isOn(f.status) ? 'bg-success-bg text-success-fg' : 'bg-neutral-bg text-neutral-fg'}`}>{isOn(f.status) ? 'Active' : 'Off'}</span>
        {f.src === 'prod' && ok ? (
          <span title={`Registered with ZRA (${f.zrastatus || ''}) - cannot be deleted`} className="inline-flex p-1.5 text-text-faint opacity-40 cursor-not-allowed"><Lock size={13} /></span>
        ) : (
          <button
            type="button"
            disabled={!token}
            title="Delete"
            onClick={async () => token && (await confirm(`Delete "${f.name}"?`)) && del.mutate({ id: f.id, token })}
            className="p-1.5 rounded-md text-danger hover:bg-surface-hover"
          >
            <Trash2 size={13} />
          </button>
        )}
      </div>
    )
  }

  function section(key: 'comp' | 'svc', title: string, note: string, list: HotelFeatureRow[], total: number, emptyMsg: string) {
    const PAGE = 15
    const tp = Math.max(1, Math.ceil(list.length / PAGE))
    const pg = Math.min(Math.max(1, pages[key]), tp)
    const from = (pg - 1) * PAGE
    return (
      <div key={key}>
        <p className="mt-4 mb-1.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-brand">
          {title}
          <span className="normal-case tracking-normal font-normal text-text-faint">{filtering && list.length !== total ? `${list.length} of ${total}` : total}</span>
          {note && <span className="normal-case tracking-normal font-normal text-text-faint">{note}</span>}
        </p>
        {list.length === 0 ? (
          filtering ? (
            <p className="text-sm text-text-faint py-2.5">
              No {title.toLowerCase()} match{q.trim() ? ` “${q.trim()}”` : ' this filter'}.{' '}
              <button type="button" onClick={() => { setQ(''); setStat('all'); resetPages() }} className="text-brand underline">Clear filters</button>
            </p>
          ) : (
            <p className="text-sm text-text-faint py-1.5">{emptyMsg}</p>
          )
        ) : (
          <>
            <div className="divide-y divide-border">{list.slice(from, from + PAGE).map(featureRow)}</div>
            {list.length > PAGE && (
              <div className="flex items-center justify-between gap-2.5 pt-2.5 text-xs text-text-faint">
                <button type="button" disabled={pg <= 1} onClick={() => setPages({ ...pages, [key]: pg - 1 })} className="rounded-md border border-border px-2 py-1 disabled:opacity-40">← Prev</button>
                <span>Page {pg} of {tp} · {from + 1}–{Math.min(from + PAGE, list.length)} of {list.length}</span>
                <button type="button" disabled={pg >= tp} onClick={() => setPages({ ...pages, [key]: pg + 1 })} className="rounded-md border border-border px-2 py-1 disabled:opacity-40">Next →</button>
              </div>
            )}
          </>
        )}
      </div>
    )
  }

  function handleSave() {
    if (!name.trim()) return setFormError('Name is required.')
    setFormError('')
    save.mutate(
      { featureType, name: name.trim(), amount: Number(amount) || 0, status },
      {
        onSuccess: () => {
          setShowForm(false)
          setName('')
          setAmount('0')
        },
        onError: (e) => setFormError(e instanceof Error ? e.message : 'Failed to save.'),
      },
    )
  }

  return (
    <Card className="!h-auto">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold text-text!">Room Features / Amenities</h3>
        <button type="button" onClick={() => setShowForm((v) => !v)} className="rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-hover">
          + Add
        </button>
      </div>

      {showForm && (
        <div className="mb-3 p-3 rounded-lg border border-border">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <select value={featureType} onChange={(e) => setFeatureType(e.target.value as typeof featureType)} className={fieldCls}>
              <option value="complementary">Complementary</option>
              <option value="facility">Facility</option>
              <option value="amenities">Amenities</option>
            </select>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" className={fieldCls} />
            <input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount" className={fieldCls} />
            <select value={status} onChange={(e) => setStatus(Number(e.target.value) as 1 | 2)} className={fieldCls}>
              <option value={1}>Active</option>
              <option value={2}>Inactive</option>
            </select>
          </div>
          {formError && <p className="text-xs text-danger mt-2">{formError}</p>}
          <div className="flex gap-2 mt-2">
            <button
              type="button"
              disabled={save.isPending}
              onClick={handleSave}
              className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-hover disabled:opacity-50"
            >
              {save.isPending && <LoaderCircle size={12} className="animate-spin" />} Save
            </button>
            <button type="button" onClick={() => setShowForm(false)} className="rounded-md border border-border px-3 py-1.5 text-xs font-medium text-text hover:bg-surface-hover">
              Cancel
            </button>
          </div>
        </div>
      )}

      {isLoading ? (
        <p className="text-sm text-text-faint py-2">Loading…</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 border-b border-border pb-2.5">
            <input
              type="search"
              value={q}
              onChange={(e) => { setQ(e.target.value); resetPages() }}
              onKeyDown={(e) => { if (e.key === 'Escape') { setQ(''); resetPages() } }}
              placeholder="Search amenities and services…"
              aria-label="Search amenities and services"
              className={`flex-1 min-w-[180px] ${fieldCls}`}
            />
            <select value={stat} onChange={(e) => { setStat(e.target.value as typeof stat); resetPages() }} aria-label="Filter by status" className={fieldCls}>
              <option value="all">All</option>
              <option value="active">Active only</option>
              <option value="off">Inactive only</option>
            </select>
            <span className="text-xs text-text-faint">
              {lists.comp.length + lists.svc.length}{filtering ? ` of ${lists.allComp.length + lists.allSvc.length}` : ''} shown
            </span>
          </div>
          {section('comp', 'Complimentary amenities', '', lists.comp, lists.allComp.length, 'No complimentary amenities yet.')}
          {section('svc', 'Chargeable services', '(saved as products · ZRA-synced)', lists.svc, lists.allSvc.length, 'No chargeable services yet.')}
        </>
      )}
    </Card>
  )
}

function IntegrationsCard() {
  const rows = [
    { icon: Receipt, name: 'ZRA Smart Invoice', meta: 'VSDC · online', tag: 'Connected' },
    { icon: Smartphone, name: 'Airtel Money · MTN MoMo', meta: 'Mobile money collections', tag: 'Connected' },
    { icon: CoinsIcon, name: 'Twin currency · 3-tier tax', meta: 'ZMW/USD · VAT + Tourism + Service', tag: 'Active' },
  ]
  return (
    <Card className="!h-auto">
      <h3 className="font-semibold text-text! mb-3">Integrations</h3>
      <div className="divide-y divide-border">
        {rows.map((r) => (
          <div key={r.name} className="flex items-center gap-3 py-2.5">
            <span className="shrink-0 w-9 h-9 rounded-xl grid place-items-center bg-brand/10 text-brand">
              <r.icon size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-text!">{r.name}</p>
              <p className="text-xs text-text-faint">{r.meta}</p>
            </div>
            <span className="text-xs px-2 py-0.5 rounded-full bg-success-bg text-success-fg">{r.tag}</span>
          </div>
        ))}
      </div>
    </Card>
  )
}

// Live loadFxAdmin() (r=fxadmin). Shown read-only here: live's Save rate / edit / delete controls change the money
// rates used across the hotel on the production server and are not wired in this app yet.
function ExchangeRatesCard() {
  const { data: d, isLoading, isError, error } = useHotelFxAdmin()
  const fmt = (v: unknown) => Number(v).toLocaleString(undefined, { minimumFractionDigits: 4, maximumFractionDigits: 6 })
  const age = (h: number | null | undefined) => (h == null ? '—' : h <= 0 ? 'just now' : h < 48 ? `${h} h` : `${Math.round(h / 24)} days`)
  const badge = (s: string) => {
    const m: Record<string, [string, string]> = { ACTIVE: ['bg-success-bg text-success-fg', 'Active'], STALE: ['bg-warning-bg text-warning-fg', 'Stale'], MISSING: ['bg-neutral-bg text-neutral-fg', 'Missing'] }
    const [cls, label] = m[s] ?? ['bg-neutral-bg text-neutral-fg', s]
    return <span className={`text-xs px-2 py-0.5 rounded-full ${cls}`}>{label}</span>
  }
  const bad = (d?.currencies ?? []).filter((c) => c.status_label !== 'ACTIVE')
  const many = bad.length > 1
  const TH = 'font-medium px-2 py-2'
  const TD = 'px-2 py-2 text-text-muted'
  return (
    <Card className="!h-auto">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold text-text!">Exchange Rates</h3>
        <span className="text-xs uppercase tracking-wide text-text-faint">Hotel/Front Desk foreign-currency rates · admin only</span>
      </div>
      {isLoading && <p className="text-sm text-text-faint py-2">Loading…</p>}
      {(isError || (d && d.error)) && <p className="text-sm text-text-faint py-2">{d?.error || (error instanceof Error ? error.message : 'Admin only.')}</p>}
      {d && !d.error && (
        <>
          {bad.length > 0 && (
            <div className="mb-3 flex gap-2 rounded-lg border border-warning-fg/30 bg-warning-bg px-3 py-2.5 text-sm text-warning-fg">
              <AlertTriangle size={15} className="mt-0.5 shrink-0" />
              <div>
                <b>{bad.map((c) => c.code).join(' and ')} {many ? 'rates are' : 'rate is'} out of date.</b> No new booking, room charge or payment can be taken in{' '}
                {many ? 'these currencies' : 'this currency'} until {many ? 'their rates are' : 'the rate is'} refreshed below.
              </div>
            </div>
          )}
          <p className="text-xs uppercase tracking-wide text-text-faint mb-1.5">Current status · freshness threshold {d.max_age_hours}h</p>
          <div className="overflow-auto mb-4">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border">
                <th className={TH}>Currency</th><th className={`${TH} text-right`}>Rate · {d.base} per 1 unit</th><th className={TH}>Effective</th><th className={`${TH} text-right`}>Age</th><th className={TH}>Freshness</th>
              </tr></thead>
              <tbody>
                {(d.currencies ?? []).length === 0 ? (
                  <tr><td colSpan={5} className="px-2 py-3 text-center text-xs text-text-faint">No foreign currencies configured.</td></tr>
                ) : (
                  (d.currencies ?? []).map((c) => (
                    <tr key={c.code} className="border-b border-border last:border-0">
                      <td className="px-2 py-2 font-semibold text-text!">{c.code}</td>
                      <td className={`${TD} text-right tabular-nums`}>{c.rate != null ? fmt(c.rate) : '—'}</td>
                      <td className={TD}>{c.date_sync || '—'}</td>
                      <td className={`${TD} text-right tabular-nums ${c.status_label !== 'ACTIVE' ? 'text-warning-fg' : ''}`}>{age(c.age_hours)}</td>
                      <td className={TD}>{badge(c.status_label)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <p className="text-xs uppercase tracking-wide text-text-faint mb-1.5">Configured currencies · same records as Administration → Setup → Multicurrency</p>
          <div className="overflow-auto mb-4">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border">
                <th className={TH}>Code</th><th className={TH}>Name</th><th className={`${TH} text-right`}>Rate · {d.base} per 1 unit</th>
              </tr></thead>
              <tbody>
                {(d.configured ?? []).map((c) => (
                  <tr key={c.id} className="border-b border-border last:border-0">
                    <td className="px-2 py-2 font-semibold text-text!">{c.code}</td>
                    <td className={TD}>{c.name || ''}</td>
                    <td className={`${TD} text-right tabular-nums`}>{c.is_base ? 'Base currency' : c.rate != null && Number(c.rate) > 0 ? Number((1 / Number(c.rate)).toFixed(6)) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs uppercase tracking-wide text-text-faint mb-1.5">Rate history</p>
          <div className="overflow-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border">
                <th className={TH}>Currency</th><th className={TH}>Rate</th><th className={TH}>Effective</th><th className={TH}>Source</th><th className={TH}>Entered by</th><th className={TH}>Recorded</th>
              </tr></thead>
              <tbody>
                {(d.history ?? []).length === 0 ? (
                  <tr><td colSpan={6} className="px-2 py-3 text-center text-xs text-text-faint">No rate history yet.</td></tr>
                ) : (
                  (d.history ?? []).map((h) => (
                    <tr key={h.id} className="border-b border-border last:border-0">
                      <td className={TD}>{h.currency_code}</td><td className={`${TD} tabular-nums`}>{fmt(h.rate)}</td><td className={TD}>{h.effective_at || ''}</td>
                      <td className={TD}>{h.source || ''}</td><td className={TD}>{h.entered_by_name || 'System'}</td><td className={TD}>{h.created_at || ''}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Card>
  )
}

// Live loadQuoteCfg() / saveQuoteCfg(): r=quotecfg + a=savequotecfg.
function QuotationsCard() {
  const { data: token } = useHotelToken()
  const { data: cfg } = useHotelQuoteCfg()
  const save = useHotelSaveQuoteCfg()
  const [days, setDays] = useState<string | null>(null)
  const [terms, setTerms] = useState<string | null>(null)
  const [msg, setMsg] = useState('')
  const dayValue = days ?? String(cfg?.validity_days || 2)
  const termsValue = terms ?? (cfg?.terms || '')
  return (
    <Card className="!h-auto">
      <h3 className="font-semibold text-text! mb-3">Quotations</h3>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1 text-xs text-text-faint">
          Default validity (days)
          <input type="number" min={1} max={365} value={dayValue} onChange={(e) => setDays(e.target.value)} className={`w-[120px] ${fieldCls}`} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-text-faint flex-1 min-w-[240px]">
          Default terms / notes (on quote PDF)
          <input value={termsValue} onChange={(e) => setTerms(e.target.value)} placeholder="e.g. Rates valid for stated dates; subject to availability." className={fieldCls} />
        </label>
        <button
          type="button"
          disabled={!token || save.isPending}
          onClick={() =>
            token &&
            save.mutate(
              { validityDays: Number(dayValue) || 2, terms: termsValue, token },
              { onSuccess: () => setMsg('✓ Quotation settings saved'), onError: (e) => setMsg(e instanceof Error ? e.message : 'Failed') },
            )
          }
          className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-2 text-xs font-medium text-white disabled:opacity-50"
        >
          {save.isPending && <LoaderCircle size={12} className="animate-spin" />} Save
        </button>
      </div>
      <p className="text-xs text-text-faint mt-2">Quote numbers use the format QUO-YYMMDDHHMMSS. New quotes default to expire after this many days.</p>
      {msg && <p className="text-xs text-text-muted mt-1">{msg}</p>}
    </Card>
  )
}

export function HotelSettings() {
  return (
    <div className="space-y-4">

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <TypeSection kind="floor" label="Floors" />
        <TypeSection kind="roomtype" label="Room Types" />
        <TypeSection kind="bed" label="Bed Types" />
        <TypeSection kind="booking" label="Booking Types" />
      </div>

      <RoomsSection />
      <FeaturesSection />
      <ExchangeRatesCard />
      <IntegrationsCard />
      <QuotationsCard />
    </div>
  )
}
