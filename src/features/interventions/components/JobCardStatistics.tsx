import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ListKpiCard, ListKpiRow } from '../../../shared/components/ListKpiCard'
import { Box, Empty } from '../../../shared/components/dashboard/PanelKit'
import { LegacyErrorCard, LegacyLoadingCard } from '../../products/components/LegacyReportStates'
import { ROUTES } from '../../../routes'
import { useJobCards } from '../jobCardList.queries'
import { useJobCardFormOptions } from '../jobCard.queries'
import { byMonth, byYear, hoursText, statusClasses, summarize, topBy } from '../jobCardDesk.data'
import { JobCardTabs } from './JobCardTabs'

const CONTROL = 'rounded-md border border-input-border bg-input-bg px-3 py-1.5 text-sm text-text'
const TH = 'py-1 text-xs uppercase text-text-muted'

function Months({ data, series }: { data: Array<Record<string, string | number>>; series: Array<{ key: string; name: string; color: string }> }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.3} vertical={false} />
        <XAxis dataKey="label" tick={{ fontSize: 12 }} />
        <YAxis allowDecimals={false} tick={{ fontSize: 12 }} width={32} />
        <Tooltip />
        <Legend itemSorter={null} />
        {series.map((s) => (
          <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  )
}

// The live #stats tab, worked out from the job card list (dated by creation).
export function JobCardStatistics() {
  const { data: rows, isLoading, isError, error, refetch } = useJobCards()
  const { data: options } = useJobCardFormOptions()
  const thisYear = new Date().getFullYear()
  const [year, setYear] = useState(thisYear)
  const [userId, setUserId] = useState('')

  const own = (rows ?? []).filter((r) => !userId || String(r.allottedToId) === userId)
  const months = byMonth(own, year)
  const before = byMonth(own, year - 1)
  const total = months.reduce((a, m) => a + m.count, 0)
  const previous = before.reduce((a, m) => a + m.count, 0)
  const hours = months.reduce((a, m) => a + m.hours, 0)
  const all = summarize(own)
  const years = byYear(own)
  const technicians = topBy(own, (r) => r.allottedTo)

  return (
    <div className="space-y-4">
      <JobCardTabs view="stats" />
      <div className="flex flex-wrap gap-2">
        <select aria-label="Year" value={year} onChange={(e) => setYear(Number(e.target.value))} className={CONTROL}>
          {Array.from({ length: 10 }, (_, i) => thisYear - i).map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        <select aria-label="Technician" value={userId} onChange={(e) => setUserId(e.target.value)} className={CONTROL}>
          <option value="">All technicians</option>
          {(options?.users ?? []).map((u) => (
            <option key={u.value} value={u.value}>
              {u.label}
            </option>
          ))}
        </select>
      </div>
      {isLoading && <LegacyLoadingCard label="Loading job cards…" />}
      {isError && <LegacyErrorCard title="Couldn't load job cards" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />}
      {rows && (
        <>
          <ListKpiRow count={4}>
            <ListKpiCard label={`Job cards ${year}`} value={String(total)} caption={previous ? `${total >= previous ? '+' : ''}${Math.round(((total - previous) / previous) * 100)}% vs ${year - 1}` : ''} />
            <ListKpiCard label={`Hours ${year}`} value={String(Math.round(hours))} caption="" />
            <ListKpiCard label="Avg hours / card" value={total ? (hours / total).toFixed(1) : '0'} caption="" />
            <ListKpiCard label="All time" value={String(all.total)} caption={`${hoursText(all.seconds)} logged`} />
          </ListKpiRow>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Box title="Number of job cards by month">
              <Months
                data={months.map((m, i) => ({ label: m.label, now: m.count, before: before[i].count }))}
                series={[
                  { key: 'now', name: String(year), color: '#3b5bdb' },
                  { key: 'before', name: String(year - 1), color: '#adb5bd' },
                ]}
              />
            </Box>
            <Box title="Hours by month">
              <Months data={months} series={[{ key: 'hours', name: 'Hours', color: '#12805c' }]} />
            </Box>
            <Box title="By year">
              {years.length === 0 ? (
                <Empty>No data yet.</Empty>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left">
                      <th className={TH}>Year</th>
                      <th className={`${TH} text-right`}>Job cards</th>
                      <th className={`${TH} text-right`}>%</th>
                      <th className={`${TH} text-right`}>Hours</th>
                      <th className={`${TH} text-right`}>Avg h</th>
                    </tr>
                  </thead>
                  <tbody>
                    {years.map((y, i) => {
                      const prev = years[i + 1]
                      return (
                        <tr key={y.year} className="border-t border-border">
                          <td className="py-1.5">
                            <button type="button" onClick={() => setYear(y.year)} className="text-brand hover:underline">
                              {y.year}
                            </button>
                          </td>
                          <td className="py-1.5 text-right tabular-nums">{y.count}</td>
                          <td className="py-1.5 text-right tabular-nums">{prev?.count ? `${Math.round(((y.count - prev.count) / prev.count) * 100)}%` : ''}</td>
                          <td className="py-1.5 text-right tabular-nums">{hoursText(y.seconds)}</td>
                          <td className="py-1.5 text-right tabular-nums">{(y.seconds / 3600 / y.count).toFixed(1)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </Box>
            <Box title="By status (all years)">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left">
                    <th className={TH}>Status</th>
                    <th className={`${TH} text-right`}>Job cards</th>
                    <th className={`${TH} text-right`}>Hours</th>
                  </tr>
                </thead>
                <tbody>
                  {all.byStatus.map((s) => (
                    <tr key={s.code} className="border-t border-border">
                      <td className="py-1.5">
                        <span className={`rounded px-2 py-0.5 text-xs font-medium ${statusClasses(s.code)}`}>{s.label}</span>
                      </td>
                      <td className="py-1.5 text-right tabular-nums">
                        <Link to={`${ROUTES.ticketIntervention}?status=${s.code}`} className="text-brand hover:underline">
                          {s.count}
                        </Link>
                      </td>
                      <td className="py-1.5 text-right tabular-nums">{hoursText(s.seconds)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p data-banner-keep className="mb-1 mt-4 font-semibold text-text!">
                By technician
              </p>
              {technicians.length === 0 ? (
                <Empty>No data yet.</Empty>
              ) : (
                <table className="w-full text-sm">
                  <tbody>
                    {technicians.map((t) => (
                      <tr key={t.label} className="border-t border-border">
                        <td className="py-1.5">{t.label}</td>
                        <td className="py-1.5 text-right tabular-nums">{t.count}</td>
                        <td className="py-1.5 text-right tabular-nums text-text-muted">{t.open} open</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Box>
          </div>
        </>
      )}
    </div>
  )
}
