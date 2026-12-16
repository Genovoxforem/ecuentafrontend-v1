import { useState } from 'react'
import { inputClasses } from '../../../shared/components/forms/FormField'
import { AssetKpi, Segmented } from '../../fixedAsset/components/AssetUi'
import { useDebounced } from '../../fixedAsset/assetUiHelpers'
import { useActivityQueue, type QueueFilter } from '../leads.data'
import { int } from '../leadsHelpers'
import { useLeadsWorkspace } from '../useLeadsWorkspace'
import { ActivityItem, EmptyBox, LeadsShell, QueryBox } from './LeadsUi'
import { SELECT_CLS } from './ListParts'

// #activities of leads/index.php (leads-followups.js): the sales work queue across leads and deals from activities_ajax.php?action=queue,
// by scope (Overdue / Today / Upcoming / All open / Completed / Cancelled / Everything), type, owner and text.

const SCOPES: Array<[string, string]> = [
  ['overdue', 'Overdue'],
  ['today', 'Today'],
  ['upcoming', 'Upcoming'],
  ['open', 'All open'],
  ['done', 'Completed'],
  ['cancelled', 'Cancelled'],
  ['all', 'Everything'],
]

const KINDS: Array<[string, string]> = [
  ['', 'All types'],
  ['call', 'Calls'],
  ['meeting', 'Meetings'],
  ['task', 'Tasks'],
  ['email', 'Emails'],
  ['whatsapp', 'WhatsApp'],
  ['note', 'Notes'],
]

export function ActivitiesPage() {
  const ws = useLeadsWorkspace()
  const [f, setF] = useState<QueueFilter>({ scope: 'overdue', kind: '', owner: 'me', q: '' })
  const q = useDebounced(f.q, 350)
  const queue = useActivityQueue({ ...f, q })
  const c = queue.data?.counts
  const items = queue.data?.items ?? []
  const users: Array<[string, string]> = [['me', 'My activities'], ['all', 'Everyone'], ...(ws.ctx.meta?.users ?? []).map((u): [string, string] => [String(u.id), u.name])]

  return (
    <LeadsShell ws={ws} active="activities">
      <div className="space-y-3">
        {c && (
          <div className="grid gap-3 sm:grid-cols-3">
            <AssetKpi label="Overdue" value={int(c.overdue)} note="my open activities past due" tone={c.overdue ? 'bad' : 'ok'} />
            <AssetKpi label="Today" value={int(c.today)} note="due or starting today" />
            <AssetKpi label="Upcoming" value={int(c.upcoming)} note="scheduled from now on" />
          </div>
        )}
        <div className="rounded-xl border border-border bg-surface p-3">
          <div className="mb-2.5 flex flex-wrap items-center gap-2">
            <Segmented label="Which activities" options={SCOPES} value={f.scope} onChange={(v) => setF((x) => ({ ...x, scope: v }))} />
            <span className="flex-1" />
            <select aria-label="Type" className={SELECT_CLS} value={f.kind} onChange={(e) => setF((x) => ({ ...x, kind: e.target.value }))}>
              {KINDS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            <select aria-label="Owner" className={SELECT_CLS} value={f.owner} onChange={(e) => setF((x) => ({ ...x, owner: e.target.value }))}>
              {users.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            <input aria-label="Search" className={`${inputClasses} !w-56`} placeholder="Search subject, lead, company…" value={f.q} onChange={(e) => setF((x) => ({ ...x, q: e.target.value }))} />
          </div>
          <div aria-live="polite">
            <QueryBox loading={queue.isLoading} error={queue.error} onRetry={() => void queue.refetch()} what="activities">
              {items.length ? (
                items.map((a) => <ActivityItem key={a.id} a={a} ws={ws} showOrigin />)
              ) : (
                <EmptyBox title={f.scope === 'overdue' ? 'Nothing overdue' : 'No activities'}>Change the filters, or schedule calls and meetings from a lead.</EmptyBox>
              )}
            </QueryBox>
          </div>
        </div>
      </div>
    </LeadsShell>
  )
}
