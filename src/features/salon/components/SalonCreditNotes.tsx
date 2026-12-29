import { useState } from 'react'
import { Check, Download, Plus, Search, X } from 'lucide-react'
import { useSalonQuery } from '../salon.queries'
import { CreditNoteModal, InvoicePickModal } from './SalonCreditNoteForm'
import { InvoiceNote, InvoiceViewModal, RowButtons, SendToZra, useInvoiceActions } from './SalonInvoiceActions'
import { useSalonRight } from './SalonPickers'
import { Empty, Panel, SALON_BTN, SALON_BTN_PRIMARY, SALON_INPUT, SalonPager, ScreenHead, TD, TDR, TH, THR, Tag, downloadCsv, fmtD, money, useDebounced, type TagTone } from './SalonUi'

// Salon & Spa > Credit notes (classic #/creditnotes): every credit note of the customer invoices, from action=invoiceList with type=credit and scope=all.
// New credit note (invoice picker + credit note window), View / Open, PDF and "Send to ZRA" as the live screen; the credit note window is SalonCreditNoteForm.tsx.
interface CreditNote {
  id: number
  ref: string
  source_id?: number | null
  source_ref?: string | null
  date?: string | null
  client: string
  tpin?: string | null
  reason?: string | null
  total: number
  balance: number
  status: string
  zra: 'ok' | 'failed' | 'none' | string
  zra_text?: string | null
}
interface CreditNoteList {
  items: CreditNote[]
  pagination: { page: number; limit: number; total: number; pages: number }
  summary: { total?: number; due?: number }
  reasons: string[]
}

// CN_STATUS of the classic app: label, tone, hint.
const CN_STATUS: Record<string, [string, TagTone, string]> = {
  draft: ['Draft', 'muted', 'Not sent to ZRA yet'],
  unpaid: ['Open', 'warn', 'Validated - the amount is still owed to the client (not refunded or used yet)'],
  partial: ['Part settled', 'warn', ''],
  paid: ['Settled', 'ok', 'Refunded or used in full'],
}
const BLANK = { status: '', zra: '', reason: '', date_from: '', date_to: '' }

