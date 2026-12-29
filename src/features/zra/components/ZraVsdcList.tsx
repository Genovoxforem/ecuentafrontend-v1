import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Box, Copy, Download, List, Loader2, RotateCw } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { StatusTabs } from '../../../shared/components/StatusTabs'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import { useCompanyCurrency } from '../../reports/turnoverReports.data'
import {
  downloadVsdc,
  EMPTY_VSDC_FILTER,
  fetchVsdcDetail,
  fetchVsdcMeta,
  useVsdcMeta,
  useVsdcRows,
  type VsdcBadge,
  type VsdcDetail,
  type VsdcFilter,
  type VsdcGateway,
  type VsdcKind,
  type VsdcLink,
  type VsdcRow,
} from '../zraVsdcList.data'

// The three ZRA (VSDC) lists as the live pages (custom/zra/selectItems.php, selectrrpItems.php, stocklist.php with custom/zra/js/zra-vsdc-list.js,
// read on newecuenta 28 Dec 2026), on custom/zra/fapi/zra_vsdc_list.php (zraVsdcList.data.ts): the one-line description, the ZRA answer banner
// ("ZRA 000 It is succeeded", when it was fetched and from which ZRA call), the count cards (In eCuenta / Not in eCuenta open their tab), the
// All / In eCuenta / Not in eCuenta tabs, the live filters, "Refresh from ZRA", CSV and PDF, 25 a page (15 / 25 / 50 / 100 / 200), sortable columns,
// a copy button for the item code and, on the stock list, "View more" with every stock record of the item. Everything here only reads ZRA.

const TEXT: Record<VsdcKind, { note: string; count: string; search: string; empty: string }> = {
  items: { note: 'Items registered with ZRA for this branch. See which ones exist as eCuenta products and open them.', count: 'ZRA items', search: 'Search item name, code, class, product…', empty: 'No items to show' },
  rrp: { note: 'Recommended retail prices published on ZRA. Products are matched by ZRA item code or manufacturer item code.', count: 'RRP items', search: 'Search item, code, manufacturer, TPIN…', empty: 'No items to show' },
  stock: { note: 'Stock records ZRA holds for this branch, grouped by item. Open "View more" for every record of an item.', count: 'Stock items', search: 'Search item name, code, class…', empty: 'No stock items to show' },
}

const LINK_TABS: Array<{ key: VsdcLink; label: string }> = [
  { key: '', label: 'All' },
  { key: 'linked', label: 'In eCuenta' },
  { key: 'unlinked', label: 'Not in eCuenta' },
]

const PER_PAGE = [15, 25, 50, 100, 200]
const CONTROL = 'rounded-md border border-input-border bg-input-bg px-3 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'
const BTN = 'flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover disabled:opacity-60'

const int = (n: number) => n.toLocaleString('en-US')
const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const joined = (...parts: string[]) => parts.filter(Boolean).join(' · ')

const TONE: Record<string, string> = {
  ok: 'bg-success-bg text-success-fg',
  info: 'bg-info-bg text-info-fg',
  warn: 'bg-warning-bg text-warning-fg',
  bad: 'bg-danger-bg text-danger-fg',
  neutral: 'bg-surface-hover text-text-muted',
}

function Badge({ b }: { b: VsdcBadge }) {
  return (
    <span title={b.title || undefined} className={`inline-block whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium ${TONE[b.tone] ?? TONE.neutral}`}>
      {b.text}
    </span>
  )
}

