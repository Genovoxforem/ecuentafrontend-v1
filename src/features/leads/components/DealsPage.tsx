import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Columns3, List, Pencil, Plus, Trash2, Trophy, XCircle } from 'lucide-react'
import { AssetKpi, Segmented } from '../../fixedAsset/components/AssetUi'
import { GHOST_BTN, PRIMARY_BTN, TD, TDR, useDebounced } from '../../fixedAsset/assetUiHelpers'
import { dealListParams, fetchDeal, useDealList, type DealListQuery } from '../leads.data'
import { dealFormSpec, deleteDealSpec } from '../leadsDialogs'
import { customerPath, dealPath, fmtDate, int, money } from '../leadsHelpers'
import type { ListTotals } from '../leadsModels'
import { useLeadsWorkspace, type LeadsWorkspace } from '../useLeadsWorkspace'
import { KanbanBoard } from './KanbanBoard'
import { ColorBadge, EmptyBox, LeadsShell, OwnerInitials, QueryBox } from './LeadsUi'
import { CsvButton, FilterRow, Pager, SELECT_CLS, SortTh, Toolbar } from './ListParts'

// #deals of leads/index.php (leads-deals.js): the deal list (deals_ajax.php?format=rows) and the board by stage (format=kanban, the default
// view), New deal, and per row Edit (open deals) / Delete.

const BLANK: DealListQuery = { page: 1, per: 15, q: '', open: '', stage: '', assigned: '', from: '', to: '', sort: 'date', dir: 'desc' }

