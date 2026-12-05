import { useState } from 'react'
import { Check, Download, Search, X } from 'lucide-react'
import { useSalonQuery } from '../salon.queries'
import { Empty, Panel, SALON_BTN, SALON_INPUT, SalonPager, ScreenHead, TD, TDR, TH, THR, downloadCsv, fmtD, money, useDebounced } from './SalonUi'

// Salon & Spa > Invoices (classic #/invoices): the salon's invoices (or every customer invoice) with status chips, ZRA / type / date filters, sort and
// paging, from action=invoiceList. Read-only here: the PDF, receipt reprint and "Send to ZRA" buttons are not wired yet.
interface Invoice {
  id: number
  ref: string
  type: 'invoice' | 'credit' | string
  date?: string | null
  client: string
  tpin?: string | null
  total_ht: number
  vat: number
  total: number
  paid: number
  balance: number
  status: string
  zra: 'ok' | 'failed' | 'none' | string
  zra_text?: string | null
  bill_id?: number | null
}
interface InvoiceList {
  items: Invoice[]
  pagination: { page: number; limit: number; total: number; pages: number }
  summary: { total: number; due: number }
}

const INV_STATUS: Record<string, [string, string]> = {
  draft: ['Draft', 'bg-surface-hover text-text-muted'],
  unpaid: ['Unpaid', 'bg-warning-bg text-warning-fg'],
  partial: ['Part paid', 'bg-warning-bg text-warning-fg'],
  paid: ['Paid', 'bg-success-bg text-success-fg'],
  abandoned: ['Abandoned', 'bg-surface-hover text-text-muted'],
}
const BLANK = { status: '', zra: '', type: '', date_from: '', date_to: '' }

function Tag({ cls, children, title }: { cls: string; children: React.ReactNode; title?: string }) {
  return (
    <span title={title} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>
      {children}
    </span>
  )
}
const zraTag = (z: string, t?: string | null) =>
  z === 'ok' ? (
    <Tag cls="bg-success-bg text-success-fg">
      <Check size={11} /> ZRA
    </Tag>
  ) : z === 'failed' ? (
    <Tag cls="bg-danger-bg text-danger-fg" title={t || 'ZRA rejected'}>
      <X size={11} /> ZRA failed
    </Tag>
  ) : (
    <span className="text-xs text-text-muted">—</span>
  )

