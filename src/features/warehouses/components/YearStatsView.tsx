import { useState } from 'react'
import { BarChart3 } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { LegacyErrorCard, LegacyLoadingCard } from '../../products/components/LegacyReportStates'
import { useYearStats } from '../yearStats.data'

const num = (n: number, dec = 3) => n.toLocaleString('en-US', { maximumFractionDigits: dec })

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="!h-auto !p-0">
      <h3 data-banner-keep className="border-b border-border px-4 py-3 text-sm font-semibold text-text!">{title}</h3>
      <div className="p-4">{children}</div>
    </Card>
  )
}

// The live Shipments / Receptions "Statistics" tab: a Year select (the server's year list), "Validated <things> per
// month — <year>" bars, "Months of <year>" (Month, count, Weight), "By year" (Year, count, Weight, Avg.) and the
// note under it. One view for both; the figures come from the stats JSON (yearStats.data.ts).
export function YearStatsView({ kind }: { kind: 'shipment' | 'reception' }) {
  const [year, setYear] = useState(String(new Date().getFullYear()))
  const { data, isLoading, error, refetch } = useYearStats(kind, year)
  const plural = kind === 'shipment' ? 'shipments' : 'receptions'
  const Plural = kind === 'shipment' ? 'Shipments' : 'Receptions'

  if (isLoading) return <LegacyLoadingCard label="Loading statistics…" />
  if (error || !data) return <LegacyErrorCard title="Couldn't load the statistics" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => void refetch()} />

  const max = Math.max(1, ...data.months.map((m) => m.nb))
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-end gap-2">
        <label htmlFor="sYear" className="text-xs text-text-muted">
          Year
        </label>
        <select id="sYear" value={data.years.includes(year) ? year : ''} onChange={(e) => setYear(e.target.value)} className="h-8 rounded-md border border-input-border bg-input-bg px-2 text-sm text-text">
          {!data.years.includes(year) && <option value="" />}
          {data.years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Panel title={`Validated ${plural} per month — ${year}`}>
            <div className="flex h-40 items-end gap-1.5" role="img" aria-label={`${Plural} per month`}>
              {data.months.map((m) => (
                <div key={m.period} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${m.period}: ${m.nb}`}>
                  <span className="w-full min-h-[2px] rounded-t bg-brand" style={{ height: `${Math.round((100 * m.nb) / max)}%` }} />
                  <em className="text-[11px] not-italic text-text-muted">{m.label}</em>
                </div>
              ))}
            </div>
          </Panel>
          <Panel title={`Months of ${year}`}>
            <table data-no-autopage className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-text-muted">
                  <th className="py-1.5">Month</th>
                  <th className="py-1.5 text-right">{Plural}</th>
                  <th className="py-1.5 text-right">Weight</th>
                </tr>
              </thead>
              <tbody>
                {data.months.map((m) => (
                  <tr key={m.period} className="border-b border-border last:border-0">
                    <td className="py-1.5 text-text!">{m.label}</td>
                    <td className="py-1.5 text-right">{num(m.nb, 0)}</td>
                    <td className="py-1.5 text-right">{num(m.weight)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        </div>
        <div className="space-y-3">
          <Panel title="By year">
            {data.byYear.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-4 text-sm text-text-muted" role="status">
                <BarChart3 size={22} />
                No validated {plural} yet.
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-text-muted">
                    <th className="py-1.5">Year</th>
                    <th className="py-1.5 text-right">{Plural}</th>
                    <th className="py-1.5 text-right">Weight</th>
                    <th className="py-1.5 text-right">Avg.</th>
                  </tr>
                </thead>
                <tbody>
                  {data.byYear.map((y) => (
                    <tr key={y.year} className="border-b border-border last:border-0">
                      <td className="py-1.5">
                        <button type="button" onClick={() => setYear(y.year)} className="text-brand hover:underline">
                          {y.year}
                        </button>
                      </td>
                      <td className="py-1.5 text-right">{num(y.nb, 0)}</td>
                      <td className="py-1.5 text-right">{num(y.weight)}</td>
                      <td className="py-1.5 text-right">{num(y.average)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
          <p className="text-xs text-text-muted">
            Counts validated and closed {plural} (drafts and cancelled excluded). {Plural} carry no amount; the legacy "amount" chart was weight.
          </p>
        </div>
      </div>
    </div>
  )
}