// live zraBanner(): the ZRA result code as a badge, its message, then "Fetched <time> · <ZRA call>" ("Saved copy from" when the 10-minute copy was used)
function ZraBanner({ z }: { z: VsdcGateway | null }) {
  if (!z) return null
  if (z.error) {
    return (
      <div role="alert" className="rounded-lg border border-danger/40 bg-danger-bg/50 px-4 py-2.5 text-sm text-danger-fg">
        {z.error}
      </div>
    )
  }
  const ok = z.code === '000'
  return (
    <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border px-4 py-2.5 text-sm ${ok ? 'border-info/30 bg-info-bg/40' : 'border-warning/40 bg-warning-bg/50'} text-text`}>
      <span className={`rounded px-2 py-0.5 text-xs font-semibold ${ok ? TONE.ok : TONE.warn}`}>ZRA {z.code || '—'}</span>
      <span>{z.msg}</span>
      <span className="ml-auto text-xs text-text-muted">
        {z.cached ? 'Saved copy from ' : 'Fetched '}
        {z.fetchedAt} · {z.endpoint}
      </span>
    </div>
  )
}

function Kpi({ label, value, note, tone, onClick }: { label: string; value: string; note: string; tone?: 'ok' | 'warn'; onClick?: () => void }) {
  const figure = tone === 'ok' ? 'text-success-fg' : tone === 'warn' ? 'text-warning-fg' : 'text-text'
  const inner = (
    <>
      <span className="block text-xs font-bold uppercase tracking-wide text-text-muted">{label}</span>
      <span className={`mt-1 block text-2xl font-bold ${figure}`}>{value}</span>
      <span className="mt-0.5 block text-xs text-text-muted">{note}</span>
    </>
  )
  const cls = 'rounded-xl border border-border bg-surface-alt px-4 py-3 text-left'
  return onClick ? (
    <button type="button" onClick={onClick} className={`${cls} hover:border-brand/50`}>
      {inner}
    </button>
  ) : (
    <div className={cls}>{inner}</div>
  )
}

// "View more" (stock): every stock record of the item, the live dialog columns
const DETAIL_COLUMNS: Array<[string, string]> = [
  ['sno', 'S No'],
  ['sar_no', 'SAR No'],
  ['occurred_date', 'Occurred'],
  ['item_seq', 'Item Sequence'],
  ['item_code', 'Item Code'],
  ['item_class_code', 'Item Classification Code'],
  ['item_name', 'Item Name'],
  ['pkg_unit_code', 'Package Unit Code'],
  ['pkg', 'Package'],
  ['qty_unit_code', 'Quantity Unit Code'],
  ['qty', 'Quantity'],
  ['price', 'Price'],
  ['supply_amount', 'Supply Amount'],
  ['total_discount_amount', 'Total Discount Amount'],
  ['taxable_amount', 'Taxable Amount'],
  ['vat_category_code', 'VAT Category Code'],
  ['vat_amount', 'VAT Amount'],
  ['total_amount', 'Total Amount'],
]

function DetailDialog({ code, detail, onClose }: { code: string; detail: VsdcDetail; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])
  const name = String(detail.item.item_name ?? '') || code
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="zvl-detail-title" className="flex max-h-[85vh] w-full max-w-6xl flex-col rounded-xl border border-border bg-surface shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h3 id="zvl-detail-title" className="border-b border-border px-5 py-3 font-semibold text-text!">
          {name} <span className="font-mono text-sm font-normal text-text-muted">{code}</span>
        </h3>
        <div className="min-h-0 flex-1 overflow-auto p-4">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-text-faint">
                {DETAIL_COLUMNS.map(([k, t]) => (
                  <th key={k} scope="col" className="whitespace-nowrap px-2 py-2 font-medium">
                    {t}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {detail.details.map((d, i) => (
                <tr key={i} className="border-t border-border">
                  {DETAIL_COLUMNS.map(([k]) => (
                    <td key={k} className="whitespace-nowrap px-2 py-2 text-text">
                      {d[k] == null ? '' : String(d[k])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex justify-end border-t border-border px-5 py-3">
          <button type="button" autoFocus onClick={onClose} className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:opacity-90">
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

// a text filter that waits 0.3 s after typing, as live
function useDebounced(value: string, ms = 300) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

export function ZraVsdcList({ kind }: { kind: VsdcKind }) {
  const text = TEXT[kind]
  const meta = useVsdcMeta(kind)
  const currency = useCompanyCurrency().data ?? ''
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: 25, q: '', sort: kind === 'stock' ? 'sno' : 'name', dir: 'asc' })
  const [f, setF] = useState<VsdcFilter>(EMPTY_VSDC_FILTER)
  const [clsText, setClsText] = useState('')
  const [manText, setManText] = useState('')
  const cls = useDebounced(clsText)
  const manufacturer = useDebounced(manText)
  const filter = useMemo<VsdcFilter>(() => ({ ...f, q: query.q, cls, manufacturer }), [f, query.q, cls, manufacturer])
  // a filter change starts again on page 1 (live: st.page = 1)
  const [seen, setSeen] = useState(filter)
  if (seen !== filter) {
    setSeen(filter)
    if (query.page !== 1) setQuery({ ...query, page: 1 })
  }
  const badRange = !!(f.from && f.to && f.from > f.to)
  const sort = useMemo(() => ({ sort: query.sort, dir: query.dir }), [query.sort, query.dir])
  const list = useVsdcRows(kind, filter, query.page, query.per, sort, meta.isSuccess && !badRange)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState<'refresh' | 'csv' | 'pdf' | null>(null)
  const [detail, setDetail] = useState<{ code: string; data: VsdcDetail } | null>(null)
  const [opening, setOpening] = useState('')
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 4000)
    return () => clearTimeout(t)
  }, [notice])

  const setLink = (link: VsdcLink) => setF((x) => ({ ...x, link }))
  const set = (k: keyof VsdcFilter) => (v: string) => setF((x) => ({ ...x, [k]: v }))
  const anyFilter = Object.entries(filter).some(([k, v]) => k !== 'q' && v !== '') || clsText !== '' || manText !== ''
  const clearAll = () => {
    setF(EMPTY_VSDC_FILTER)
    setClsText('')
    setManText('')
  }

  const copy = (code: string) => {
    void (navigator.clipboard ? navigator.clipboard.writeText(code) : Promise.reject(new Error('no clipboard'))).then(
      () => setNotice({ ok: true, text: `Copied ${code}` }),
      () => setNotice({ ok: true, text: code }),
    )
  }
  const openDetail = async (code: string) => {
    setOpening(code)
    try {
      setDetail({ code, data: await fetchVsdcDetail(code) })
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Not found' })
    } finally {
      setOpening('')
    }
  }
  // "Refresh from ZRA": asks ZRA again (format=meta&refresh=1), then reloads the page shown
  const refresh = async () => {
    setBusy('refresh')
    try {
      const m = await fetchVsdcMeta(kind, true, f.since)
      setNotice(m.zra?.error ? { ok: false, text: m.zra.error } : { ok: true, text: `ZRA list refreshed — ${int(m.count)} rows` })
      if (query.page !== 1) setQuery({ ...query, page: 1 })
      await Promise.all([meta.refetch(), list.refetch()])
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Could not refresh' })
    } finally {
      setBusy(null)
    }
  }
  const exportFile = async (format: 'csv' | 'pdf') => {
    setBusy(format)
    try {
      await downloadVsdc(kind, format, filter, sort)
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Export failed' })
    } finally {
      setBusy(null)
    }
  }

  const productCell = (r: VsdcRow) =>
    r.product ? (
      <span className="flex items-center gap-2 whitespace-nowrap">
        <Link to={ROUTES.productDetail.replace(':id', r.product.id)} className="inline-flex items-center gap-1 font-medium text-brand hover:underline">
          <Box size={13} /> {r.product.ref}
        </Link>
        {r.product.label && <span className="text-xs text-text-muted">{r.product.label}</span>}
      </span>
    ) : (
      <Badge b={{ text: r.productNote || 'Not in eCuenta', tone: 'neutral', title: '' }} />
    )
  const actionsCell = (r: VsdcRow) => (
    <span className="flex items-center justify-end gap-1.5">
      {r.canDetail && (
        <button type="button" onClick={() => void openDetail(r.code)} disabled={opening === r.code} aria-label={`View stock records of ${r.code}`} className={`${BTN} py-1 text-xs`}>
          {opening === r.code ? <Loader2 size={12} className="animate-spin" /> : <List size={12} />} View more
        </button>
      )}
      <button type="button" onClick={() => copy(r.code)} aria-label={`Copy item code ${r.code}`} title="Copy item code" className="rounded-md p-1.5 text-text-muted hover:bg-surface-hover hover:text-text">
        <Copy size={13} />
      </button>
    </span>
  )
  const actionsHeader = <span className="sr-only">Actions</span>

  const columns = useMemo<DataColumn<VsdcRow>[]>(() => {
    const name: DataColumn<VsdcRow> = { key: 'name', header: 'Item', sort: 'name', cell: (r) => <span className="font-medium">{r.name}</span> }
    const code: DataColumn<VsdcRow> = { key: 'code', header: 'Code', sort: 'code', mono: true, className: 'whitespace-nowrap' }
    const clsCol: DataColumn<VsdcRow> = { key: 'cls', header: 'Class', sort: kind === 'stock' ? undefined : 'cls', mono: true }
    const prod: DataColumn<VsdcRow> = { key: 'product', header: 'eCuenta product', value: (r) => r.product?.ref ?? r.productNote, cell: productCell }
    const act: DataColumn<VsdcRow> = { key: 'actions', header: actionsHeader, fit: true, cell: actionsCell }
    if (kind === 'items') {
      return [
        name,
        code,
        clsCol,
        { key: 'kind', header: 'Type / origin', value: (r) => joined(r.kind, r.kindSub), className: 'whitespace-nowrap' },
        { key: 'units', header: 'Units', value: (r) => joined(r.units, r.unitsSub), className: 'whitespace-nowrap' },
        { key: 'price', header: 'Price', sort: 'price', num: true },
        { key: 'tax', header: 'Tax categories', value: (r) => r.tax.map((b) => b.text).join(' '), cell: (r) => <span className="flex flex-wrap gap-1">{r.tax.map((b, i) => <Badge key={i} b={b} />)}</span> },
        prod,
        act,
      ]
    }
    if (kind === 'rrp') {
      return [
        name,
        code,
        clsCol,
        { key: 'manufacturer', header: 'Manufacturer', sort: 'manufacturer', value: (r) => joined(r.manufacturer, r.manufacturerSub) },
        { key: 'kind', header: 'Origin / units', value: (r) => joined(r.kind, r.kindSub), className: 'whitespace-nowrap' },
        { key: 'rrp', header: 'RRP', sort: 'rrp', num: true, cell: (r) => <b>{r.rrp}</b> },
        prod,
        act,
      ]
    }
    return [
      { key: 'sno', header: 'S No', sort: 'sno', fit: true },
      name,
      code,
      clsCol,
      { key: 'qty', header: 'Quantity', sort: 'qty', num: true },
      { key: 'supply', header: 'Supply amount', sort: 'supply', num: true },
      { key: 'vat', header: 'VAT', value: (r) => r.vat.map((b) => b.text).join(' '), cell: (r) => <span className="flex gap-1">{r.vat.map((b, i) => <Badge key={i} b={b} />)}</span> },
      { key: 'records', header: 'Records', sort: 'last', value: (r) => joined(r.records, r.recordsSub), className: 'whitespace-nowrap' },
      prod,
      act,
    ]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, opening])

  if (meta.isLoading) return <p className="rounded-xl border border-border bg-surface-alt px-5 py-6 text-sm text-text-muted">Asking ZRA…</p>
  if (meta.error) {
    return (
      <div className="rounded-xl border border-border bg-surface-alt px-5 py-6 text-center">
        <h3 className="font-semibold text-text!">Could not load the ZRA list</h3>
        <p className="mt-1 text-sm text-text-muted">{meta.error instanceof Error ? meta.error.message : ''}</p>
        <button type="button" onClick={() => void meta.refetch()} className={`${BTN} mx-auto mt-3`}>
          Try again
        </button>
      </div>
    )
  }
  const facets = meta.data?.facets ?? { vat: [], type: [], origin: [] }
  const t = list.data?.totals
  const z = list.data?.zra ?? meta.data?.zra ?? null

  const select = (k: 'vat' | 'type' | 'origin', label: string, blank: string, opts: string[]) => (
    <select aria-label={label} value={f[k]} onChange={(e) => set(k)(e.target.value)} className={CONTROL}>
      <option value="">{blank}</option>
      {opts.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  )
  const date = (k: 'since' | 'from' | 'to', label: string) => (
    <label className="flex flex-col gap-0.5 text-xs text-text-muted">
      <span>{label}</span>
      <input type="date" aria-label={label} value={f[k]} onChange={(e) => set(k)(e.target.value)} className={CONTROL} />
    </label>
  )

  return (
    <div data-no-stat-shrink className="flex min-h-0 flex-1 flex-col gap-4">
      <BannerNote>{text.note}</BannerNote>
      <ZraBanner z={z} />
      {/* plain wrapper: a coloured first block would be merged into the page banner */}
      <div>
        <div className={`grid grid-cols-1 gap-3 ${kind === 'stock' ? 'sm:grid-cols-3 lg:grid-cols-5' : 'sm:grid-cols-3'}`}>
          <Kpi label={text.count} value={t ? int(t.all) : '–'} note="returned by ZRA" />
          <Kpi label="In eCuenta" value={t ? int(t.linked) : '–'} note="linked by item code" tone="ok" onClick={() => setLink('linked')} />
          <Kpi label="Not in eCuenta" value={t ? int(t.unlinked) : '–'} note="no product with this code" tone="warn" onClick={() => setLink('unlinked')} />
          {kind === 'stock' && (
            <>
              <Kpi label="Quantity" value={t ? money(t.qty) : '–'} note={`${t ? int(t.records) : '–'} stock records`} />
              <Kpi label="Supply amount" value={t ? money(t.supply) : '–'} note={currency} />
            </>
          )}
        </div>
      </div>
      {notice && (
        <p role="status" className={`text-sm ${notice.ok ? 'text-success-fg' : 'text-danger'}`}>
          {notice.text}
        </p>
      )}
      {badRange && <p className="rounded-lg border border-warning/40 bg-warning-bg/50 px-4 py-2.5 text-sm text-text">Date from cannot be later than date to.</p>}

      <DataTable
        mode="server"
        columns={columns}
        rows={badRange ? [] : list.data?.rows}
        query={query}
        onQueryChange={setQuery}
        pageInfo={list.data ? { page: list.data.page, pages: list.data.pages, filtered: list.data.filtered } : undefined}
        loading={list.isLoading}
        fetching={list.isFetching && !list.isLoading}
        error={list.error}
        onRetry={() => void list.refetch()}
        searchPlaceholder={text.search}
        perPageOptions={PER_PAGE}
        canClear={anyFilter}
        onClear={clearAll}
        loadingText="Asking ZRA…"
        emptyTitle={text.empty}
        emptyText="ZRA returned nothing for this request, or the filters hide every row. Refresh from ZRA or clear the filters."
        getRowId={(r, i) => `${r.code}-${i}`}
        leading={<StatusTabs label="Link" tabs={LINK_TABS} value={f.link} onChange={(k) => setLink(k as VsdcLink)} />}
        filters={
          <div className="flex flex-wrap items-end gap-2">
            {kind === 'items' && (
              <>
                {select('vat', 'VAT category', 'All VAT categories', facets.vat)}
                {select('type', 'Item type', 'All item types', facets.type)}
                {select('origin', 'Origin', 'All origins', facets.origin)}
                <input aria-label="Class code starts with" placeholder="Class code starts with" value={clsText} onChange={(e) => setClsText(e.target.value)} className={`${CONTROL} w-48`} />
                {date('since', 'Changed since (asks ZRA)')}
              </>
            )}
            {kind === 'rrp' && (
              <>
                <input aria-label="Manufacturer or TPIN" placeholder="Manufacturer or TPIN" value={manText} onChange={(e) => setManText(e.target.value)} className={`${CONTROL} w-48`} />
                {select('origin', 'Origin', 'All origins', facets.origin)}
                {date('since', 'Changed since (asks ZRA)')}
              </>
            )}
            {kind === 'stock' && (
              <>
                {select('vat', 'VAT category', 'All VAT categories', facets.vat)}
                {date('from', 'Occurred from')}
                {date('to', 'Occurred to')}
              </>
            )}
          </div>
        }
        actions={
          <>
            <button type="button" onClick={() => void refresh()} disabled={busy !== null} className={BTN}>
              {busy === 'refresh' ? <Loader2 size={13} className="animate-spin" /> : <RotateCw size={13} />} Refresh from ZRA
            </button>
            {(['csv', 'pdf'] as const).map((fmt) => (
              <button key={fmt} type="button" onClick={() => void exportFile(fmt)} disabled={busy !== null} className={BTN}>
                {busy === fmt ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />} {fmt.toUpperCase()}
              </button>
            ))}
          </>
        }
      />
      {detail && <DetailDialog code={detail.code} detail={detail.data} onClose={() => setDetail(null)} />}
    </div>
  )
}
