import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatMoney } from '../../../utils/format'

// "Debit vs credit by month" of the Ledger overview: a debit bar and a credit bar per month, and the number of ledger lines as a line on the right-hand axis.
// The two axis titles ("Amount (ZMW)" and "Lines") are the live page's (BUG-200).
// Its own file so the page can load recharts on demand.
export interface LedgerMonthPoint {
  label: string
  debit: number
  credit: number
  lines: number
}

function axisLabel(n: number) {
  if (n >= 1_000_000) return `${+(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${+(n / 1_000).toFixed(1)}K`
  return String(n)
}

export default function LedgerMonthlyChart({ data }: { data: LedgerMonthPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%" minHeight={260}>
      <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12 }} />
        <YAxis yAxisId="amount" tickFormatter={axisLabel} tickLine={false} axisLine={false} tick={{ fontSize: 12 }} width={64} label={{ value: 'Amount (ZMW)', angle: -90, position: 'insideLeft', style: { fontSize: 12, textAnchor: 'middle' } }} />
        <YAxis yAxisId="lines" orientation="right" allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 12 }} width={48} label={{ value: 'Lines', angle: 90, position: 'insideRight', style: { fontSize: 12, textAnchor: 'middle' } }} />
        <Tooltip formatter={(value, name) => (name === 'Lines' ? String(value) : `${formatMoney(Number(value))} ZMW`)} cursor={{ fill: 'var(--color-surface-hover)' }} />
        <Legend verticalAlign="bottom" align="center" iconType="circle" iconSize={8} itemSorter={null} wrapperStyle={{ fontSize: 12 }} />
        <Bar yAxisId="amount" dataKey="debit" name="Debit" fill="var(--color-chart-1)" radius={[3, 3, 0, 0]} maxBarSize={22} />
        <Bar yAxisId="amount" dataKey="credit" name="Credit" fill="#95bdf2" radius={[3, 3, 0, 0]} maxBarSize={22} />
        <Line yAxisId="lines" dataKey="lines" name="Lines" type="monotone" stroke="#ffc825" strokeWidth={2} dot={{ r: 3 }} />
      </ComposedChart>
    </ResponsiveContainer>
  )
}