function DealsTable({ ws }: { ws: LeadsWorkspace }) {
  const [f, setF] = useState<DealListQuery>(BLANK)
  const q = useDebounced(f.q, 350)
  const query = { ...f, q }
  const rangeBad = !!(f.from && f.to && f.from > f.to)
  const list = useDealList(rangeBad ? { ...query, from: '', to: '' } : query)
  const R = ws.rights
  const rows = list.data?.rows ?? []
  // deals_ajax.php?format=rows gives count/total/sum_amount_all at the top of its data and no `totals` / `pages` / `filtered` (the leads
  // list gives all three); the figures are read from where they are.
  const d = list.data
  const t: ListTotals = d?.totals ?? { count: d?.count, total: d?.total, sum_amount_all: d?.sum_amount_all }
  const per = d?.per ?? f.per
  const filtered = d?.filtered ?? d?.total ?? 0
  const pages = d?.pages ?? Math.max(1, Math.ceil(filtered / per))
  const set = (k: keyof DealListQuery, v: string | number) => setF((cur) => ({ ...cur, [k]: v, ...(k === 'page' ? {} : { page: 1 }) }))
  const sortBy = (k: string) => setF((cur) => ({ ...cur, sort: k, dir: cur.sort === k && cur.dir === 'desc' ? 'asc' : 'desc' }))

  async function edit(id: number) {
    try {
      const dd = await fetchDeal(id)
      ws.open(dealFormSpec(ws.ctx, dd.deal, () => undefined))
    } catch (e) {
      ws.notify(e instanceof Error ? e.message : 'Could not load the deal', 'bad')
    }
  }

  return (
    <div className="space-y-3">
      {d && (
        <div className="grid gap-3 sm:grid-cols-2">
          <AssetKpi label="Deals" value={int(t.count)} note="matching filters" />
          <AssetKpi label="Pipeline value" value={`${money(t.sum_amount_all)} ${ws.currency}`} note="all rows matching filters" tone="ok" />
        </div>
      )}
      <div className="rounded-xl border border-border bg-surface p-3">
        <Toolbar
          left={
            <Segmented
              label="Deal state"
              options={[
                ['yes', 'Open'],
                ['won', 'Won'],
                ['lost', 'Lost'],
                ['', 'All'],
              ]}
              value={f.open}
              onChange={(v) => set('open', v)}
            />
          }
          right={
            <>
              <select aria-label="All stages" className={SELECT_CLS} value={f.stage} onChange={(e) => set('stage', e.target.value)}>
                <option value="">All stages</option>
                {ws.ctx.stages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
              <select aria-label="All owners" className={SELECT_CLS} value={f.assigned} onChange={(e) => set('assigned', e.target.value)}>
                <option value="">All owners</option>
                {(ws.ctx.dicts?.users ?? []).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
              <select aria-label="Rows per page" className={SELECT_CLS} value={f.per} onChange={(e) => set('per', Number(e.target.value))}>
                {[15, 25, 50, 100].map((n) => (
                  <option key={n} value={n}>
                    {n} / page
                  </option>
                ))}
              </select>
              <CsvButton file="deals_ajax.php" params={dealListParams(query)} enabled={R.export} onError={(m) => ws.notify(m, 'bad')} />
            </>
          }
        />
        <FilterRow q={f.q} from={f.from} to={f.to} placeholder="Search title, ref, third party…" onChange={(k, v) => set(k, v)} onClear={() => setF(BLANK)} />
        {rangeBad ? (
          <div className="rounded-lg border border-warning/30 bg-warning-bg px-3 py-2 text-sm text-warning-fg">Date from cannot be later than date to.</div>
        ) : (
          <QueryBox loading={list.isLoading} error={list.error} onRetry={() => void list.refetch()} what="the deals">
            {rows.length === 0 ? (
              <EmptyBox title="No deals">Convert a lead or create a deal directly.</EmptyBox>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[860px]">
                  <thead>
                    <tr>
                      <SortTh label="Ref" sort="date" cur={f.sort} dir={f.dir} onSort={sortBy} />
                      <SortTh label="Deal" sort="title" cur={f.sort} dir={f.dir} onSort={sortBy} />
                      <SortTh label="Third party" cur={f.sort} dir={f.dir} onSort={sortBy} />
                      <SortTh label="Amount" sort="amount" cur={f.sort} dir={f.dir} onSort={sortBy} right />
                      <SortTh label="Stage" sort="stage" cur={f.sort} dir={f.dir} onSort={sortBy} />
                      <SortTh label="Owner" cur={f.sort} dir={f.dir} onSort={sortBy} />
                      <SortTh label="Expected close" sort="close" cur={f.sort} dir={f.dir} onSort={sortBy} />
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id} className="border-t border-border">
                        <td className={TD}>
                          <Link to={dealPath(r.id)} className="text-brand hover:underline">
                            {r.ref || `#${r.id}`}
                          </Link>
                        </td>
                        <td className={TD}>
                          <Link to={dealPath(r.id)} className="font-semibold text-brand hover:underline">
                            {r.title}
                          </Link>
                        </td>
                        <td className={TD}>
                          {r.soc_id ? (
                            <Link to={customerPath(r.soc_id)} className="text-brand hover:underline">
                              {r.company || '-'}
                            </Link>
                          ) : (
                            r.company || '-'
                          )}
                        </td>
                        <td className={`${TDR} font-semibold`}>{money(r.amount)}</td>
                        <td className={TD}>
                          <span className="inline-flex items-center gap-1">
                            <ColorBadge color={r.stage_color || '#6b7280'} label={r.stage} />
                            {r.status === 'won' && (
                              <span title="Won">
                                <Trophy size={13} color="#f59e0b" />
                              </span>
                            )}
                            {r.status === 'lost' && (
                              <span title="Lost">
                                <XCircle size={13} color="#dc2626" />
                              </span>
                            )}
                          </span>
                        </td>
                        <td className={TD}>
                          <OwnerInitials name={r.owner} />
                        </td>
                        <td className={TD}>{fmtDate(r.expected_close) || '-'}</td>
                        <td className={`${TDR} whitespace-nowrap`}>
                          <span className="inline-flex gap-1">
                            {R.write && r.status === 'open' && (
                              <button type="button" className={GHOST_BTN} title="Edit" aria-label="Edit" onClick={() => void edit(r.id)}>
                                <Pencil size={13} />
                              </button>
                            )}
                            {R.delete && (
                              <button type="button" className={`${GHOST_BTN} text-danger`} title="Delete" aria-label="Delete" onClick={() => ws.open(deleteDealSpec(ws.ctx, r.id, r.ref, () => undefined))}>
                                <Trash2 size={13} />
                              </button>
                            )}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-border text-xs font-semibold uppercase text-text-muted">
                      <th colSpan={3} className="px-4 py-2.5 text-right">
                        Total ({int(t.count)} of {int(t.total)} deals) | page: {money(d?.sum_value)}
                      </th>
                      <th className="px-4 py-2.5 text-right text-text">{money(d?.sum_amount_all)}</th>
                      <th colSpan={4} />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
            <Pager page={d?.page ?? 1} pages={pages} per={per} filtered={filtered} onPage={(p) => set('page', p)} />
          </QueryBox>
        )}
      </div>
    </div>
  )
}

export function DealsPage() {
  const ws = useLeadsWorkspace()
  const [view, setView] = useState<'list' | 'kanban'>('kanban')
  return (
    <LeadsShell
      ws={ws}
      active="deals"
      actions={
        ws.rights.write && (
          <button type="button" className={PRIMARY_BTN} onClick={() => ws.open(dealFormSpec(ws.ctx, null, () => undefined))}>
            <Plus size={14} /> New deal
          </button>
        )
      }
    >
      <div className="space-y-3">
        <div role="group" aria-label="View" className="inline-flex rounded-lg border border-border bg-surface p-0.5">
          {(
            [
              ['list', 'List', List],
              ['kanban', 'Board', Columns3],
            ] as const
          ).map(([v, label, Icon]) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-sm font-medium ${view === v ? 'bg-brand text-white' : 'text-text-muted hover:text-text'}`}>
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>
        {view === 'list' ? <DealsTable ws={ws} /> : <KanbanBoard ws={ws} mode="stage" />}
      </div>
    </LeadsShell>
  )
}
