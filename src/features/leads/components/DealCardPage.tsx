import type { ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CalendarPlus, CheckSquare, Columns3, FileText, Pencil, Plus, Trash2, Trophy, UserPlus, UserRoundSearch, X, XCircle } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { resolveLegacyRoute } from '../../../shared/legacyRoute'
import { DANGER_BTN, GHOST_BTN } from '../../fixedAsset/assetUiHelpers'
import { useActivities, useDeal } from '../leads.data'
import { activitySpec, assignSpec, closeDealSpec, createQuoteSpec, dealFormSpec, deleteDealSpec, stageSpec, type ActivityOpen } from '../leadsDialogs'
import { customerPath, dealPath, fmtDate, leadPath, money, quotationPath } from '../leadsHelpers'
import type { Activity, Deal, DealStage } from '../leadsModels'
import { useLeadsWorkspace, type LeadsWorkspace } from '../useLeadsWorkspace'
import { ActivityItem, ColorBadge, EmptyBox, LeadsShell, Panel, QueryBox } from './LeadsUi'

// #deal/ID[/tab] of leads/index.php (deal-card.js): Overview (pipeline progress, details, links), Timeline, Tasks, History, from
// deals_ajax.php?action=get&id= and activities_ajax.php?action=list&origin=deal&id=. Won / Lost / Create quotation sit at the top right.

const TABS: Array<[string, string]> = [
  ['overview', 'Overview'],
  ['timeline', 'Timeline'],
  ['tasks', 'Tasks'],
  ['history', 'History'],
]

function Row({ label, children }: { label: string; children: ReactNode }) {
  if (children === null || children === undefined || children === '') return null
  return (
    <div className="flex gap-2.5 border-b border-border py-[7px] last:border-b-0">
      <span className="w-[130px] flex-none text-xs text-text-muted">{label}</span>
      <span className="text-[13px] text-text">{children}</span>
    </div>
  )
}

function Overview({ deal, stages, currency }: { deal: Deal; stages: DealStage[]; currency: string }) {
  const idx = stages.findIndex((s) => s.id === deal.stage_id)
  return (
    <div className="space-y-3.5">
      <Panel title="Pipeline progress">
        <div className="flex gap-1">
          {stages
            .filter((s) => !s.is_lost)
            .map((s) => {
              const active = s.id === deal.stage_id
              const past = stages.findIndex((x) => x.id === s.id) < idx
              return (
                <div
                  key={s.id}
                  className={`flex-1 rounded-md px-0.5 py-1.5 text-center text-[11px] ${active ? 'font-bold text-white' : past ? 'bg-surface-hover text-text-muted' : 'bg-surface-alt text-text-muted opacity-60'}`}
                  style={active ? { background: s.color || '#3b82f6' } : undefined}
                >
                  {s.label}
                </div>
              )
            })}
        </div>
      </Panel>
      <div className="grid gap-3.5 lg:grid-cols-2">
        <Panel title="Deal details">
          <Row label="Title">{deal.title}</Row>
          <Row label="Third party">
            {deal.soc_id ? (
              <Link to={customerPath(deal.soc_id)} className="text-brand hover:underline">
                {deal.company ?? ''}
              </Link>
            ) : (
              deal.company
            )}
          </Row>
          <Row label="Amount">{`${money(deal.amount)} ${currency}`}</Row>
          <Row label="Stage">
            <ColorBadge color={deal.stage_color || '#6b7280'} label={deal.stage} />
          </Row>
          <Row label="Status">{deal.status}</Row>
          <Row label="Expected close">{fmtDate(deal.expected_close) || '-'}</Row>
          <Row label="Owner">{deal.owner || 'Unassigned'}</Row>
          {deal.note && (
            <div className="mt-2.5 border-t border-border pt-2">
              <div className="mb-1 text-[11px] text-text-muted">NOTES</div>
              <div className="whitespace-pre-wrap text-[13px] text-text">{deal.note}</div>
            </div>
          )}
        </Panel>
        <Panel title="Links">
          {deal.lead ? (
            <div className="flex items-center gap-1.5 py-2 text-sm text-text">
              <UserRoundSearch size={14} className="text-text-muted" /> Origin lead:{' '}
              <Link to={leadPath(deal.lead.id)} className="font-semibold text-brand hover:underline">
                {deal.lead.ref} — {deal.lead.name}
              </Link>
            </div>
          ) : (
            <div className="py-2 text-sm text-text-muted">Created directly (no origin lead).</div>
          )}
          {!!deal.fk_propal && (
            <div className="flex items-center gap-1.5 py-2 text-sm text-text">
              <FileText size={14} className="text-text-muted" /> Quotation:{' '}
              <Link to={quotationPath(deal.fk_propal)} className="font-semibold text-brand hover:underline">
                view draft
              </Link>
            </div>
          )}
        </Panel>
      </div>
    </div>
  )
}

