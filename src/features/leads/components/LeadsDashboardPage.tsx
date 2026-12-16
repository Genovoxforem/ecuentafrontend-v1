import { AssetKpi } from '../../fixedAsset/components/AssetUi'
import { TD, TDR, TH, THR } from '../../fixedAsset/assetUiHelpers'
import { useLeadStats } from '../leads.data'
import { int, money } from '../leadsHelpers'
import { useLeadsWorkspace } from '../useLeadsWorkspace'
import { ColorBadge, LeadsShell, Panel, QueryBox } from './LeadsUi'

// #dashboard of leads/index.php (renderDashboard in leads-index.js): seven KPI tiles and five panels from leads_ajax.php?action=stats.
export function LeadsDashboardPage() {
  const ws = useLeadsWorkspace()
  const stats = useLeadStats()
  const j = stats.data
  const cur = ws.currency
  const max = Math.max(1, ...(j?.by_status ?? []).map((x) => x.count))
  const fmax = Math.max(1, ...(j?.forecast ?? []).map((f) => f.sum))
  const sources = (j?.by_source ?? []).filter((s) => s.count > 0)

  return (
    <LeadsShell ws={ws} active="dashboard">
      <QueryBox loading={stats.isLoading} error={stats.error} onRetry={() => void stats.refetch()} what="the dashboard">
        {j && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7">
              <AssetKpi label="Leads" value={int(j.total_leads)} note={`${int(j.converted)} converted`} />
              <AssetKpi label="Unassigned" value={int(j.unassigned)} note="leads without an owner" tone={j.unassigned ? 'bad' : 'ok'} />
              <AssetKpi label="Conversion rate" value={`${j.conversion_rate || 0}%`} note="leads converted to deals" tone={j.conversion_rate >= 20 ? 'ok' : undefined} />
              <AssetKpi label="Open pipeline" value={`${money(j.pipeline_value)} ${cur}`} note={`${int(j.open_deals)} open deals`} tone="ok" />
              <AssetKpi label="Weighted pipeline" value={`${money(j.weighted_pipeline)} ${cur}`} note="probability-adjusted forecast" />
              <AssetKpi label="Won" value={`${money(j.won_value)} ${cur}`} note={`${int(j.won_deals)} deals won`} />
              <AssetKpi label="Follow-ups" value={int(j.open_tasks)} note={`${j.overdue || 0} overdue`} tone={j.overdue ? 'bad' : 'ok'} />
            </div>
            <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-4">
              <Panel title="Lead funnel">
                {j.by_status.length ? (
                  <div className="space-y-1.5">
                    {j.by_status.map((s) => (
                      <div key={s.id} className="flex items-center gap-2.5">
                        <span className="w-28 text-xs text-text">{s.label}</span>
                        <div className="h-[18px] flex-1 overflow-hidden rounded-md bg-surface-hover">
                          <div className="h-full" style={{ width: `${Math.round((100 * s.count) / max)}%`, background: s.color || '#94a3b8' }} />
                        </div>
                        <b className="w-9 text-right text-xs text-text">{s.count}</b>
                      </div>
                    ))}
                  </div>
                ) : (
                  <span className="text-sm text-text-muted">No leads yet</span>
                )}
              </Panel>
              <Panel title="Deal pipeline value by stage">
                <table className="w-full">
                  <thead>
                    <tr>
                      <th className={TH}>Stage</th>
                      <th className={THR}>Deals</th>
                      <th className={THR}>Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {j.by_stage.map((s) => (
                      <tr key={s.id} className="border-t border-border">
                        <td className={TD}>
                          <ColorBadge color={s.color} label={s.label} />
                        </td>
                        <td className={TDR}>{s.count}</td>
                        <td className={TDR}>{money(s.sum)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Panel>
              <Panel
                title={
                  <>
                    Forecast — weighted by close month <span className="font-normal text-text-muted">(light bar = raw)</span>
                  </>
                }
              >
                {j.forecast.length ? (
                  <div className="space-y-1.5">
                    {j.forecast.map((f) => (
                      <div key={f.month} className="flex items-center gap-2 text-xs">
                        <span className="w-14 text-text-muted">{f.month}</span>
                        <div className="relative h-4 flex-1 overflow-hidden rounded bg-surface-hover">
                          <div className="absolute inset-y-0 left-0 bg-[#3b82f655]" style={{ width: `${Math.round((100 * f.sum) / fmax)}%` }} />
                          <div className="absolute inset-y-0 left-0 bg-[#3b82f6]" style={{ width: `${Math.round((100 * f.weighted) / fmax)}%` }} />
                        </div>
                        <b className="w-20 text-right text-text">{money(f.weighted)}</b>
                      </div>
                    ))}
                  </div>
                ) : (
                  <span className="text-sm text-text-muted">No open deals with expected close dates.</span>
                )}
              </Panel>
              <Panel title="Team leaderboard">
                {j.leaderboard.length ? (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr>
                          <th className={TH}>#</th>
                          <th className={TH}>Owner</th>
                          <th className={THR}>Open</th>
                          <th className={THR}>Open value</th>
                          <th className={THR}>Won</th>
                          <th className={THR}>Won value</th>
                          <th className={THR}>Win rate</th>
                        </tr>
                      </thead>
                      <tbody>
                        {j.leaderboard.map((u, i) => (
                          <tr key={u.user} className="border-t border-border">
                            <td className={TD}>{i + 1}</td>
                            <td className={TD}>
                              <b>{u.user}</b>
                            </td>
                            <td className={TDR}>{u.open}</td>
                            <td className={TDR}>{money(u.open_value)}</td>
                            <td className={TDR}>{u.won}</td>
                            <td className={TDR}>{money(u.won_value)}</td>
                            <td className={TDR}>{u.win_rate}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <span className="text-sm text-text-muted">No deal owners yet.</span>
                )}
              </Panel>
              <Panel title="Conversion by source">
                {sources.length ? (
                  <table className="w-full">
                    <thead>
                      <tr>
                        <th className={TH}>Source</th>
                        <th className={THR}>Leads</th>
                        <th className={THR}>Converted</th>
                        <th className={THR}>Rate</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sources.map((s) => (
                        <tr key={s.id} className="border-t border-border">
                          <td className={TD}>{s.label}</td>
                          <td className={TDR}>{s.count}</td>
                          <td className={TDR}>{s.converted}</td>
                          <td className={TDR}>{s.rate}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <span className="text-sm text-text-muted">No leads with sources yet.</span>
                )}
              </Panel>
            </div>
          </div>
        )}
      </QueryBox>
    </LeadsShell>
  )
}
