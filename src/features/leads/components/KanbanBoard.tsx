import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Flame, Phone } from 'lucide-react'
import { useKanban } from '../leads.data'
import { runQuiet } from '../leadsDialogs'
import { dealPath, fmtDate, leadPath, money } from '../leadsHelpers'
import type { KanbanCard } from '../leadsModels'
import type { LeadsWorkspace } from '../useLeadsWorkspace'
import { EmptyBox, OwnerInitials, QueryBox, ScoreBadge } from './LeadsUi'

// The board of leads-index.js (mountKanban): one column per lead status (mode 'status', moves with set_status) or per deal stage (mode
// 'stage', moves with set_stage); a card is dragged onto another column. Deals left 14+ days in a stage get an amber edge, 28+ a red one.
const ROTTING_DAYS = 14

function Card({ c, mode }: { c: KanbanCard; mode: 'status' | 'stage' }) {
  let rot = 0
  if (c.days_in_stage != null && c.status === 'open') rot = c.days_in_stage >= ROTTING_DAYS * 2 ? 2 : c.days_in_stage >= ROTTING_DAYS ? 1 : 0
  const edge = rot === 2 ? '#dc2626' : rot === 1 ? '#f59e0b' : undefined
  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', String(c.id))
        e.dataTransfer.effectAllowed = 'move'
      }}
      className="mb-2 cursor-grab rounded-lg border border-border bg-surface px-2.5 py-2"
      style={edge ? { borderLeft: `3px solid ${edge}` } : undefined}
    >
      <div className="flex items-start justify-between gap-1.5">
        <Link to={mode === 'stage' ? dealPath(c.id) : leadPath(c.id)} className="text-[13px] font-semibold text-brand hover:underline">
          {c.name || c.title}
        </Link>
        {c.score != null && <ScoreBadge score={c.score} />}
      </div>
      {c.company && <div className="mt-0.5 text-xs text-text-muted">{c.company}</div>}
      <div className="mt-1.5 flex items-center justify-between">
        <b className="inline-flex items-center gap-1 text-xs text-text">
          {money(c.value ?? c.amount)}
          {rot > 0 && (
            <span title={`${c.days_in_stage} days in this stage`}>
              <Flame size={10} color={edge} />
            </span>
          )}
        </b>
        <OwnerInitials name={c.owner} />
      </div>
      {c.date_contact && (
        <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-text-muted">
          <Phone size={9} /> {fmtDate(c.date_contact)}
        </div>
      )}
    </div>
  )
}

export function KanbanBoard({ ws, mode }: { ws: LeadsWorkspace; mode: 'status' | 'stage' }) {
  const file = mode === 'stage' ? 'deals_ajax.php' : 'leads_ajax.php'
  const board = useKanban(file)
  const [over, setOver] = useState<number | null>(null)
  const cols = board.data?.columns ?? []

  function drop(colId: number, id: number) {
    setOver(null)
    if (!id) return
    void runQuiet(ws.ctx, file, mode === 'stage' ? { action: 'set_stage', id, stage_id: colId } : { action: 'set_status', id, status_id: colId })
  }

  return (
    <QueryBox loading={board.isLoading} error={board.error} onRetry={() => void board.refetch()} what="the board">
      {cols.length === 0 ? (
        <EmptyBox title="No columns configured">Check the statuses/stages in Settings.</EmptyBox>
      ) : (
        <div className="flex items-start gap-3 overflow-x-auto pb-2.5">
          {cols.map((col) => (
            <div
              key={col.id}
              onDragOver={(e) => {
                e.preventDefault()
                setOver(col.id)
              }}
              onDragLeave={() => setOver((o) => (o === col.id ? null : o))}
              onDrop={(e) => {
                e.preventDefault()
                drop(col.id, Number(e.dataTransfer.getData('text/plain')))
              }}
              className="w-60 flex-none rounded-xl border border-border bg-surface-alt p-2"
              style={over === col.id ? { boxShadow: '0 0 0 2px #3b82f6 inset' } : undefined}
            >
              <div className="flex items-center justify-between px-1 pb-2" style={{ borderBottom: `2px solid ${col.color || '#94a3b8'}` }}>
                <b className="text-xs text-text">{col.label}</b>
                <span className="text-[11px] text-text-muted">{col.count}</span>
              </div>
              <div className="min-h-[60px] pt-2">
                {(col.leads ?? col.deals ?? []).map((c) => (
                  <Card key={c.id} c={c} mode={mode} />
                ))}
              </div>
              {!!col.sum && (
                <div className="border-t border-dashed border-border px-1 pt-1 text-[11px] text-text-muted">
                  {money(col.sum)}
                  {col.weighted_sum != null && col.weighted_sum !== col.sum && <span title="Probability-weighted value"> · w {money(col.weighted_sum)}</span>}
                  {!!col.rotting_count && (
                    <span className="text-danger" title="Deals rotting in this stage">
                      {' '}
                      · <Flame size={10} className="inline" /> {col.rotting_count}
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </QueryBox>
  )
}
