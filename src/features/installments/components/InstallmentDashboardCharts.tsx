import type { ReactNode } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { money } from '../../fixedAsset/assetModels'
import { CHART_COLORS, monthLabel } from '../installmentHelpers'
import type { DashboardData } from '../installmentModels'

const fmtAxis = (v: number) => Number(v).toLocaleString('en-US')

function ChartCard({ title, children, height = 240 }: { title: string; children: ReactNode; height?: number }) {
  return (
    <Card className="!h-auto">
      <p className="mb-2 text-sm font-bold text-text!">{title}</p>
      <div style={{ height }}>{children}</div>
    </Card>
  )
}

const tip = { formatter: (v: unknown) => money(v as number) }

// The six charts of the Layby dashboard. A file of its own so that recharts (a large file) loads beside the page's figures instead of before them:
// the dashboard request starts as soon as the page opens and the charts appear when both have arrived.
export default function InstallmentDashboardCharts({ d }: { d: DashboardData }) {
  const trendMonths = Array.from(new Set([...d.trend.due, ...d.trend.collected].map((m) => m.month))).sort()
  const pick = (arr: Array<{ month: string; amount: number }>) => Object.fromEntries(arr.map((m) => [m.month, m.amount]))
  const dueBy = pick(d.trend.due)
  const colBy = pick(d.trend.collected)
  const trend = trendMonths.map((m) => ({ month: m, Due: dueBy[m] ?? 0, Collected: colBy[m] ?? 0 }))
  const statusData = [
    { name: 'Paid', value: d.status.paid, color: '#12805c' },
    { name: 'Partially paid', value: d.status.partial, color: '#b45309' },
    { name: 'Pending', value: d.status.pending, color: '#3b5bdb' },
    { name: 'Overdue', value: d.status.overdue, color: '#c92a2a' },
  ]
  return (
    <>
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <ChartCard title="Monthly collection">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={d.monthly.map((m) => ({ month: monthLabel(m.month), Collected: m.amount }))}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={fmtAxis} />
              <Tooltip {...tip} />
              <Legend />
              <Bar dataKey="Collected" fill="#12805c" />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Installment status">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={statusData} dataKey="value" nameKey="name" innerRadius="52%" outerRadius="85%">
                {statusData.map((s) => (
                  <Cell key={s.name} fill={s.color} />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <ChartCard title="Collection trend — due vs collected">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trend}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} tickFormatter={monthLabel} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={fmtAxis} />
              <Tooltip {...tip} />
              <Legend />
              <Line type="monotone" dataKey="Due" stroke="#3b5bdb" strokeWidth={2} />
              <Line type="monotone" dataKey="Collected" stroke="#12805c" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Outstanding aging">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={Object.entries(d.aging).map(([bucket, v]) => ({ bucket, Outstanding: v }))}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
              <XAxis dataKey="bucket" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={fmtAxis} />
              <Tooltip {...tip} />
              <Bar dataKey="Outstanding" fill="#c92a2a" />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Plan performance">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={d.performance.map((p) => ({ label: p.label, Scheduled: p.total, Collected: p.paid }))}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
              <XAxis dataKey="label" tick={{ fontSize: 10 }} interval={0} angle={-15} textAnchor="end" height={56} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={fmtAxis} />
              <Tooltip {...tip} />
              <Legend />
              <Bar dataKey="Scheduled" fill={CHART_COLORS[0]} />
              <Bar dataKey="Collected" fill={CHART_COLORS[1]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Top customers by outstanding">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart layout="vertical" data={d.top_customers.map((c) => ({ label: c.label, Outstanding: c.amount }))}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
              <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={fmtAxis} />
              <YAxis type="category" dataKey="label" tick={{ fontSize: 11 }} width={110} />
              <Tooltip {...tip} />
              <Bar dataKey="Outstanding" fill="#b45309" />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

    </>
  )
}
