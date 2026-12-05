import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Archive, ArrowLeftRight, CheckCircle2, Columns3, List, Loader2, Pencil, Plus, RotateCcw, Upload, UserPlus, X } from 'lucide-react'
import { AssetKpi, Segmented } from '../../fixedAsset/components/AssetUi'
import { GHOST_BTN, PRIMARY_BTN, TD, TDR, useDebounced } from '../../fixedAsset/assetUiHelpers'
import { useQueryClient } from '@tanstack/react-query'
import { invalidateLeads, leadListParams, useLeadList, type LeadListQuery } from '../leads.data'
import { archiveLeadSpec, assignSpec, leadFormSpec, openConvert, openEditLead, runQuiet } from '../leadsDialogs'
import { fmtDate, int, leadPath, money } from '../leadsHelpers'
import type { ImportResult } from '../leadsModels'
import { leadsImport } from '../leadsService'
import { useLeadsWorkspace, type LeadsWorkspace } from '../useLeadsWorkspace'
import { KanbanBoard } from './KanbanBoard'
import { ColorBadge, EmptyBox, LeadsShell, OwnerInitials, QueryBox, ScoreBadge } from './LeadsUi'
import { CsvButton, FilterRow, Pager, SELECT_CLS, SortTh, Toolbar } from './ListParts'

// #leads of leads/index.php: the List view (acws-list.js over leads_ajax.php?format=rows) and the Board view (format=kanban by status),
// with New lead, Import CSV, bulk Assign, and per row Convert / Edit / Archive (Restore in the archived view).

const BLANK: LeadListQuery = { page: 1, per: 15, q: '', converted: '', status: '', source: '', assigned: '', priority: '', campaign: '', team: '', archived: '', from: '', to: '', sort: 'date', dir: 'desc' }

function ImportDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [skip, setSkip] = useState(true)
  const [busy, setBusy] = useState(false)
  const [out, setOut] = useState<{ ok: boolean; text?: string; r?: ImportResult } | null>(null)
  async function go() {
    if (!file) {
      setOut({ ok: false, text: 'Pick a CSV file first' })
      return
    }
    setBusy(true)
    setOut(null)
    try {
      const r = await leadsImport<ImportResult>(file, skip)
      setOut({ ok: true, r: r.data })
      onDone()
    } catch (e) {
      setOut({ ok: false, text: e instanceof Error ? e.message : 'Import failed' })
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Import leads from CSV" className="w-full max-w-xl rounded-2xl border border-border bg-surface-alt p-5 shadow-xl">
        <div className="mb-2.5 flex items-center justify-between">
          <b className="text-text">Import leads from CSV</b>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-md p-1.5 text-text-faint hover:bg-surface-hover">
            <X size={16} />
          </button>
        </div>
        <p className="mb-2.5 text-xs text-text-muted">
          Header row required. Columns in order: <b>name, company, email, phone, value, source, town, position, tags, notes</b>. Duplicates (same email or phone, or same name+company) are skipped and reported.
        </p>
        <input type="file" accept=".csv,text/csv" aria-label="CSV file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="mb-2.5 block w-full text-sm text-text" />
        <label className="mb-3 flex items-center gap-1.5 text-xs text-text">
          <input type="checkbox" checked={skip} onChange={(e) => setSkip(e.target.checked)} /> Skip duplicates (uncheck to import anyway)
        </label>
        <div className="flex justify-end">
          <button type="button" className={PRIMARY_BTN} disabled={busy} onClick={() => void go()}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} Import
          </button>
        </div>
        {out && (
          <div className="mt-3">
            {out.ok && out.r ? (
              <div className="rounded-lg border border-success/30 bg-success-bg px-3 py-2 text-sm text-success-fg">
                <b>{int(out.r.imported)}</b> imported, <b>{int(out.r.skipped)}</b> duplicates skipped, <b>{int(out.r.errors)}</b> rows failed.
                {!!out.r.messages?.length && (
                  <ul className="mt-2 max-h-44 list-disc overflow-auto pl-5 text-xs">
                    {out.r.messages.slice(0, 30).map((m, n) => (
                      <li key={n}>{m}</li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <div className="rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-sm text-danger-fg">{out.text}</div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function LeadsTable({ ws }: { ws: LeadsWorkspace }) {
  const [f, setF] = useState<LeadListQuery>(BLANK)
  const [picked, setPicked] = useState<number[]>([])
  const q = useDebounced(f.q, 350)
  const query = { ...f, q }
  const rangeBad = !!(f.from && f.to && f.from > f.to)
  const list = useLeadList(rangeBad ? { ...query, from: '', to: '' } : query)
  const d = ws.ctx.dicts
  const R = ws.rights
  const archived = f.archived === '1'
  const t = list.data?.totals ?? {}
  const rows = list.data?.rows ?? []
  const set = (k: keyof LeadListQuery, v: string | number) => setF((cur) => ({ ...cur, [k]: v, ...(k === 'page' ? {} : { page: 1 }) }))
  const sortBy = (k: string) => setF((cur) => ({ ...cur, sort: k, dir: cur.sort === k && cur.dir === 'desc' ? 'asc' : 'desc' }))
  const sel = (k: keyof LeadListQuery, label: string, options: Array<{ id: string | number; label: string }>) => (
    <select aria-label={label} className={SELECT_CLS} value={String(f[k])} onChange={(e) => set(k, e.target.value)}>
      <option value="">{label}</option>
      {options.map((o) => (
        <option key={String(o.id)} value={String(o.id)}>
          {o.label}
        </option>
      ))}
    </select>
  )
  const users = (d?.users ?? []).map((u) => ({ id: u.id, label: u.name }))

  return (
    <div className="space-y-3">
      {picked.length > 0 && (
        <div role="region" aria-label="Bulk actions" className="flex items-center gap-2.5 rounded-lg border border-border bg-surface-alt px-3 py-2">
          <b className="text-sm text-text">{picked.length} selected</b>
          <button type="button" className={PRIMARY_BTN} onClick={() => ws.open(assignSpec(ws.ctx, 'leads_ajax.php', 0, () => setPicked([]), picked))}>
            <UserPlus size={14} /> Assign selected
          </button>
          <button type="button" className={GHOST_BTN} onClick={() => setPicked([])}>
            Clear selection
          </button>
        </div>
      )}
      {list.data && (
        <div className="grid gap-3 sm:grid-cols-3">
          <AssetKpi label="Leads" value={int(t.count)} note="matching filters" />
          <AssetKpi label="Pipeline value" value={`${money(t.sum_value_all)} ${ws.currency}`} note="all rows matching filters" tone="ok" />
          <AssetKpi label="Avg score" value={String(t.avg_score || 0)} note="filtered rows" />
        </div>
      )}
      <div className="rounded-xl border border-border bg-surface p-3">
        <Toolbar
          left={
            <Segmented
              label="Conversion"
              options={[
                ['', 'All'],
                ['no', 'Not converted'],
                ['yes', 'Converted'],
              ]}
              value={f.converted}
              onChange={(v) => set('converted', v)}
            />
          }
          right={
            <>
              {sel('status', 'All statuses', d?.statuses ?? [])}
              {sel('source', 'All sources', d?.sources ?? [])}
              {sel('assigned', 'All owners', [{ id: 'none', label: 'Unassigned' }, ...users])}
              {sel('priority', 'All priorities', d?.priorities ?? [])}
              {sel('campaign', 'All campaigns', d?.campaigns ?? [])}
              {sel('team', 'All teams', d?.teams ?? [])}
              <select aria-label="Active leads" className={SELECT_CLS} value={f.archived} onChange={(e) => set('archived', e.target.value)}>
                <option value="">Active leads</option>
                <option value="1">Archived leads</option>
              </select>
              <select aria-label="Rows per page" className={SELECT_CLS} value={f.per} onChange={(e) => set('per', Number(e.target.value))}>
                {[15, 25, 50, 100].map((n) => (
                  <option key={n} value={n}>
                    {n} / page
                  </option>
                ))}
              </select>
              <CsvButton file="leads_ajax.php" params={leadListParams(query)} enabled={R.export} onError={(m) => ws.notify(m, 'bad')} />
            </>
          }
        />
        <FilterRow q={f.q} from={f.from} to={f.to} placeholder="Search name, company, email, phone (any format), ref…" onChange={(k, v) => set(k, v)} onClear={() => setF(BLANK)} />
        {rangeBad ? (
          <div className="rounded-lg border border-warning/30 bg-warning-bg px-3 py-2 text-sm text-warning-fg">Created from cannot be later than Created to.</div>
        ) : (
          <QueryBox loading={list.isLoading} error={list.error} onRetry={() => void list.refetch()} what="the leads">
            {rows.length === 0 ? (
              <EmptyBox title="No leads">Adjust the filters or create a new lead.</EmptyBox>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[980px]">
                  <thead>
                    <tr>
                      {R.assign && <th className="w-8" />}
                      <SortTh label="Ref" sort="date" cur={f.sort} dir={f.dir} onSort={sortBy} />
                      <SortTh label="Lead" sort="name" cur={f.sort} dir={f.dir} onSort={sortBy} />
                      <SortTh label="Contact" cur={f.sort} dir={f.dir} onSort={sortBy} />
                      <SortTh label="Value" sort="value" cur={f.sort} dir={f.dir} onSort={sortBy} right />
                      <SortTh label="Score" sort="score" cur={f.sort} dir={f.dir} onSort={sortBy} />
                      <SortTh label="Status" sort="status" cur={f.sort} dir={f.dir} onSort={sortBy} />
                      <SortTh label="Source" cur={f.sort} dir={f.dir} onSort={sortBy} />
                      <SortTh label="Owner" cur={f.sort} dir={f.dir} onSort={sortBy} />
                      <SortTh label="Last contact" sort="contact" cur={f.sort} dir={f.dir} onSort={sortBy} />
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id} className="border-t border-border">
                        {R.assign && (
                          <td className={TD}>
                            <input
                              type="checkbox"
                              aria-label={`Select ${r.ref || r.name}`}
                              checked={picked.includes(r.id)}
                              onChange={(e) => setPicked((p) => (e.target.checked ? [...p, r.id] : p.filter((x) => x !== r.id)))}
                            />
                          </td>
                        )}
                        <td className={TD}>
                          <Link to={leadPath(r.id)} className="text-brand hover:underline">
                            {r.ref || `#${r.id}`}
                          </Link>
                        </td>
                        <td className={TD}>
                          <Link to={leadPath(r.id)} className="font-semibold text-brand hover:underline">
                            {r.name}
                          </Link>{' '}
                          {r.priority && r.priority !== 'normal' && <ColorBadge color={r.priority === 'low' ? '#64748b' : '#f59e0b'} label={r.priority} />}
                          {r.company && <div className="text-xs text-text-muted">{r.company}</div>}
                        </td>
                        <td className={`${TD} text-xs normal-case`}>
                          {r.email}
                          {r.email && r.phone && <br />}
                          {r.phone}
                        </td>
                        <td className={`${TDR} font-semibold`}>{money(r.value)}</td>
                        <td className={TD}>
                          <ScoreBadge score={r.score} />
                        </td>
                        <td className={TD}>
                          <span className="inline-flex items-center gap-1">
                            <ColorBadge color={r.status_color} label={r.status} />
                            {r.converted && (
                              <span title="Converted to deal">
                                <CheckCircle2 size={14} color="#16a34a" />
                              </span>
                            )}
                          </span>
                        </td>
                        <td className={`${TD} text-text-muted`}>{r.source || '-'}</td>
                        <td className={TD}>
                          <OwnerInitials name={r.owner} />
                        </td>
                        <td className={TD}>{fmtDate(r.date_contact) || '-'}</td>
                        <td className={`${TDR} whitespace-nowrap`}>
                          <span className="inline-flex gap-1">
                            {R.convert && !r.converted && (
                              <button type="button" className={GHOST_BTN} title="Convert to deal" aria-label="Convert to deal" onClick={() => void openConvert(ws.ctx, r.id)}>
                                <ArrowLeftRight size={13} />
                              </button>
                            )}
                            {R.write && (
                              <button type="button" className={GHOST_BTN} title="Edit" aria-label="Edit" onClick={() => void openEditLead(ws.ctx, r.id)}>
                                <Pencil size={13} />
                              </button>
                            )}
                            {R.delete && !archived && (
                              <button type="button" className={`${GHOST_BTN} text-danger`} title="Archive" aria-label="Archive" onClick={() => ws.open(archiveLeadSpec(ws.ctx, r.id, r.ref, () => undefined))}>
                                <Archive size={13} />
                              </button>
                            )}
                            {R.delete && archived && (
                              <button type="button" className={GHOST_BTN} title="Restore" aria-label="Restore" onClick={() => void runQuiet(ws.ctx, 'leads_ajax.php', { action: 'restore', id: r.id })}>
                                <RotateCcw size={13} />
                              </button>
                            )}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-border text-xs font-semibold uppercase text-text-muted">
                      <th colSpan={R.assign ? 4 : 3} className="px-4 py-2.5 text-right">
                        Total ({int(t.count)} of {int(t.total)} leads) | page: {money(list.data?.sum_value)}
                      </th>
                      <th className="px-4 py-2.5 text-right text-text">{money(list.data?.sum_value_all)}</th>
                      <th colSpan={6} />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
            <Pager page={list.data?.page ?? 1} pages={list.data?.pages ?? 1} per={list.data?.per ?? f.per} filtered={list.data?.filtered ?? 0} onPage={(p) => set('page', p)} />
          </QueryBox>
        )}
      </div>
    </div>
  )
}

export function LeadsListPage() {
  const ws = useLeadsWorkspace()
  const navigate = useNavigate()
  const [view, setView] = useState<'list' | 'board'>('list')
  const [importing, setImporting] = useState(false)
  const qc = useQueryClient()
  const R = ws.rights

  return (
    <LeadsShell
      ws={ws}
      active="leads"
      actions={
        R.write && (
          <button
            type="button"
            className={PRIMARY_BTN}
            onClick={() =>
              ws.open(
                leadFormSpec(ws.ctx, null, (r) => {
                  const id = Number((r?.data as { id?: number } | null)?.id)
                  if (id) navigate(leadPath(id))
                }),
              )
            }
          >
            <Plus size={14} /> New lead
          </button>
        )
      }
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="View" className="inline-flex rounded-lg border border-border bg-surface p-0.5">
            {(
              [
                ['list', 'List', List],
                ['board', 'Board', Columns3],
              ] as const
            ).map(([v, label, Icon]) => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-sm font-medium ${view === v ? 'bg-brand text-white' : 'text-text-muted hover:text-text'}`}>
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>
          <span className="flex-1" />
          {R.import && (
            <button type="button" className={GHOST_BTN} onClick={() => setImporting(true)}>
              <Upload size={14} /> Import CSV
            </button>
          )}
        </div>
        {view === 'list' ? <LeadsTable ws={ws} /> : <KanbanBoard ws={ws} mode="status" />}
      </div>
      {importing && <ImportDialog onClose={() => setImporting(false)} onDone={() => void invalidateLeads(qc)} />}
    </LeadsShell>
  )
}
