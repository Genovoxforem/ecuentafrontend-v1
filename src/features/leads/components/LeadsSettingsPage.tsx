import { useEffect, useState, type ReactNode } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { Check, Loader2, Pencil, Plus, Save, Trash2 } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { inputClasses } from '../../../shared/components/forms/FormField'
import { GHOST_BTN, PRIMARY_BTN, TD, TDR, TH, THR } from '../../fixedAsset/assetUiHelpers'
import { useGeneralSettings, useScoringWeights, useSettingsDict } from '../leads.data'
import { DICT_META, deleteDictRowSpec, dictHasColor, dictRowSpec, runQuiet, type DictMeta } from '../leadsDialogs'
import { useLeadsWorkspace, type LeadsWorkspace } from '../useLeadsWorkspace'
import { LeadsShell, Panel, QueryBox } from './LeadsUi'

// #settings[/tab] of leads/index.php (leads-settings.js) over settings_ajax.php: General (action=general / save_general), the six
// dictionaries (action=dict&kind= / save_row / delete_row) and the scoring weights (action=weights / save_weights).

const TABS: Array<[string, string]> = [
  ['general', 'General'],
  ['statuses', 'Lead statuses'],
  ['sources', 'Sources'],
  ['campaigns', 'Campaigns'],
  ['industries', 'Industries'],
  ['activitytypes', 'Activity types'],
  ['stages', 'Deal stages'],
  ['scoring', 'Scoring'],
]

const settingsPath = (tab: string) => (tab === 'general' ? ROUTES.leadsSettings : ROUTES.leadsSettingsTab.replace(':tab', tab))

function SaveButton({ busy, onClick, children }: { busy: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className={PRIMARY_BTN} disabled={busy} onClick={onClick}>
      {busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} {children}
    </button>
  )
}