export function SalonCreditNotes() {
  const act = useInvoiceActions()
  const can = useSalonRight()
  const canCn = can('creditnote.create') && can('ecuenta.invoice.create')
  const [picking, setPicking] = useState(false)
  const [cnFor, setCnFor] = useState<number | null>(null)
  const [f, setF] = useState(BLANK)
  const [qDraft, setQDraft] = useState('')
  const q = useDebounced(qDraft)
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(25)
  const [sort, setSort] = useState({ by: 'date', dir: 'desc' as 'asc' | 'desc' })
  const list = useSalonQuery<CreditNoteList>('invoiceList', { ...f, q, type: 'credit', scope: 'all', page, limit, sort: sort.by, dir: sort.dir })
  const d = list.data
  const p = d?.pagination
  const sm = d?.summary
  const active = (Object.keys(BLANK) as Array<keyof typeof BLANK>).filter((k) => f[k]).length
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
  const abs = (n: number) => Math.abs(n)

  return (
    <div className="space-y-4">
      <ScreenHead
        sub={p ? `${p.total.toLocaleString()} credit note${p.total === 1 ? '' : 's'} · K${money(abs(sm?.total ?? 0))} credited · K${money(abs(sm?.due ?? 0))} still owed to clients` : list.isLoading ? 'Loading…' : ''}
        actions={
          <>
          {canCn && (
            <button type="button" className={SALON_BTN_PRIMARY} onClick={() => setPicking(true)}>
              <Plus size={14} /> New credit note
            </button>
          )}
          <button
            type="button"
            className={SALON_BTN}
            disabled={!d || !d.items.length}
            onClick={() =>
              d &&
              downloadCsv(
                'salon-credit-notes.csv',
                ['Credit note', 'For invoice', 'Date', 'Client', 'TPIN', 'Reason', 'Amount', 'Still owed', 'Status', 'ZRA'],
                d.items.map((r) => [r.ref, r.source_ref ?? '', r.date, r.client, r.tpin ?? '', r.reason ?? '', abs(r.total).toFixed(2), abs(r.balance).toFixed(2), (CN_STATUS[r.status] ?? [r.status])[0], r.zra]),
              )
            }
          >
            <Download size={14} /> Export CSV
          </button>
          </>
        }
      />
      <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-2">
        {(
          [
            ['', 'All'],
            ['draft', 'Draft'],
            ['unpaid', 'Open'],
            ['paid', 'Settled'],
          ] as const
        ).map(([v, l]) => (
          <button key={v} type="button" className={chip(f.status === v)} aria-pressed={f.status === v} onClick={() => setFilter('status', v)}>
            {l}
          </button>
        ))}
      </div>
      <Panel>
        <div className="flex flex-wrap items-center gap-3 p-4">
          <label className="relative w-80">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
            <input type="search" placeholder="Credit note, invoice no., client or TPIN…" aria-label="Search credit notes" value={qDraft} onChange={(e) => { setQDraft(e.target.value); setPage(1) }} className={`${SALON_INPUT} w-full pl-9`} />
          </label>
          <select aria-label="ZRA status" value={f.zra} onChange={(e) => setFilter('zra', e.target.value)} className={SALON_INPUT}>
            <option value="">Any ZRA status</option>
            <option value="ok">Fiscalised (ZRA OK)</option>
            <option value="failed">ZRA failed</option>
            <option value="none">Not sent to ZRA</option>
          </select>
          <select aria-label="Reason" value={f.reason} onChange={(e) => setFilter('reason', e.target.value)} className={SALON_INPUT}>
            <option value="">Any reason</option>
            {(d?.reasons ?? []).map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
          <input type="date" aria-label="Date from" max={f.date_to || undefined} value={f.date_from} onChange={(e) => setFilter('date_from', e.target.value)} className={SALON_INPUT} />
          <input type="date" aria-label="Date to" min={f.date_from || undefined} value={f.date_to} onChange={(e) => setFilter('date_to', e.target.value)} className={SALON_INPUT} />
          {(active > 0 || q) && (
            <button type="button" onClick={clear} className="text-sm text-brand hover:underline">
              Clear {active + (q ? 1 : 0)} filter{active + (q ? 1 : 0) === 1 ? '' : 's'}
            </button>
          )}
        </div>
      </Panel>
      <InvoiceNote a={act} />
      <InvoiceViewModal a={act} />
      {picking && <InvoicePickModal onClose={() => setPicking(false)} onPick={(id) => { setPicking(false); setCnFor(id) }} />}
      {cnFor != null && <CreditNoteModal invoiceId={cnFor} onClose={() => setCnFor(null)} onDone={(_r, note) => { setCnFor(null); act.setNote(note); void list.refetch() }} />}
      <Panel>
        <div className={`overflow-x-auto ${list.isFetching && d ? 'opacity-60' : ''}`} aria-busy={list.isFetching}>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-alt">
                {th('Credit note', 'ref')}
                {th('Date', 'date')}
                {th('Client', 'client')}
                <th className={TH}>Reason</th>
                {th('Amount', 'total', true)}
                <th className={TH}>Status</th>
                <th className={TH}>ZRA</th>
                <th className={THR}>
                  <span className="sr-only">View and PDF</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.isError ? (
                <tr>
                  <td colSpan={8}>
                    <Empty big="Couldn't load the credit notes" text={list.error instanceof Error ? list.error.message : 'Unknown error.'} />
                  </td>
                </tr>
              ) : !d ? (
                <tr>
                  <td colSpan={8}>
                    <Empty big="Loading credit notes…" />
                  </td>
                </tr>
              ) : !d.items.length ? (
                <tr>
                  <td colSpan={8}>
                    <Empty big={active || q ? 'No credit notes match.' : 'No credit notes yet.'} text={active || q ? undefined : 'Make one with New credit note, or from Invoices > View > Credit note.'} />
                  </td>
                </tr>
              ) : (
                d.items.map((r) => {
                  const [stText, stTone, stHint] = CN_STATUS[r.status] ?? [r.status, 'muted' as TagTone, '']
                  const partial = r.status !== 'draft' && abs(r.balance) > 0.004 && abs(r.balance) < abs(r.total) - 0.004
                  return (
                    <tr key={r.id} className="border-b border-border last:border-0">
                      <td className={TD}>
                        <b className="font-mono">{r.ref}</b>
                        {r.source_ref && (
                          <div className="text-xs text-text-muted">
                            for{' '}
                            {r.source_id ? (
                              <button type="button" className="font-mono text-brand hover:underline" aria-label={`View invoice ${r.source_ref}`} onClick={() => act.setViewId(r.source_id ?? null)}>
                                {r.source_ref}
                              </button>
                            ) : (
                              r.source_ref
                            )}
                          </div>
                        )}
                      </td>
                      <td className={`${TD} whitespace-nowrap`}>{r.date ? fmtD(r.date) : '—'}</td>
                      <td className={TD}>
                        <b>{r.client}</b>
                        {r.tpin && <div className="font-mono text-xs text-text-muted">TPIN {r.tpin}</div>}
                      </td>
                      <td className={TD}>{r.reason || <span className="text-text-muted">—</span>}</td>
                      <td className={TDR}>
                        <b>K{money(abs(r.total))}</b>
                        {partial && <div className="text-xs text-text-muted">K{money(abs(r.balance))} still owed</div>}
                      </td>
                      <td className={TD}>
                        <Tag tone={stTone} title={stHint}>
                          {stText}
                        </Tag>
                      </td>
                      <td className={TD}>
                        {r.zra === 'ok' ? (
                          <Tag tone="ok">
                            <Check size={11} /> ZRA
                          </Tag>
                        ) : r.zra === 'failed' ? (
                          <Tag tone="bad" title={r.zra_text || 'ZRA rejected'}>
                            <X size={11} /> ZRA failed
                          </Tag>
                        ) : (
                          <span className="text-xs text-text-muted">—</span>
                        )}
                        <SendToZra r={r} a={act} />
                      </td>
                      <td className={TDR}>
                        <RowButtons r={r} a={act} openDraft={canCn} />
                      </td>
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
