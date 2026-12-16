import type { ComponentType, ReactNode } from 'react'
import { Bar, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { LegacyErrorCard, LegacyLoadingCard } from '../../products/components/LegacyReportStates'
import { useAssetDashboard, type AssetBreakdownRow } from '../assetDashboard.data'
import { useAssetOptions } from '../assetList.data'
import { int, money } from '../assetModels'
import { TD, TDR, TH, THR } from '../assetUiHelpers'
import { AssetKpi, AssetSubNav, Cur, PageHeading } from './AssetUi'
import { fontPx } from '../../../shared/fontScale'

// The asset dashboard (classic asset/index.php#/dashboard, asset/js/dashboard.js) from asset/fapi/dashboard.php: six KPI tiles, "Portfolio by
// year" and "Cost share by type" charts, "Value by year" with its total row, "By type" / "By group" breakdowns and "Recent depreciation runs".
// Titles, columns and notes as the classic script writes them.

const PALETTE = ['#397db9', '#5aa469', '#d98f4e', '#8e6bbf', '#4ea8b8', '#c2557a', '#7a8b99']

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="!h-auto !p-0">
      <p className="px-4 pt-3.5 text-sm font-semibold uppercase tracking-wide text-text-faint">{title}</p>
      {children}
    </Card>
  )
}

function Nothing() {
  return <p className="px-4 py-8 text-center text-sm font-semibold text-text!">Nothing to show</p>
}

function PctBar({ pct }: { pct: number }) {
  const w = Math.min(100, Math.max(0, pct))
  return (
    <div className="flex min-w-[110px] items-center gap-2">
      <div className="h-1.5 flex-1 overflow-hidden rounded bg-surface-hover">
        <div className="h-full rounded bg-brand" style={{ width: `${w}%` }} />
      </div>
      <span className="font-mono text-sm">{pct.toFixed(0)}%</span>
    </div>
  )
}

