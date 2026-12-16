import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatMoney } from '../../../utils/format'
import type { MonthlySeries } from './DashboardKit'

// Recharts code of MonthlyBarsCard, in its own file so DashboardKit can load it on demand (see InvoiceStatusPie).
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
// The classic chart paints the older year light blue and the newest year in the theme blue.
const COLORS = ['#95bdf2', 'var(--color-chart-1)']

// 50000 -> "50K", the axis labels of the classic chart.
function axisLabel(n: number) {
  if (n >= 1_000_000) return `${n / 1_000_000}M`
  if (n >= 1_000) return `${n / 1_000}K`
  return String(n)
}

export default function MonthlyBars({ series }: { series: MonthlySeries[] }) {
  const data = MONTHS.map((month, i) => {
    const row: Record<string, string | number> = { month }
    for (const s of series) row[s.name] = s.data[i] ?? 0
    return row
  })
  return (
    <ResponsiveContainer width="100%" height="100%" minHeight={240}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
        <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 12 }} />
        <YAxis tickFormatter={axisLabel} tickLine={false} axisLine={false} tick={{ fontSize: 12 }} width={44} />
        <Tooltip formatter={(value) => `${formatMoney(Number(value))} ZMW`} cursor={{ fill: 'var(--color-surface-hover)' }} />
        <Legend verticalAlign="top" align="right" iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
        {series.map((s, i) => (
          <Bar key={s.name} dataKey={s.name} fill={COLORS[i % COLORS.length]} radius={[3, 3, 0, 0]} maxBarSize={28} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  )
}