export function SalonInvoices() {
  const [scope, setScope] = useState<'salon' | 'all'>('salon')
  const [f, setF] = useState(BLANK)
  const [qDraft, setQDraft] = useState('')
  const q = useDebounced(qDraft)
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(25)
  const [sort, setSort] = useState({ by: 'date', dir: 'desc' as 'asc' | 'desc' })
  const list = useSalonQuery<InvoiceList>('invoiceList', { ...f, q, scope, page, limit, sort: sort.by, dir: sort.dir })
  const d = list.data
  const p = d?.pagination
  const sm = d?.summary
  const active = (Object.keys(BLANK) as Array<keyof typeof BLANK>).filter((k) => f[k]).length + (q ? 1 : 0)
  const setFilter = (k: keyof typeof BLANK, v: string) => {
    setF((x) => {
      const n = { ...x, [k]: v }
      if (k === 'date_from' && v && n.date_to && n.date_to < v) n.date_to = v
      if (k === 'date_to' && v && n.date_from && n.date_from > v) n.date_from = v
      return n
    })
    setPage(1)
  }
  const clear = () => {
    setF(BLANK)
    setQDraft('')
    setPage(1)
  }
  const sortBy = (by: string) => setSort((s) => ({ by, dir: s.by === by && s.dir === 'desc' ? 'asc' : 'desc' }))
  const th = (label: string, by: string, right?: boolean) => (
    <th className={right ? THR : TH} aria-sort={sort.by === by ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => sortBy(by)} className="inline-flex items-center gap-1 uppercase tracking-wide hover:text-text">
        {label}
        {sort.by === by ? (sort.dir === 'asc' ? '▲' : '▼') : ''}
      </button>
    </th>
  )
  const chip = (on: boolean) => `inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${on ? 'border-brand bg-brand/10 text-brand' : 'border-border text-text-muted hover:bg-surface-hover'}`
  const seg = (on: boolean) => `px-3 py-2 text-sm font-medium ${on ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`

  return (
    <div className="space-y-4">
      <ScreenHead
        sub={p && sm ? `${p.total.toLocaleString()} invoice${p.total === 1 ? '' : 's'} · K${money(sm.total)} invoiced · K${money(sm.due)} outstanding` : list.isLoading ? 'Loading…' : ''}
        actions={
          <>
            <div className="inline-flex overflow-hidden rounded-lg border border-border" role="group" aria-label="Which invoices">
              <button type="button" className={seg(scope === 'salon')} aria-pressed={scope === 'salon'} onClick={() => { setScope('salon'); setPage(1) }}>
                Salon invoices
              </button>
              <button type="button" className={seg(scope === 'all')} aria-pressed={scope === 'all'} onClick={() => { setScope('all'); setPage(1) }}>
                All customer invoices
              </button>
            </div>
            <button
              type="button"
              className={SALON_BTN}
              disabled={!d || !d.items.length}
              onClick={() =>
                d &&
                downloadCsv(
                  'salon-invoices.csv',
                  ['Invoice', 'Type', 'Date', 'Client', 'TPIN', 'Excl. VAT', 'VAT', 'Total', 'Paid', 'Balance', 'Status', 'ZRA'],
                  d.items.map((r) => [r.ref, r.type, r.date, r.client, r.tpin ?? '', r.total_ht, r.vat, r.total, r.paid, r.balance, (INV_STATUS[r.status] ?? [r.status])[0], r.zra]),
                )
              }
            >
              <Download size={14} /> Export page
            </button>
          </>
        }
      />
      <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-2">
        {(
          [
            ['', 'All'],
            ['unpaid', 'Unpaid'],
            ['paid', 'Paid'],
            ['draft', 'Draft'],
            ['abandoned', 'Abandoned'],
          ] as const
        ).map(([v, l]) => (
          <button key={v} type="button" className={chip(f.status === v)} aria-pressed={f.status === v} onClick={() => setFilter('status', v)}>
            {l}
          </button>
        ))}
      </div>
      <Panel>
        <div className="flex flex-wrap items-center gap-3 p-4">
          <label className="relative w-72">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
            <input type="search" placeholder="Invoice no., client or TPIN…" aria-label="Search invoices" value={qDraft} onChange={(e) => { setQDraft(e.target.value); setPage(1) }} className={`${SALON_INPUT} w-full pl-9`} />
          </label>
          <select aria-label="ZRA status" value={f.zra} onChange={(e) => setFilter('zra', e.target.value)} className={SALON_INPUT}>
            <option value="">Any ZRA status</option>
            <option value="ok">Fiscalised (ZRA OK)</option>
            <option value="failed">ZRA failed</option>
            <option value="none">Not sent to ZRA</option>
          </select>
          <select aria-label="Type" value={f.type} onChange={(e) => setFilter('type', e.target.value)} className={SALON_INPUT}>
            <option value="">Invoices &amp; credit notes</option>
            <option value="invoice">Invoices only</option>
            <option value="credit">Credit notes only</option>
          </select>
          <input type="date" aria-label="Invoice date from" max={f.date_to || undefined} value={f.date_from} onChange={(e) => setFilter('date_from', e.target.value)} className={SALON_INPUT} />
          <input type="date" aria-label="Invoice date to" min={f.date_from || undefined} value={f.date_to} onChange={(e) => setFilter('date_to', e.target.value)} className={SALON_INPUT} />
          {active > 0 && (
            <button type="button" onClick={clear} className="text-sm text-brand hover:underline">
              Clear {active} filter{active === 1 ? '' : 's'}
            </button>
          )}
        </div>
      </Panel>
      <Panel>
        <div className={`overflow-x-auto ${list.isFetching && d ? 'opacity-60' : ''}`} aria-busy={list.isFetching}>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-alt">
                {th('Invoice', 'ref')}
                {th('Date', 'date')}
                {th('Client', 'client')}
                {th('Total', 'total', true)}
                <th className={THR}>Balance</th>
                <th className={TH}>Status</th>
                <th className={TH}>ZRA</th>
              </tr>
            </thead>
            <tbody>
              {list.isError ? (
                <tr>
                  <td colSpan={7}>
                    <Empty big="Couldn't load the invoices" text={list.error instanceof Error ? list.error.message : 'Unknown error.'} />
                  </td>
                </tr>
              ) : !d ? (
                <tr>
                  <td colSpan={7}>
                    <Empty big="Loading invoices…" />
                  </td>
                </tr>
              ) : !d.items.length ? (
                <tr>
                  <td colSpan={7}>
                    <Empty big={scope === 'salon' ? 'No salon invoices yet — invoices appear here once a checkout is invoiced.' : 'No invoices match.'} />
                    <p className="-mt-6 flex justify-center gap-4 pb-6 text-sm">
                      {active > 0 && (
                        <button type="button" onClick={clear} className="text-brand hover:underline">
                          Clear filters
                        </button>
                      )}
                      {scope === 'salon' && active === 0 && (
                        <button type="button" onClick={() => setScope('all')} className="text-brand hover:underline">
                          Show all customer invoices
                        </button>
                      )}
                    </p>
                  </td>
                </tr>
              ) : (
                d.items.map((r) => {
                  const [stText, stCls] = INV_STATUS[r.status] ?? [r.status, '']
                  return (
                    <tr key={r.id} className="border-b border-border last:border-0">
                      <td className={TD}>
                        <b className="font-mono">{r.ref}</b>
                        {r.type === 'credit' && (
                          <>
                            {' '}
                            <Tag cls="bg-surface-hover text-text-muted">Credit note</Tag>
                          </>
                        )}
                        {r.bill_id ? <div className="text-xs text-text-muted">Salon bill S-{String(r.bill_id).padStart(6, '0')}</div> : null}
                      </td>
                      <td className={`${TD} whitespace-nowrap`}>{r.date ? fmtD(r.date) : '—'}</td>
                      <td className={TD}>
                        <b>{r.client}</b>
                        {r.tpin && <div className="font-mono text-xs text-text-muted">TPIN {r.tpin}</div>}
                      </td>
                      <td className={TDR}>
                        <b>{money(r.total)}</b>
                        <div className="text-[11px] text-text-muted">VAT {money(r.vat)}</div>
                      </td>
                      <td className={`${TDR} ${r.balance > 0.001 && r.status !== 'abandoned' ? 'font-bold text-danger-fg' : ''}`}>{money(r.balance)}</td>
                      <td className={TD}>
                        <Tag cls={stCls}>{stText}</Tag>
                      </td>
                      <td className={TD}>{zraTag(r.zra, r.zra_text)}</td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
        {p && <SalonPager page={p.page} pages={p.pages} limit={p.limit} total={p.total} onPage={setPage} onLimit={(n) => { setLimit(n); setPage(1) }} sizes={[10, 25, 50, 100]} />}
      </Panel>
    </div>
  )
}