function Breakdown({ rows, currency }: { rows: AssetBreakdownRow[]; currency?: string }) {
  if (!rows.length) return <Nothing />
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border">
            <th className={TH}>Name</th>
            <th className={THR}>Assets</th>
            <th className={THR}>Cost</th>
            <th className={THR}>Accumulated</th>
            <th className={THR}>NBV</th>
            <th className={TH}>Depreciated</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-border last:border-0">
              <td className={TD}>{r.label}</td>
              <td className={TDR}>{int(r.count)}</td>
              <td className={TDR}>
                <Cur value={r.cost} currency={currency} />
              </td>
              <td className={TDR}>
                <Cur value={r.accumulated} currency={currency} />
              </td>
              <td className={TDR}>
                <Cur value={r.nbv} currency={currency} />
              </td>
              <td className={TD}>
                <PctBar pct={Number(r.pct) || 0} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const short = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(0)}k` : String(v))

export function AssetDashboardPage({ icon }: { icon: ComponentType<{ size?: number; className?: string }> }) {
  const q = useAssetDashboard()
  const currency = useAssetOptions().data?.currency
  const d = q.data

  return (
    <div className="space-y-4">
      <PageHeading icon={icon} title="Dashboard">
        Assets at a glance: values, depreciation and insurance.
      </PageHeading>
      <AssetSubNav group="main" active="dashboard" />

      {q.isLoading && <LegacyLoadingCard label="Loading the asset dashboard…" />}
      {q.isError && <LegacyErrorCard title="Couldn't load the asset dashboard" message={q.error instanceof Error ? q.error.message : 'Unknown error.'} onRetry={() => q.refetch()} />}

      {d && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
            <AssetKpi
              label="Assets"
              value={int(d.totals.count)}
              note={`${int(d.lifecycle.in_service)} in service · ${int(d.lifecycle.draft)} draft · ${int(d.lifecycle.disposed)} disposed`}
            />
            <AssetKpi label="Gross cost" value={<Cur value={d.totals.cost} currency={currency} />} note="acquisition value" />
            <AssetKpi label="Accumulated depreciation" value={<Cur value={d.totals.accumulated} currency={currency} />} note={<>opening <Cur value={d.totals.opening} currency={currency} /> + posted runs</>} />
            <AssetKpi label="Net book value" value={<Cur value={d.totals.nbv} currency={currency} />} note={<>residual <Cur value={d.totals.residual} currency={currency} /></>} />
            <AssetKpi
              label="Insurance cover"
              value={<Cur value={d.insurance.covered} currency={currency} />}
              note={`${int(d.insurance.policies)} policies · ${int(d.insurance.expiring)} expiring · ${int(d.insurance.uninsured)} uninsured`}
            />
            <AssetKpi label="Disposals" value={int(d.disposals.count)} note={<><Cur value={d.disposals.proceeds} currency={currency} /> proceeds · {int(d.disposals.this_year)} this year</>} />
          </div>

          {(d.by_year.length > 0 || d.by_type.length > 0) && (
            <div className="grid gap-4 lg:grid-cols-2">
              <Section title="Portfolio by year">
                <div className="h-[150px] px-4 pb-3 pt-1.5" role="img" aria-label="Cost, depreciation and cumulative depreciation by year">
                  {d.by_year.length > 0 && (
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={d.by_year.map((r) => ({ ...r, year: String(r.year) }))}>
                        <CartesianGrid vertical={false} stroke="rgba(138,151,165,.18)" />
                        <XAxis dataKey="year" tick={{ fontSize: fontPx('sm') }} />
                        <YAxis tickFormatter={short} tick={{ fontSize: fontPx('sm') }} width={44} />
                        <Tooltip formatter={(v) => money(Number(v))} />
                        <Legend itemSorter={null} iconSize={10} wrapperStyle={{ fontSize: fontPx('sm') }} />
                        <Bar dataKey="additions" name="Additions" fill="#397db9" radius={3} maxBarSize={26} />
                        <Bar dataKey="depreciation" name="Depreciation" fill="#d98f4e" radius={3} maxBarSize={26} />
                        <Line dataKey="accumulated" name="Cum. depreciation" stroke="#8a97a5" dot={{ r: 2.5 }} />
                      </ComposedChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </Section>
              <Section title="Cost share by type">
                <div className="h-[150px] px-4 pb-3 pt-1.5" role="img" aria-label="Asset cost share by type">
                  {d.by_type.length > 0 && (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={d.by_type} dataKey="cost" nameKey="label" innerRadius="58%" outerRadius="95%" stroke="none">
                          {d.by_type.map((r, i) => (
                            <Cell key={r.id} fill={PALETTE[i % PALETTE.length]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(v) => money(Number(v))} />
                        <Legend itemSorter={null} layout="vertical" align="right" verticalAlign="middle" iconSize={10} wrapperStyle={{ fontSize: fontPx('sm') }} />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </Section>
            </div>
          )}

          <Section title="Value by year">
            {d.by_year.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className={TH}>Year</th>
                      <th className={THR}>Acquired</th>
                      <th className={THR}>Additions</th>
                      <th className={THR}>Depreciation</th>
                      <th className={THR}>Planned</th>
                      <th className={THR}>Cum. depreciation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.by_year.map((r) => (
                      <tr key={r.year} className="border-b border-border">
                        <td className={`${TD} font-mono`}>{r.year}</td>
                        <td className={TDR}>{int(r.acquired)}</td>
                        <td className={TDR}>
                          <Cur value={r.additions} currency={currency} />
                        </td>
                        <td className={TDR}>
                          <Cur value={r.depreciation} currency={currency} />
                        </td>
                        <td className={TDR}>
                          <Cur value={r.planned} currency={currency} />
                        </td>
                        <td className={TDR}>
                          <Cur value={r.accumulated} currency={currency} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="font-semibold">
                      <td className={TD} />
                      <td className={TDR}>{int(d.by_year.reduce((s, r) => s + r.acquired, 0))}</td>
                      <td className={TDR}>
                        <Cur value={d.by_year.reduce((s, r) => s + r.additions, 0)} currency={currency} />
                      </td>
                      <td className={TDR}>
                        <Cur value={d.by_year.reduce((s, r) => s + r.depreciation, 0)} currency={currency} />
                      </td>
                      <td className={TDR}>
                        <Cur value={d.by_year.reduce((s, r) => s + r.planned, 0)} currency={currency} />
                      </td>
                      <td className={TD} />
                    </tr>
                  </tfoot>
                </table>
              </div>
            ) : (
              <Nothing />
            )}
          </Section>

          <div className="grid gap-4 lg:grid-cols-2">
            <Section title="By type">
              <Breakdown rows={d.by_type} currency={currency} />
            </Section>
            <Section title="By group">
              <Breakdown rows={d.by_group} currency={currency} />
            </Section>
          </div>

          <Section title="Recent depreciation runs">
            {d.runs.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className={TH}>Period</th>
                      <th className={THR}>Assets</th>
                      <th className={THR}>Amount</th>
                      <th className={TH}>Posted</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.runs.map((r) => (
                      <tr key={r.period} className="border-b border-border last:border-0">
                        <td className={`${TD} font-mono`}>{r.period}</td>
                        <td className={TDR}>{int(r.assets)}</td>
                        <td className={TDR}>
                          <Cur value={r.amount} currency={currency} />
                        </td>
                        <td className={`${TD} text-text-muted`}>{(r.posted ?? '').slice(0, 10)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Nothing />
            )}
          </Section>
        </>
      )}
    </div>
  )
}