function GeneralTab({ ws }: { ws: LeadsWorkspace }) {
  const q = useGeneralSettings()
  const [vals, setVals] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (q.data) setVals({ ...q.data.settings })
  }, [q.data])
  const fields: Array<{ k: string; t: string; opts: Array<[string, string]> }> = [
    {
      k: 'LEADS_MEETING_OVERLAP',
      t: 'When a call or meeting overlaps another',
      opts: [
        ['warn', 'Warn and let the user decide'],
        ['block', 'Block the booking'],
        ['allow', 'Allow without warning'],
      ],
    },
    {
      k: 'LEADS_REMINDER_DEFAULT',
      t: 'Default reminder',
      opts: [
        ['', 'No reminder'],
        ['0', 'At start time'],
        ['15', '15 min before'],
        ['30', '30 min before'],
        ['60', '1 hour before'],
        ['1440', '1 day before'],
      ],
    },
    { k: 'LEADS_DEFAULT_STATUS', t: 'Status for new leads (manual, import, API)', opts: (q.data?.statuses ?? []).map((s): [string, string] => [s.code, s.label]) },
  ]
  async function save() {
    setBusy(true)
    const body: Record<string, unknown> = { action: 'save_general' }
    // a select whose stored value is not among its choices submits its first choice, as the classic <select> does
    for (const f of fields) body[f.k] = f.opts.some(([v]) => v === (vals[f.k] ?? '')) ? (vals[f.k] ?? '') : (f.opts[0]?.[0] ?? '')
    await runQuiet(ws.ctx, 'settings_ajax.php', body)
    setBusy(false)
  }
  return (
    <QueryBox loading={q.isLoading} error={q.error} onRetry={() => void q.refetch()} what="the settings">
      <Panel title="Scheduling and lifecycle" className="max-w-3xl">
        <p className="mb-2.5 text-[12.5px] text-text-muted">Applies to every user of this company.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {fields.map((f) => (
            <label key={f.k} className="flex flex-col gap-1 text-sm text-text">
              {f.t}
              <select className={inputClasses} value={vals[f.k] ?? ''} onChange={(e) => setVals((v) => ({ ...v, [f.k]: e.target.value }))}>
                {f.opts.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <div className="mt-2.5">
          <SaveButton busy={busy} onClick={() => void save()}>
            Save settings
          </SaveButton>
        </div>
      </Panel>
    </QueryBox>
  )
}

function DictTab({ ws, meta }: { ws: LeadsWorkspace; meta: DictMeta }) {
  const q = useSettingsDict(meta.kind)
  const rows = q.data ?? []
  const color = dictHasColor(meta.kind)
  const done = () => undefined
  return (
    <QueryBox loading={q.isLoading} error={q.error} onRetry={() => void q.refetch()} what={meta.label.toLowerCase()}>
      <Panel
        title={meta.label}
        actions={
          <button type="button" className={PRIMARY_BTN} onClick={() => ws.open(dictRowSpec(ws.ctx, meta, null, rows.length, done))}>
            <Plus size={14} /> Add
          </button>
        }
      >
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th className={`${THR} w-[50px]`}>Pos</th>
                  {color && <th className={`${TH} w-[60px]`}>Color</th>}
                  <th className={TH}>Label</th>
                  <th className={TH}>Code</th>
                  {meta.kind === 'stage' && <th className={THR}>Prob %</th>}
                  {meta.flags.map((f) => (
                    <th key={f.key} className={TH}>
                      {f.label.split(' ')[0]}
                    </th>
                  ))}
                  <th className={TH}>Active</th>
                  <th className="w-[90px]" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-border">
                    <td className={TDR}>{r.position}</td>
                    {color && (
                      <td className={TD}>
                        <span className="inline-block h-3.5 w-[22px] rounded-sm" style={{ background: r.color || '#94a3b8' }} />
                      </td>
                    )}
                    <td className={TD}>
                      <b>{r.label}</b> {r.kind && <span className="text-[11px] text-text-muted">({r.kind})</span>}
                    </td>
                    <td className={`${TD} text-text-muted normal-case`}>{r.code || '-'}</td>
                    {meta.kind === 'stage' && <td className={TDR}>{r.probability || 0}%</td>}
                    {meta.flags.map((f) => (
                      <td key={f.key} className={TD}>
                        {(r as unknown as Record<string, unknown>)[f.key] ? <Check size={14} color="#16a34a" /> : <span className="text-text-faint">-</span>}
                      </td>
                    ))}
                    <td className={TD}>
                      <span className={`rounded-full px-2 py-0.5 text-xs ${r.active ? 'bg-success-bg text-success-fg' : 'bg-surface-hover text-text-muted'}`}>{r.active ? 'active' : 'inactive'}</span>
                    </td>
                    <td className={`${TDR} whitespace-nowrap`}>
                      <span className="inline-flex gap-1">
                        <button type="button" className={GHOST_BTN} aria-label="Edit" onClick={() => ws.open(dictRowSpec(ws.ctx, meta, r, rows.length, done))}>
                          <Pencil size={13} />
                        </button>
                        <button type="button" className={`${GHOST_BTN} text-danger`} aria-label="Delete" onClick={() => ws.open(deleteDictRowSpec(ws.ctx, meta, r.id, done))}>
                          <Trash2 size={13} />
                        </button>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
      </Panel>
    </QueryBox>
  )
}

const WEIGHT_LABELS: Array<[string, string]> = [
  ['email', 'Has email'],
  ['phone', 'Has phone'],
  ['company', 'Has company name'],
  ['v1', 'Value reaches level 1'],
  ['v1_at', 'Level 1 threshold (amount)'],
  ['v2', 'Value reaches level 2'],
  ['v2_at', 'Level 2 threshold (amount)'],
  ['activity', 'Per logged activity'],
  ['actcap', 'Activity bonus cap'],
  ['contacted', 'Reached Contacted status'],
  ['qualified', 'Reached Qualified status'],
]

function ScoringTab({ ws }: { ws: LeadsWorkspace }) {
  const q = useScoringWeights()
  const [vals, setVals] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (q.data) setVals(Object.fromEntries(Object.entries(q.data).map(([k, v]) => [k, String(v ?? '')])))
  }, [q.data])
  async function save() {
    setBusy(true)
    const body: Record<string, unknown> = { action: 'save_weights' }
    for (const [k] of WEIGHT_LABELS) body[k] = vals[k] ?? ''
    await runQuiet(ws.ctx, 'settings_ajax.php', body)
    setBusy(false)
  }
  return (
    <QueryBox loading={q.isLoading} error={q.error} onRetry={() => void q.refetch()} what="the scoring weights">
      <Panel title="Transparent scoring weights" className="max-w-2xl">
        <p className="mb-3 text-xs text-text-muted">HubSpot-style additive scoring: every rule that applies adds its points. Leads re-score automatically on edit, status change and new activity.</p>
        <table className="w-full">
          <thead>
            <tr>
              <th className={TH}>Rule</th>
              <th className={`${THR} w-[110px]`}>Points / value</th>
            </tr>
          </thead>
          <tbody>
            {WEIGHT_LABELS.map(([k, label]) => (
              <tr key={k} className="border-t border-border">
                <td className={TD}>{label}</td>
                <td className={TDR}>
                  <input type="number" step="any" aria-label={label} className={`${inputClasses} !w-[90px] text-right`} value={vals[k] ?? ''} onChange={(e) => setVals((v) => ({ ...v, [k]: e.target.value }))} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-3 text-right">
          <SaveButton busy={busy} onClick={() => void save()}>
            Save weights
          </SaveButton>
        </div>
      </Panel>
    </QueryBox>
  )
}

export function LeadsSettingsPage() {
  const ws = useLeadsWorkspace()
  const { tab: raw } = useParams()
  const tab = TABS.some(([k]) => k === raw) ? (raw as string) : 'general'
  return (
    <LeadsShell ws={ws} active="settings">
      <div className="space-y-3">
        <nav aria-label="Lead settings" className="flex flex-wrap items-center gap-1 rounded-xl border border-border bg-surface-alt p-1.5">
          {TABS.map(([k, label]) => (
            <Link key={k} to={settingsPath(k)} data-keep-visible aria-current={tab === k ? 'page' : undefined} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${tab === k ? 'bg-brand text-white' : 'text-brand hover:bg-surface-hover'}`}>
              {label}
            </Link>
          ))}
        </nav>
        {ws.ctx.cfg && !ws.rights.settings ? (
          // the classic router sends a user without the settings right to the dashboard
          <Navigate to={ROUTES.leadsDashboard} replace />
        ) : tab === 'general' ? (
          <GeneralTab ws={ws} />
        ) : tab === 'scoring' ? (
          <ScoringTab ws={ws} />
        ) : (
          <DictTab key={tab} ws={ws} meta={DICT_META[tab]} />
        )}
      </div>
    </LeadsShell>
  )
}
