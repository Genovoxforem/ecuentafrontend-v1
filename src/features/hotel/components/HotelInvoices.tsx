import { useState } from 'react'
import { Eye, FileDown, LoaderCircle, RotateCw } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { LegacyLoadingCard, LegacyErrorCard } from '../../products/components/LegacyReportStates'
import {
  useHotelInvoicePage,
  useHotelPosReceipts,
  useHotelInvZraSync,
  useHotelFinalizeInvoice,
  useHotelToken,
  fetchHotelInvoicePdfUrl,
  type HotelInvoiceListRow,
  type HotelPosReceiptRow,
  type HotelPagedList,
} from '../hotel.queries'

// Live app.php #invoices: three sections (Invoices & Folios / Credit Notes / POS Invoices), each with its own
// filter bar and server-side paging (r=invoices|creditnotes|posreceipts &page=&per=&q=&status=&source=|area=&from=&to=).
// Not built yet: live's Pay button (doPayment / posPayOpen payment modal with paycontext, banks and Lenco).

type Section = 'inv' | 'cn' | 'pos'
type Tone = 'ok' | 'mut' | 'warn' | 'info'
const TONE: Record<Tone, string> = {
  ok: 'bg-success-bg text-success-fg',
  mut: 'bg-neutral-bg text-neutral-fg',
  warn: 'bg-warning-bg text-warning-fg',
  info: 'bg-info-bg text-info-fg',
}
function Tag({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return <span className={`text-xs px-2 py-0.5 rounded-full whitespace-nowrap ${TONE[tone]}`}>{children}</span>
}
const n = (v: unknown) => Number(v) || 0
const F = (v: unknown) => n(v).toLocaleString() // live app.php F()

function invStatus(r: HotelInvoiceListRow) {
  if (n(r.paye) === 1) return <Tag tone="ok">Paid</Tag>
  const s = n(r.status)
  if (s === 0) return <Tag tone="mut">Draft</Tag>
  if (s === 1) return <Tag tone="warn">Unpaid</Tag>
  if (s === 3) return <Tag tone="mut">Void</Tag>
  return <Tag tone="info">—</Tag>
}
function cnStatus(r: HotelInvoiceListRow) {
  const s = n(r.status)
  if (s === 0) return <Tag tone="mut">Draft</Tag>
  if (s === 3) return <Tag tone="mut">Void</Tag>
  if (n(r.paye) === 1) return <Tag tone="ok">Refunded</Tag>
  return <Tag tone="info">Validated</Tag>
}
function posStatus(r: HotelPosReceiptRow) {
  if (r.kind === 'pos' && n(r.status) === 0) return <Tag tone="mut">Open bill</Tag>
  if (r.credit) return <Tag tone="warn">Credit sale</Tag>
  if (r.chargedroom) return <Tag tone="info">Charged to room {r.chargedroom}</Tag>
  if (n(r.paye) === 1) return <Tag tone="ok">Paid</Tag>
  if (n(r.paid) > 0) return <Tag tone="warn">Part paid</Tag>
  return <Tag tone="warn">Unpaid</Tag>
}
// live zst(): empty code = Not sent, 000 = fiscalised, anything else = Failed <code> (message on hover)
function ZraState({ code, msg }: { code?: string | null; msg?: string | null }) {
  const c = String(code ?? '').trim()
  if (!c) return <span className="text-xs text-text-faint">Not sent</span>
  if (c === '000') return <span className="text-xs font-semibold text-success-fg" title="Fiscalised by ZRA">It is succeeded</span>
  return <span className="text-xs font-semibold text-warning-fg cursor-help" title={msg || ''}>Failed {c}</span>
}
const posArea = (r: HotelPosReceiptRow) =>
  r.takeaway ? (r.area === 'bar' ? 'Bar takeaway' : 'Takeaway') : r.area === 'bar' ? 'Bar' : r.area === 'room' ? 'Room service' : 'Restaurant'

function openInvoiceCard(id: string | number) {
  window.open(ROUTES.invoiceDetail.replace(':id', String(id)), '_blank', 'noopener')
}
// The app reads the PDF through r=invoicepdf&booking=X (live's invoicepdf.php?id= is a classic page). Rows without a
// booking (POS) open the invoice page instead, which has its own PDF.
async function viewInvoicePdf(id: string | number, bnum?: string | null) {
  if (!bnum) return openInvoiceCard(id)
  try {
    const url = await fetchHotelInvoicePdfUrl(bnum)
    window.open(url, '_blank', 'noopener')
  } catch (e) {
    window.alert(e instanceof Error ? e.message : 'No invoice PDF available.')
  }
}

interface Filters { q: string; st: string; src: string; from: string; to: string }
const EMPTY: Filters = { q: '', st: '', src: '', from: '', to: '' }
interface PageState { page: number; per: number }

function queryString(k: Section, f: Filters, p: PageState) {
  const e = encodeURIComponent
  let s = `&page=${p.page}&per=${p.per}`
  if (f.q) s += `&q=${e(f.q)}`
  if (f.st) s += `&status=${e(f.st)}`
  if (f.src) s += k === 'pos' ? `&area=${e(f.src)}` : `&source=${e(f.src)}`
  if (f.from) s += `&from=${e(f.from)}`
  if (f.to) s += `&to=${e(f.to)}`
  return s
}

const INP = 'rounded-md border border-border bg-surface px-2 py-1.5 text-sm text-text!'
const MINI = 'inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs text-text-muted hover:bg-surface-hover disabled:opacity-40'

const STATUS_OPTIONS: Record<Section, [string, string][]> = {
  inv: [['', 'All statuses'], ['draft', 'Draft'], ['unpaid', 'Unpaid'], ['paid', 'Paid'], ['void', 'Void']],
  cn: [['', 'All statuses'], ['draft', 'Draft'], ['validated', 'Validated'], ['refunded', 'Refunded'], ['void', 'Void']],
  pos: [['', 'All statuses'], ['open', 'Open bills (sent, not settled)'], ['paid', 'Paid'], ['unpaid', 'Part paid / unpaid'], ['credit', 'Credit sale']],
}
const SOURCE_OPTIONS: Record<Section, [string, string][]> = {
  inv: [['', 'All'], ['booking', 'Bookings']],
  cn: [['', 'All'], ['booking', 'Bookings'], ['pos', 'Point of sale']],
  pos: [['', 'All'], ['restaurant', 'Restaurant'], ['bar', 'Bar'], ['room', 'Room service']],
}

// Live invFilterBar(): selects and dates apply at once; Search applies on Enter or Apply; Reset clears all.
function FilterBar({ k, value, onApply }: { k: Section; value: Filters; onApply: (f: Filters) => void }) {
  const [q, setQ] = useState(value.q)
  const apply = (patch: Partial<Filters>) => onApply({ ...value, q, ...patch })
  return (
    <div className="flex flex-wrap items-end gap-2 mb-3">
      <label className="flex flex-col gap-1 text-xs text-text-faint flex-1 min-w-[180px]">
        Search
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && apply({})}
          placeholder={k === 'pos' ? 'Ref, table, customer' : 'Ref, guest, booking, POS ref'}
          className={INP}
        />
      </label>
      <label className="flex flex-col gap-1 text-xs text-text-faint">
        Status
        <select value={value.st} onChange={(e) => apply({ st: e.target.value })} className={INP}>
          {STATUS_OPTIONS[k].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs text-text-faint">
        {k === 'pos' ? 'Area' : 'Source'}
        <select value={value.src} onChange={(e) => apply({ src: e.target.value })} className={INP}>
          {SOURCE_OPTIONS[k].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs text-text-faint">From<input type="date" value={value.from} onChange={(e) => apply({ from: e.target.value })} className={INP} /></label>
      <label className="flex flex-col gap-1 text-xs text-text-faint">To<input type="date" value={value.to} onChange={(e) => apply({ to: e.target.value })} className={INP} /></label>
      <button type="button" onClick={() => apply({})} className={MINI}>Apply</button>
      <button type="button" onClick={() => { setQ(''); onApply(EMPTY) }} className={MINI}>Reset</button>
    </div>
  )
}

// Live invPagerRender(): "Showing a–b of N", Per page 10/25/50/100, ‹ Prev, Page x of y, Next ›.
function Pager({ data, onPage }: { data?: HotelPagedList<unknown>; onPage: (p: PageState) => void }) {
  if (!data || data.total == null) return null
  const first = data.total ? (data.page - 1) * data.per + 1 : 0
  const last = Math.min(data.total, data.page * data.per)
  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 mt-3 text-xs text-text-faint">
      <span>Showing {first}–{last} of {data.total}</span>
      <div className="flex items-center gap-1.5">
        <span>Per page</span>
        <select value={data.per} onChange={(e) => onPage({ page: 1, per: Number(e.target.value) })} className={`${INP} !py-1 !text-xs`}>
          {[10, 25, 50, 100].map((v) => <option key={v} value={v}>{v}</option>)}
        </select>
        <button type="button" disabled={data.page <= 1} onClick={() => onPage({ page: data.page - 1, per: data.per })} className={MINI}>‹ Prev</button>
        <span>Page {data.page} of {data.pages}</span>
        <button type="button" disabled={data.page >= data.pages} onClick={() => onPage({ page: data.page + 1, per: data.per })} className={MINI}>Next ›</button>
      </div>
    </div>
  )
}

function BookingOrSource({ r }: { r: HotelInvoiceListRow }) {
  if (r.bnum) return <>{r.bnum}</>
  if (r.src === 'takepos') return <span className="text-text-faint" title="Point of sale / Android till">{r.refclient || 'POS'}</span>
  return <>—</>
}

const TH = 'font-medium px-3 py-2'
const TD = 'px-3 py-2.5 text-text-muted'

export function HotelInvoices() {
  const { data: token } = useHotelToken()
  const confirm = useConfirm()
  const [section, setSection] = useState<Section>('inv')
  const [filters, setFilters] = useState<Record<Section, Filters>>({ inv: EMPTY, cn: EMPTY, pos: EMPTY })
  const [paging, setPaging] = useState<Record<Section, PageState>>({ inv: { page: 1, per: 25 }, cn: { page: 1, per: 25 }, pos: { page: 1, per: 25 } })
  const invoices = useHotelInvoicePage('invoices', queryString('inv', filters.inv, paging.inv))
  const creditNotes = useHotelInvoicePage('creditnotes', queryString('cn', filters.cn, paging.cn))
  const pos = useHotelPosReceipts(queryString('pos', filters.pos, paging.pos))
  const zraSync = useHotelInvZraSync()
  const finalize = useHotelFinalizeInvoice()

  const active = section === 'inv' ? invoices : section === 'cn' ? creditNotes : pos
  const total = active.data?.total ?? active.data?.rows?.length ?? 0
  const count =
    section === 'inv' ? `${total} documents`
      : section === 'cn' ? `${total} credit note${total === 1 ? '' : 's'}`
        : `${total} POS invoices${pos.data?.amount != null ? ` · K${F(pos.data.amount)}` : ''}`

  const setFilter = (f: Filters) => {
    setFilters({ ...filters, [section]: f })
    setPaging({ ...paging, [section]: { ...paging[section], page: 1 } })
  }
  const setPage = (p: PageState) => setPaging({ ...paging, [section]: p })

  async function syncZra(id: string | number) {
    if (!token) return
    try {
      const res = (await zraSync.mutateAsync({ id: String(id), token })) as { msg?: string }
      window.alert(`ZRA: ${res?.msg || 'It is succeeded'}`)
    } catch (e) {
      window.alert(`ZRA: ${e instanceof Error ? e.message : 'failed'}`)
    }
  }
  async function doFinalize(bnum: string) {
    if (!token) return
    const ok = await confirm({
      title: 'Finalize invoice',
      message: `Finalize invoice for ${bnum}?\n\nThis VALIDATES and sends it to ZRA and cannot be undone.\n\nAny charge added to this stay AFTER finalising will NOT be on this invoice.`,
    })
    if (!ok) return
    try {
      const j = (await finalize.mutateAsync({ booking: bnum, token })) as { already?: boolean; zra?: string; invoice?: string; zracode?: string; zramsg?: string }
      if (j.already) window.alert('Already finalized')
      else if (j.zra === 'ok') window.alert(`Invoice ${j.invoice} finalized - ZRA accepted`)
      else if (j.zra === 'failed') window.alert(`Invoice ${j.invoice} validated but ZRA REJECTED: ${j.zracode || ''} ${j.zramsg || ''}`)
      else window.alert(`Invoice ${j.invoice} finalized - ZRA status unknown`)
    } catch (e) {
      window.alert(e instanceof Error ? e.message : 'Failed')
    }
  }

  const tabs: [Section, string][] = [['inv', 'Invoices & Folios'], ['cn', 'Credit Notes'], ['pos', 'POS Invoices']]

  return (
    <Card className="!h-auto">
      <div className="flex items-baseline justify-between gap-3 border-b border-border mb-3">
        <div className="flex gap-5">
          {tabs.map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setSection(k)}
              className={`pb-2.5 text-sm font-semibold border-b-2 -mb-px ${section === k ? 'text-text! border-brand' : 'text-text-faint border-transparent opacity-60'}`}
            >
              {label}
            </button>
          ))}
        </div>
        {active.data && <span className="text-xs uppercase tracking-wide text-text-faint">{count}</span>}
      </div>

      <FilterBar key={section} k={section} value={filters[section]} onApply={setFilter} />

      {active.isLoading && <LegacyLoadingCard label="Loading…" />}
      {active.isError && <LegacyErrorCard title="Couldn't load" message={active.error instanceof Error ? active.error.message : 'Unknown error.'} onRetry={() => active.refetch()} />}

      {section === 'inv' && invoices.data && (
        invoices.data.rows.length === 0 ? (
          <p className="text-sm text-text-faint italic py-6 text-center">No invoices yet — generate one from a guest folio in Front Desk.</p>
        ) : (
          <div className="overflow-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border">
                  <th className={TH}>Invoice</th><th className={TH}>Guest</th><th className={TH}>Booking / Source</th><th className={TH}>Date</th>
                  <th className={`${TH} text-right`}>Total</th><th className={TH}>Status</th><th className={TH}>ZRA</th><th className={TH}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {invoices.data.rows.map((r) => (
                  <tr key={r.id} className="border-b border-border last:border-0">
                    <td className="px-3 py-2.5">
                      <button type="button" onClick={() => viewInvoicePdf(r.id, r.bnum)} title="View invoice PDF" className="text-brand font-semibold hover:underline">{r.ref}</button>
                    </td>
                    <td className={TD}>{r.guest || '—'}</td>
                    <td className={TD}><BookingOrSource r={r} /></td>
                    <td className={TD}>{r.date}</td>
                    <td className={`${TD} text-right tabular-nums`}>K{F(r.total)}</td>
                    <td className={TD}>{invStatus(r)}</td>
                    <td className={TD}><ZraState code={r.zracode} msg={r.zramsg} /></td>
                    <td className="px-3 py-2.5 whitespace-nowrap space-x-1">
                      <button type="button" onClick={() => openInvoiceCard(r.id)} className={MINI}><Eye size={12} /> View</button>
                      <button type="button" onClick={() => viewInvoicePdf(r.id, r.bnum)} className={MINI}><FileDown size={12} /> PDF</button>
                      {r.zracode && r.zracode !== '000' && n(r.status) > 0 && (
                        <button type="button" disabled={!token || zraSync.isPending} onClick={() => syncZra(r.id)} className={MINI}>
                          {zraSync.isPending && <LoaderCircle size={11} className="animate-spin" />} Update to ZRA
                        </button>
                      )}
                      {r.bnum && n(r.status) === 0 && (
                        <button type="button" disabled={!token || finalize.isPending} onClick={() => doFinalize(r.bnum as string)} className={MINI}>Finalize</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {section === 'cn' && creditNotes.data && (
        creditNotes.data.rows.length === 0 ? (
          <p className="text-sm text-text-faint italic py-6 text-center">No credit notes yet — raise one from a validated invoice.</p>
        ) : (
          <div className="overflow-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border">
                  <th className={TH}>Credit note</th><th className={TH}>Guest</th><th className={TH}>Against invoice</th><th className={TH}>Booking / Source</th>
                  <th className={TH}>Date</th><th className={`${TH} text-right`}>Amount</th><th className={TH}>Status</th><th className={TH}>ZRA</th><th className={TH}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {creditNotes.data.rows.map((r) => (
                  <tr key={r.id} className="border-b border-border last:border-0">
                    <td className="px-3 py-2.5">
                      <button type="button" onClick={() => openInvoiceCard(r.id)} title="Open this credit note" className="text-brand font-semibold hover:underline">{r.ref}</button>
                    </td>
                    <td className={TD}>{r.guest || '—'}</td>
                    <td className={TD}>
                      {r.srcid ? <button type="button" onClick={() => openInvoiceCard(r.srcid as string)} title="Open the original invoice" className="hover:underline">{r.srcref || '—'}</button> : '—'}
                    </td>
                    <td className={TD}><BookingOrSource r={r} /></td>
                    <td className={TD}>{r.date || '—'}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums font-semibold text-warning-fg">-K{F(r.total)}</td>
                    <td className={TD}>{cnStatus(r)}</td>
                    <td className={TD}><ZraState code={r.zracode} msg={r.zramsg} /></td>
                    <td className="px-3 py-2.5"><button type="button" onClick={() => openInvoiceCard(r.id)} className={MINI}><Eye size={12} /> View</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {section === 'pos' && pos.data && (
        pos.data.rows.length === 0 ? (
          <p className="text-sm text-text-faint italic py-6 text-center">No POS invoices match these filters.</p>
        ) : (
          <div className="overflow-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border">
                  <th className={TH}>Invoice</th><th className={TH}>Token</th><th className={TH}>Area / Table</th><th className={TH}>Customer</th><th className={TH}>Date</th>
                  <th className={`${TH} text-right`}>Total</th><th className={`${TH} text-right`}>Paid</th><th className={TH}>Status</th><th className={TH}>ZRA</th><th className={TH} />
                </tr>
              </thead>
              <tbody>
                {pos.data.rows.map((r) => (
                  <tr key={`${r.kind}-${r.id}`} className="border-b border-border last:border-0">
                    <td className="px-3 py-2.5">
                      <button type="button" onClick={() => viewInvoicePdf(r.id, r.kind === 'booking' ? r.place : null)} title="View invoice PDF" className="text-brand font-semibold hover:underline">{r.ref}</button>
                    </td>
                    <td className={TD}>{r.token || '—'}</td>
                    <td className={TD}>{posArea(r)}{r.place ? ` · ${r.place}` : ''}</td>
                    <td className={TD}>{r.customer || '—'}</td>
                    <td className={`${TD} whitespace-nowrap`}>{r.datetime}</td>
                    <td className={`${TD} text-right tabular-nums`}>K{F(r.total)}</td>
                    <td className={`${TD} text-right tabular-nums`}>K{F(r.paid)}</td>
                    <td className={TD}>{posStatus(r)}</td>
                    <td className={TD}>{r.kind === 'pos' ? <ZraState code={r.zracode} msg={r.zramsg} /> : '—'}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap space-x-1">
                      <button type="button" onClick={() => openInvoiceCard(r.id)} className={MINI}><Eye size={12} /> View</button>
                      <button type="button" onClick={() => viewInvoicePdf(r.id, r.kind === 'booking' ? r.place : null)} className={MINI}><FileDown size={12} /> PDF</button>
                      {r.kind === 'pos' && n(r.status) > 0 && r.zracode !== '000' && (
                        <button type="button" disabled={!token || zraSync.isPending} onClick={() => syncZra(r.id)} title="Send this invoice to ZRA again" className={MINI}>
                          <RotateCw size={11} /> Update to ZRA
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      <Pager data={active.data as HotelPagedList<unknown> | undefined} onPage={setPage} />
    </Card>
  )
}
