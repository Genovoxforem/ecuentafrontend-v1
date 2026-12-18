import { useEffect, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Download, Loader2, RotateCw } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { formatMoney } from '../../../utils/format'
import {
  exportJobCsv,
  loadMatchingIds,
  NO_FILTERS,
  useEntityOptions,
  useEntityOverview,
  useImportHistory,
  useImportJob,
  useMultiEntityMeta,
  useSourceProducts,
  type ImportJob,
  type MultiEntityMeta,
  type ProductFilters,
} from '../importToEntity.data'

// Products > Settings > Import To Entity, drawn as the live page (product/multientity_clone.php + product/js/multientity-v4.js, 18 Dec 2026):
// the three tabs (#import, #history, #overview), the four-step wizard header, step 1 (source / destination entities, filters, selection, the
// product list) and the two read tabs. Steps 2-4 (Review & edit, Confirm, Results) run the POST calls preview / execute of
// product/api/multientity.php, which create products in another entity; they have not been run against the live server, so they are not built.

const input = 'h-9 rounded-md border border-input-border bg-input-bg px-3 text-sm text-text outline-none focus:ring-2 focus:ring-brand/30'
const btn = 'inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 text-sm font-medium text-text hover:bg-surface-hover disabled:opacity-50'
const th = 'px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-text-faint whitespace-nowrap'
const td = 'px-3 py-2'

type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'muted'
const TONE: Record<Tone, string> = {
  ok: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  warn: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  bad: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
  info: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
  muted: 'bg-slate-500/10 text-slate-500 dark:text-slate-400',
}
const Badge = ({ text, tone = 'muted' }: { text: string; tone?: Tone }) => <span className={`rounded px-1.5 py-0.5 text-[11.5px] font-medium ${TONE[tone]}`}>{text}</span>
const jobTone = (s: string): Tone => (s === 'done' ? 'ok' : s === 'running' ? 'info' : 'warn')
const STATUS: Record<string, [string, Tone]> = { created: ['created', 'ok'], skipped: ['skipped', 'warn'], blocked: ['blocked', 'bad'], failed: ['failed', 'bad'], pending: ['pending', 'info'] }

function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="px-4 py-10 text-center">
      <p className="font-semibold text-text!">{title}</p>
      {children && <p className="mt-1 text-sm text-text-muted">{children}</p>}
    </div>
  )
}

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