function Feed({ ws, items, title, empty, action }: { ws: LeadsWorkspace; items: Activity[]; title: string; empty: ReactNode; action?: ReactNode }) {
  return (
    <Panel title={title} actions={action}>
      {items.length ? items.map((a) => <ActivityItem key={a.id} a={a} ws={ws} />) : empty}
    </Panel>
  )
}

export function DealCardPage() {
  const ws = useLeadsWorkspace()
  const navigate = useNavigate()
  const params = useParams()
  const id = Number(params.id) || 0
  const tab = TABS.some(([k]) => k === params.tab) ? (params.tab as string) : 'overview'
  const dealQ = useDeal(id)
  const actsQ = useActivities('deal', id)
  const deal = dealQ.data?.deal
  const stages = dealQ.data?.stages ?? ws.ctx.stages
  const items = actsQ.data ?? []
  const R = ws.rights
  const open = deal?.status === 'open'
  const ctx = { ...ws.ctx, stages }
  const act = (o: ActivityOpen) => {
    const s = activitySpec(ctx, 'deal', id, o, () => undefined)
    if (s) ws.open(s)
  }
  const tasks = items.filter((a) => a.type === 'task')
  const openTasks = tasks.filter((a) => !a.done)
  const doneTasks = tasks.filter((a) => a.done)

  return (
    <LeadsShell
      ws={ws}
      active="deals"
      title={deal ? `${deal.ref ?? ''} — ${deal.title}` : 'Lead Management'}
      actions={
        <>
          <Link to={ROUTES.leadsDeals} className={GHOST_BTN}>
            <ArrowLeft size={14} /> Back
          </Link>
          {deal && R.write && open && !deal.fk_propal && (
            <button
              type="button"
              className={GHOST_BTN}
              onClick={() =>
                ws.open(
                  createQuoteSpec(ctx, deal, (r) => {
                    const url = (r?.data as { url?: string } | null)?.url
                    const to = url ? resolveLegacyRoute(url) : null
                    if (to) navigate(to)
                  }),
                )
              }
            >
              <FileText size={14} /> Create quotation
            </button>
          )}
          {deal && R.write && open && (
            <>
              <button type="button" className="inline-flex items-center gap-1.5 rounded-lg bg-[#16a34a] px-4 py-2 text-sm font-medium text-white hover:opacity-90" onClick={() => ws.open(closeDealSpec(ctx, deal.id, 'won', () => undefined))}>
                <Trophy size={14} /> Won
              </button>
              <button type="button" className={DANGER_BTN} onClick={() => ws.open(closeDealSpec(ctx, deal.id, 'lost', () => undefined))}>
                <X size={14} /> Lost
              </button>
            </>
          )}
        </>
      }
    >
      <QueryBox loading={dealQ.isLoading || actsQ.isLoading} error={dealQ.error ?? actsQ.error} onRetry={() => void Promise.all([dealQ.refetch(), actsQ.refetch()])} what="this deal">
        {deal && (
          <div className="space-y-3.5">
            <Panel>
              <div className="flex flex-wrap items-start justify-between gap-3.5">
                <div className="min-w-[260px]">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-xl font-bold text-text!">{deal.title}</h2>
                    <ColorBadge color={deal.stage_color || '#6b7280'} label={deal.stage} />
                    {deal.status === 'won' ? (
                      <ColorBadge color="#15803d" label="Won">
                        <Trophy size={10} />
                      </ColorBadge>
                    ) : deal.status === 'lost' ? (
                      <ColorBadge color="#b91c1c" label="Lost">
                        <XCircle size={10} />
                      </ColorBadge>
                    ) : (
                      <ColorBadge color="#1d4ed8" label="Open" />
                    )}
                  </div>
                  <div className="mt-0.5 text-text-muted">
                    {deal.soc_id ? (
                      <Link to={customerPath(deal.soc_id)} className="text-brand hover:underline">
                        {deal.company ?? ''}
                      </Link>
                    ) : (
                      (deal.company ?? '')
                    )}
                  </div>
                  <div className="mt-1 text-xs text-text-muted">
                    {deal.ref ?? ''} · created {fmtDate(deal.datec) || '-'} · owner {deal.owner || 'unassigned'}
                    {deal.expected_close && ` · closes ${fmtDate(deal.expected_close)}`}
                    {deal.lost_reason && <span className="text-danger"> · lost: {deal.lost_reason}</span>}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  <div className="text-right">
                    <div className="text-[11px] text-text-muted">AMOUNT</div>
                    <b className="text-[17px] text-text">
                      {money(deal.amount)} {ws.currency}
                    </b>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {R.write && open && (
                      <button type="button" className={GHOST_BTN} onClick={() => act({ kind: 'note', logged: true })}>
                        <Plus size={13} /> Log activity
                      </button>
                    )}
                    {R.write && (
                      <button type="button" className={GHOST_BTN} onClick={() => act({ kind: 'meeting' })}>
                        <CalendarPlus size={13} /> Schedule
                      </button>
                    )}
                    {R.write && (
                      <button type="button" className={GHOST_BTN} onClick={() => act({ kind: 'task' })}>
                        <CheckSquare size={13} /> Add task
                      </button>
                    )}
                    {R.write && open && (
                      <button type="button" className={GHOST_BTN} title="Move stage" aria-label="Move stage" onClick={() => ws.open(stageSpec(ctx, deal.id, deal.stage_id, () => undefined))}>
                        <Columns3 size={13} />
                      </button>
                    )}
                    {R.assign && (
                      <button type="button" className={GHOST_BTN} title="Reassign" aria-label="Reassign" onClick={() => ws.open(assignSpec(ctx, 'deals_ajax.php', deal.id, () => undefined))}>
                        <UserPlus size={13} />
                      </button>
                    )}
                    {R.write && (
                      <button type="button" className={GHOST_BTN} title="Edit" aria-label="Edit" onClick={() => ws.open(dealFormSpec(ctx, deal, () => undefined))}>
                        <Pencil size={13} />
                      </button>
                    )}
                    {R.delete && (
                      <button type="button" className={`${GHOST_BTN} text-danger`} title="Delete" aria-label="Delete" onClick={() => ws.open(deleteDealSpec(ctx, deal.id, deal.ref, () => navigate(ROUTES.leadsDeals)))}>
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </Panel>
            <nav aria-label="Deal record sections" className="flex flex-wrap items-center gap-1 rounded-xl border border-border bg-surface-alt p-1.5">
              {TABS.map(([k, l]) => (
                <Link key={k} to={dealPath(id, k)} data-keep-visible aria-current={tab === k ? 'page' : undefined} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${tab === k ? 'bg-brand text-white' : 'text-brand hover:bg-surface-hover'}`}>
                  {l}
                </Link>
              ))}
            </nav>
            {tab === 'overview' && <Overview deal={deal} stages={stages} currency={ws.currency} />}
            {tab === 'timeline' && (
              <Feed
                ws={ws}
                items={items}
                title="Timeline"
                empty={<EmptyBox title="No activity yet">Log a call, note or meeting to start the timeline.</EmptyBox>}
                action={
                  R.write && (
                    <button type="button" className={GHOST_BTN} onClick={() => act({ kind: 'note', logged: true })}>
                      <Plus size={13} /> Log activity
                    </button>
                  )
                }
              />
            )}
            {tab === 'tasks' && (
              <Panel
                title={`Tasks (${openTasks.length} open)`}
                actions={
                  R.write && (
                    <button type="button" className={GHOST_BTN} onClick={() => act({ kind: 'task' })}>
                      <Plus size={13} /> Add task
                    </button>
                  )
                }
              >
                {openTasks.length ? openTasks.map((a) => <ActivityItem key={a.id} a={a} ws={ws} />) : <div className="py-2 text-sm text-text-muted">No open tasks.</div>}
                {doneTasks.length > 0 && (
                  <>
                    <h4 className="mt-3.5 text-xs font-semibold text-text-muted">COMPLETED</h4>
                    {doneTasks.map((a) => (
                      <ActivityItem key={a.id} a={a} ws={ws} />
                    ))}
                  </>
                )}
              </Panel>
            )}
            {tab === 'history' && (
              <Feed ws={ws} items={items.filter((a) => a.type === 'status' || a.type === 'system')} title="Stage & system history" empty={<div className="text-sm text-text-muted">No stage changes recorded yet.</div>} />
            )}
          </div>
        )}
      </QueryBox>
    </LeadsShell>
  )
}