const STEPS = ['Select products', 'Review & edit', 'Confirm', 'Results']
function Stepper({ step }: { step: number }) {
  return (
    <Card className="!h-auto !flex-row flex-wrap items-center gap-y-2 !px-4 !py-3">
      {STEPS.map((s, i) => {
        const n = i + 1
        const st = n < step ? 'done' : n === step ? 'now' : 'next'
        return (
          <div key={s} className={`flex items-center gap-2 ${i < 3 ? 'flex-[1_1_140px]' : ''}`}>
            <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-white ${st === 'done' ? 'bg-emerald-600' : st === 'now' ? 'bg-brand' : 'bg-slate-400/60'}`}>{st === 'done' ? '✓' : n}</span>
            <span className={`text-[13px] text-text! ${st === 'now' ? 'font-bold' : 'font-medium'}`}>{s}</span>
            {i < 3 && <span className={`mx-2.5 h-0.5 flex-1 ${n < step ? 'bg-emerald-600' : 'bg-border'}`} />}
          </div>
        )
      })}
    </Card>
  )
}

// ---- step 1: select ---------------------------------------------------------------------------------------------------------------
function SelectStep({ meta }: { meta: MultiEntityMeta }) {
  const sources = meta.entities.filter((e) => e.can_read)
  const [source, setSource] = useState<number | null>(() => (sources.find((e) => e.id === meta.current_entity) ?? sources[0])?.id ?? null)
  const [dests, setDests] = useState<Record<number, boolean>>({})
  const [fs, setF] = useState<ProductFilters>(NO_FILTERS)
  const [qText, setQText] = useState('')
  const [page, setPage] = useState(1)
  const [sel, setSel] = useState<Record<number, true>>({})
  const [selOnly, setSelOnly] = useState(false)
  const [toast, setToast] = useState<{ text: string; bad: boolean } | null>(null)
  const q = useDebounced(qText.trim(), 300)
  const f: ProductFilters = { ...fs, q }

  const selIds = Object.keys(sel).map(Number)
  const destIds = Object.keys(dests).filter((k) => dests[Number(k)]).map(Number)
  const destinations = meta.entities.filter((e) => e.can_create && e.id !== source)
  const options = useEntityOptions(source)
  const list = useSourceProducts(source, page, f, selOnly ? selIds : null)
  const L = list.data

  const requirement = !source
    ? 'Choose a source entity.'
    : !destIds.length
      ? 'Choose at least one destination entity.'
      : !selIds.length
        ? 'Select at least one product.'
        : selIds.length > meta.limits.max_products
          ? `One import takes at most ${meta.limits.max_products} products.`
          : ''
  const ready = `Ready: ${selIds.length} product(s) → ${destIds.length} entit${destIds.length === 1 ? 'y' : 'ies'}.`

  const setFilter = (k: keyof ProductFilters, v: string) => {
    setF((c) => ({ ...c, [k]: v }))
    setPage(1)
  }
  const toggle = (id: number, on?: boolean) =>
    setSel((c) => {
      const n = { ...c }
      if (on ?? !n[id]) n[id] = true
      else delete n[id]
      return n
    })
  const changeSource = (v: number) => {
    if (selIds.length && !window.confirm(`Change the source entity?\n\nChanging the source clears the ${selIds.length} selected product(s) and every edit you made.`)) return
    setSource(v)
    setSel({})
    setDests((c) => ({ ...c, [v]: false }))
    setF((c) => ({ ...c, category: '', zra: '' }))
    setPage(1)
  }
  const sortBy = (k: ProductFilters['sort']) => setF((c) => ({ ...c, sort: k, dir: c.sort === k && c.dir === 'asc' ? 'desc' : 'asc' }))
  const sortHead = (k: ProductFilters['sort'], label: string, right = false) => (
    <th className={`${th} cursor-pointer ${right ? 'text-right' : ''}`} onClick={() => sortBy(k)}>
      {label}
      {f.sort === k ? (f.dir === 'asc' ? ' ▲' : ' ▼') : ''}
    </th>
  )
  const allOn = !!L?.items.length && L.items.every((p) => sel[p.id])

  return (
    <div className="space-y-3">
      <Card className="!h-auto">
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
          <label className="block">
            <span className="text-[13px] font-semibold text-text!">Source entity</span>
            <select value={source ?? ''} onChange={(e) => changeSource(Number(e.target.value))} className={`${input} mt-1 w-full`}>
              {sources.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.label} ({e.product_count} products)
                </option>
              ))}
            </select>
          </label>
          <div>
            <span className="text-[13px] font-semibold text-text!">Destination entities</span>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {destinations.length === 0 && <span className="text-sm text-text-muted">There is no other entity you may create products in.</span>}
              {destinations.map((e) => (
                <label key={e.id} className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-semibold text-text! ${dests[e.id] ? 'bg-brand/15' : 'bg-surface-hover'}`}>
                  <input type="checkbox" checked={!!dests[e.id]} onChange={(ev) => setDests((c) => ({ ...c, [e.id]: ev.target.checked }))} /> {e.label}
                  <span className="font-normal text-text-muted">
                    {e.currency}
                    {e.country ? ` · ${e.country}` : ''}
                  </span>
                </label>
              ))}
            </div>
          </div>
        </div>
      </Card>

      <Card className="!h-auto">
        <div className="flex flex-wrap items-center gap-2">
          <input value={qText} onChange={(e) => (setQText(e.target.value), setPage(1))} placeholder="Search reference / SKU, name or barcode" autoComplete="off" className={`${input} w-full max-w-[280px]`} />
          <select value={f.category} onChange={(e) => setFilter('category', e.target.value)} className={`${input} max-w-[220px]`} aria-label="Category">
            <option value="">All categories</option>
            <option value="none">Without category</option>
            {(options.data?.categories ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.path}
              </option>
            ))}
          </select>
          <select value={f.zra} onChange={(e) => setFilter('zra', e.target.value)} className={`${input} max-w-[190px]`} aria-label="ZRA status">
            <option value="">Any ZRA status</option>
            <option value="success">ZRA succeeded</option>
            <option value="notsuccess">ZRA not succeeded</option>
          </select>
          <select value={f.status} onChange={(e) => setFilter('status', e.target.value)} className={`${input} max-w-[160px]`} aria-label="Status">
            <option value="">Any status</option>
            <option value="onsale">On sale</option>
            <option value="notonsale">Not on sale</option>
            <option value="onbuy">On purchase</option>
            <option value="notonbuy">Not on purchase</option>
          </select>
          <select value={f.type} onChange={(e) => setFilter('type', e.target.value)} className={`${input} max-w-[170px]`} aria-label="Type">
            <option value="">Products &amp; services</option>
            <option value="0">Products</option>
            <option value="1">Services</option>
          </select>
          <input type="number" step="any" placeholder="Price from" defaultValue={f.price_min} key={`min${f.price_min === '' ? 'x' : ''}`} onBlur={(e) => setFilter('price_min', e.target.value)} className={`${input} w-[110px]`} />
          <input type="number" step="any" placeholder="Price to" defaultValue={f.price_max} key={`max${f.price_max === '' ? 'x' : ''}`} onBlur={(e) => setFilter('price_max', e.target.value)} className={`${input} w-[110px]`} />
          <button
            type="button"
            className={btn}
            onClick={() => {
              setF(NO_FILTERS)
              setQText('')
              setPage(1)
            }}
          >
            Reset filters
          </button>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-lg bg-surface-hover px-2.5 py-2">
          <b className="text-sm text-text!">{selIds.length} selected</b>
          <button type="button" className={btn} onClick={() => L && setSel((c) => ({ ...c, ...Object.fromEntries(L.items.map((p) => [p.id, true as const])) }))}>
            Select this page
          </button>
          <button
            type="button"
            className={btn}
            onClick={() =>
              source !== null &&
              loadMatchingIds(source, f).then(
                (d) => {
                  setSel((c) => ({ ...c, ...Object.fromEntries(d.ids.map((id) => [id, true as const])) }))
                  setToast({ text: d.truncated && d.message ? d.message : `${d.ids.length} matching products selected`, bad: d.truncated })
                },
                (e: unknown) => setToast({ text: e instanceof Error ? e.message : 'Could not select the products.', bad: true }),
              )
            }
          >
            Select all {L?.pagination.total ?? 0} matching
          </button>
          <button type="button" className={btn} disabled={!selIds.length} onClick={() => (setSelOnly((v) => !v), setPage(1))}>
            {selOnly ? 'Show all products' : 'Show selected only'}
          </button>
          <button type="button" className={`${btn} text-rose-600 dark:text-rose-400`} disabled={!selIds.length} onClick={() => (setSel({}), setSelOnly(false))}>
            Clear selection
          </button>
          {toast && <span className={`text-sm ${toast.bad ? 'text-danger' : 'text-emerald-600 dark:text-emerald-400'}`}>{toast.text}</span>}
        </div>

        <div className="mt-2">
          {list.isError && <Empty title="Could not load the products">{list.error instanceof Error ? list.error.message : ''}</Empty>}
          {list.isLoading && <p className="px-4 py-4 text-sm text-text-muted">Loading products…</p>}
          {L && L.items.length === 0 && <Empty title="No products">{selOnly ? 'Nothing selected yet.' : 'No product of this entity matches the filters.'}</Empty>}
          {L && L.items.length > 0 && (
            <div className={`max-h-[520px] overflow-auto transition-opacity ${list.isFetching ? 'opacity-60' : ''}`}>
              <table data-no-sort data-no-autopage className="w-full min-w-[900px] text-sm">
                <thead className="sticky top-0 z-10 bg-surface-alt">
                  <tr className="border-b border-border">
                    <th className="w-[34px] px-3 py-2">
                      <input
                        type="checkbox"
                        title="Select this page"
                        checked={allOn}
                        onChange={(e) => {
                          const on = e.target.checked
                          setSel((c) => {
                            const n = { ...c }
                            for (const p of L.items) {
                              if (on) n[p.id] = true
                              else delete n[p.id]
                            }
                            return n
                          })
                        }}
                      />
                    </th>
                    {sortHead('ref', 'Reference')}
                    {sortHead('label', 'Name')}
                    <th className={th}>Barcode</th>
                    <th className={th}>Category</th>
                    <th className={th}>Vendors</th>
                    <th className={th}>Type</th>
                    <th className={th}>Status</th>
                    {sortHead('price', `Price (${L.currency || ''})`, true)}
                    <th className={th}>Unit</th>
                  </tr>
                </thead>
                <tbody>
                  {L.items.map((p) => (
                    <tr key={p.id} onClick={() => toggle(p.id)} className={`cursor-pointer border-b border-border ${sel[p.id] ? 'bg-brand/10' : 'hover:bg-surface-hover'}`}>
                      <td className={td}>
                        <input type="checkbox" checked={!!sel[p.id]} onClick={(e) => e.stopPropagation()} onChange={(e) => toggle(p.id, e.target.checked)} />
                      </td>
                      <td className={`${td} font-bold text-text!`}>{p.ref}</td>
                      <td className={`${td} text-text!`}>{p.label}</td>
                      <td className={td}>{p.barcode}</td>
                      <td className={`${td} text-xs`}>{p.categories || <span className="text-text-faint">—</span>}</td>
                      <td className={`${td} text-xs`}>{p.vendors || <span className="text-text-faint">—</span>}</td>
                      <td className={td}>{p.type}</td>
                      <td className={td}>{p.on_sale ? <Badge text="on sale" tone="ok" /> : <Badge text="not on sale" />}</td>
                      <td className={`${td} text-right tabular-nums`}>
                        {formatMoney(p.price_base_type === 'TTC' ? p.price_ttc : p.price)} <span className="text-[11px] text-text-muted">{p.price_base_type === 'TTC' ? 'incl.' : 'excl.'}</span>
                      </td>
                      <td className={td}>{p.unit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {L && L.items.length > 0 && (
            <div className="mt-2 flex items-center justify-end gap-1.5">
              <span className="text-[12.5px] text-text-muted">
                {L.pagination.total} product(s) · page {L.pagination.page} / {L.pagination.pages}
              </span>
              <button type="button" className={btn} disabled={L.pagination.page <= 1} onClick={() => setPage(L.pagination.page - 1)}>
                ‹ Prev
              </button>
              <button type="button" className={btn} disabled={L.pagination.page >= L.pagination.pages} onClick={() => setPage(L.pagination.page + 1)}>
                Next ›
              </button>
            </div>
          )}
        </div>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[12.5px] text-text-muted">{requirement || ready}</span>
        <div className="flex items-center gap-2">
          {!requirement && <span className="text-xs text-text-faint">Review &amp; edit, Confirm and Results are not built in the app yet: they create products in the destination entity (not tested on the live server).</span>}
          <button type="button" disabled className="h-9 rounded-md bg-brand px-4 text-sm font-medium text-white opacity-60" title={requirement || 'Not built in the app yet'}>
            Review &amp; edit →
          </button>
        </div>
      </div>
    </div>
  )
}

// ---- results of one import (history "Open") ---------------------------------------------------------------------------------------
function JobView({ id, meta }: { id: number; meta: MultiEntityMeta }) {
  const { data, isLoading, isError, error, refetch, isFetching } = useImportJob(id)
  if (isLoading) return <p className="text-sm text-text-muted">Loading…</p>
  if (isError || !data) return <Empty title="Import not found">{error instanceof Error ? error.message : ''}</Empty>
  const job: ImportJob = data.job
  const c = job.counts
  const label = (eid: number) => meta.entities.find((e) => e.id === eid)?.label ?? `#${eid}`
  return (
    <Card className="!h-auto">
      <div className="flex flex-wrap items-center gap-2.5">
        <h3 className="m-0 font-semibold text-text!">Import #{job.id}</h3>
        <Badge text={job.status} tone={jobTone(job.status)} />
        <span className="text-[12.5px] text-text-muted">
          {job.source_label} → {job.dest_entities.map(label).join(', ')} · by {job.operator} · {job.date_creation}
        </span>
      </div>
      <div className="my-2.5 flex flex-wrap gap-2">
        <Badge text={`${c.created} created`} tone="ok" />
        <Badge text={`${c.skipped} skipped`} tone="warn" />
        <Badge text={`${c.blocked} blocked`} tone={c.blocked ? 'bad' : 'muted'} />
        <Badge text={`${c.failed} failed`} tone={c.failed ? 'bad' : 'muted'} />
        <Badge text={`${c.pending} pending`} tone={c.pending ? 'info' : 'muted'} />
      </div>
      <div className="mb-2 flex flex-wrap gap-2">
        <button type="button" className={btn} onClick={() => void refetch()}>
          <RotateCw size={13} className={isFetching ? 'animate-spin' : ''} /> Refresh status
        </button>
        <button type="button" className={btn} disabled title="Retry is a POST that creates products; not built in the app yet">
          Retry failed
        </button>
        <button type="button" className={btn} onClick={() => void exportJobCsv(job.id).catch((e: unknown) => window.alert(e instanceof Error ? e.message : 'Export failed.'))}>
          <Download size={13} /> Export results (CSV)
        </button>
      </div>
      <div className="max-h-[560px] overflow-auto">
        <table data-no-sort data-no-autopage className="w-full min-w-[1000px] text-sm">
          <thead className="sticky top-0 bg-surface-alt">
            <tr className="border-b border-border">
              {['Source product', 'Destination', 'Status', 'Destination product', 'ZRA item code', 'Details', 'Attempts'].map((h) => (
                <th key={h} className={th}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(job.items ?? []).map((it, i) => {
              const st = STATUS[it.status] ?? [it.status, 'muted' as Tone]
              return (
                <tr key={i} className="border-b border-border">
                  <td className={td}>
                    <b className="text-text!">{it.source_ref}</b> <span className="text-text-muted">#{it.product_id}</span>
                  </td>
                  <td className={td}>{it.entity_label}</td>
                  <td className={td}>
                    <Badge text={st[0]} tone={st[1]} />
                  </td>
                  <td className={td}>{it.dest_id ? it.dest_ref || `#${it.dest_id}` : <span className="text-text-faint">—</span>}</td>
                  <td className={`${td} text-xs`}>
                    {it.zra?.zraid ? (
                      <>
                        <code>{it.zra.zraid}</code>
                        <div>
                          <Badge text={it.zra.registered ? 'registered' : it.zra.code ? `ZRA ${it.zra.code}` : 'pending'} tone={it.zra.registered ? 'ok' : 'warn'} />
                        </div>
                      </>
                    ) : (
                      <span className="text-text-faint">{it.zra?.status || '—'}</span>
                    )}
                  </td>
                  <td className={`${td} text-xs`}>
                    {it.message}
                    {it.action_hint && <div className="text-text-muted">{it.action_hint}</div>}
                  </td>
                  <td className={td}>{it.attempts}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function HistoryTab({ meta, onOpen }: { meta: MultiEntityMeta; onOpen: (id: number) => void }) {
  const [page, setPage] = useState(1)
  const { data, isLoading, isError, error } = useImportHistory(page, true)
  if (isLoading) return <Card className="!h-auto text-sm text-text-muted">Loading history…</Card>
  if (isError || !data) return <Empty title="History not available">{error instanceof Error ? error.message : ''}</Empty>
  if (!data.jobs.length) return <Empty title="No imports yet">Confirmed imports appear here with their results.</Empty>
  const label = (eid: number) => meta.entities.find((e) => e.id === eid)?.label ?? `#${eid}`
  return (
    <Card className="!h-auto">
      <table data-no-sort data-no-autopage className="w-full text-sm">
        <thead>
          <tr className="border-b border-border">
            {['#', 'Date (UTC)', 'Operator', 'From → to', 'Status', 'Result', ''].map((h, i) => (
              <th key={i} className={th}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.jobs.map((jb) => (
            <tr key={jb.id} className="border-b border-border">
              <td className={td}>{jb.id}</td>
              <td className={td}>{jb.date_creation}</td>
              <td className={td}>{jb.operator}</td>
              <td className={td}>
                {jb.source_label} → {jb.dest_entities.map(label).join(', ')}
              </td>
              <td className={td}>
                <Badge text={jb.status} tone={jobTone(jb.status)} />
              </td>
              <td className={`${td} text-xs`}>
                {jb.counts.created} created · {jb.counts.skipped} skipped · {jb.counts.blocked} blocked · {jb.counts.failed} failed
              </td>
              <td className={td}>
                <button type="button" className={btn} onClick={() => onOpen(jb.id)}>
                  Open
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-2 flex justify-end gap-1.5">
        <button type="button" className={btn} disabled={page <= 1} onClick={() => setPage(page - 1)}>
          ‹ Prev
        </button>
        <button type="button" className={btn} disabled={page >= data.pagination.pages} onClick={() => setPage(page + 1)}>
          Next ›
        </button>
      </div>
    </Card>
  )
}

function OverviewTab() {
  const [text, setText] = useState('')
  const q = useDebounced(text.trim(), 300)
  const [page, setPage] = useState(1)
  const { data, isLoading, isError, error, isFetching } = useEntityOverview(q, page, true)
  return (
    <Card className="!h-auto">
      <input value={text} onChange={(e) => (setText(e.target.value), setPage(1))} placeholder="Search reference, name or barcode" className={`${input} w-full max-w-[340px]`} />
      <div className="mt-2.5">
        {isLoading && <p className="text-sm text-text-muted">Loading…</p>}
        {isError && <Empty title="Not available">{error instanceof Error ? error.message : ''}</Empty>}
        {data && data.items.length === 0 && <Empty title="Nothing found" />}
        {data && data.items.length > 0 && (
          <>
            <div className={`overflow-auto transition-opacity ${isFetching ? 'opacity-60' : ''}`}>
              <table data-no-sort data-no-autopage className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className={th}>Reference</th>
                    {data.entities.map((e) => (
                      <th key={e.id} className={th}>
                        {e.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((r) => (
                    <tr key={r.ref} className="border-b border-border">
                      <td className={`${td} font-bold text-text!`}>{r.ref}</td>
                      {data.entities.map((e) => {
                        const c = r.copies.find((x) => x.entity === e.id)
                        return (
                          <td key={e.id} className={td}>
                            {c ? <span title={c.label}>✓ {formatMoney(c.price_ttc)}</span> : <span className="text-text-faint">—</span>}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-1.5">
              <span className="text-xs text-text-muted">
                {data.pagination.total} reference(s) · page {data.pagination.page} / {data.pagination.pages}
              </span>
              <span className="flex gap-1.5">
                <button type="button" className={btn} disabled={data.pagination.page <= 1} onClick={() => setPage(data.pagination.page - 1)}>
                  ‹ Prev
                </button>
                <button type="button" className={btn} disabled={data.pagination.page >= data.pagination.pages} onClick={() => setPage(data.pagination.page + 1)}>
                  Next ›
                </button>
              </span>
            </div>
          </>
        )}
      </div>
    </Card>
  )
}

const TABS = [
  ['import', 'Import products'],
  ['history', 'Import history'],
  ['overview', 'Products by entity'],
] as const

export function ImportToEntityPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const hash = location.hash.replace('#', '')
  const [route, jobId] = hash.split('/')
  const tab = route === 'history' || route === 'job' ? 'history' : route === 'overview' ? 'overview' : 'import'
  const go = (h: string) => navigate({ hash: h }, { replace: false })
  const meta = useMultiEntityMeta()
  const body = (() => {
    if (meta.isLoading) return <p className="flex items-center gap-2 text-sm text-text-muted"><Loader2 size={14} className="animate-spin" /> Loading…</p>
    if (meta.isError || !meta.data) return <Empty title="Import to entity is not available">{meta.error instanceof Error ? meta.error.message : ''}</Empty>
    if (route === 'job') return <JobView id={Number(jobId) || 0} meta={meta.data} />
    if (tab === 'history') return <HistoryTab meta={meta.data} onOpen={(id) => go(`job/${id}`)} />
    if (tab === 'overview') return <OverviewTab />
    return (
      <>
        <Stepper step={1} />
        <SelectStep meta={meta.data} />
      </>
    )
  })()

  return (
    <div className="space-y-3">
      <BannerNote>Copy products from one entity into others. Existing products are never overwritten; stock and transactions are not copied; each new product gets its own ZRA item code in its entity.</BannerNote>
      <div role="tablist" aria-label="Entity import sections" className="inline-flex gap-1 rounded-lg bg-surface-hover p-1">
        {TABS.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => go(k)} className={`rounded-md px-3 py-1.5 text-sm font-medium ${tab === k ? 'bg-surface-alt text-text! shadow-sm' : 'text-brand hover:bg-surface-alt/60'}`}>
            {label}
          </button>
        ))}
      </div>
      {body}
    </div>
  )
}
