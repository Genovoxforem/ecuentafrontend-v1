import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts'
import { formatMoney } from '../../../utils/format'
import type { InvoiceStatusRow } from './DashboardKit'

// The only recharts code in DashboardKit, kept in its own file so DashboardKit can load it on demand. DashboardKit is used by
// almost every page, and importing recharts there put the whole charts library (about 420 KB) into the first load of each one.

// The classic Sales dashboard donut paints Draft grey, Started light blue, Paid in the theme blue and Closed amber.
const AMOUNT_COLORS = ['#dfe2e6', '#95bdf2', 'var(--color-chart-1)', '#ffc825']

// 256360.39 -> "256.4K", the centre label of the classic donut.
function compactAmount(n: number) {
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return n.toFixed(0)
}

// byAmount: slices by amount, the grand total in the centre and a legend (the classic Sales dashboard); otherwise slices by count, as the other dashboards draw it.
export default function InvoiceStatusPie({ rows, byAmount = false, colors = AMOUNT_COLORS }: { rows: InvoiceStatusRow[]; byAmount?: boolean; colors?: string[] }) {
  const colorOf = (i: number) => (byAmount ? colors[i % colors.length] : `var(--color-chart-${(i % 8) + 1})`)
  const total = rows.reduce((sum, row) => sum + row.amount, 0)
  return (
    <div className="w-full h-full flex flex-col">
      <div className="relative flex-1 min-h-52">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={rows} dataKey={byAmount ? 'amount' : 'count'} nameKey="status" innerRadius={byAmount ? 62 : 50} outerRadius={byAmount ? 92 : 80} paddingAngle={2} stroke="none">
              {rows.map((row, i) => (
                <Cell key={row.status} fill={colorOf(i)} />
              ))}
            </Pie>
            {byAmount && <Tooltip formatter={(value) => `${formatMoney(Number(value))} ZMW`} />}
          </PieChart>
        </ResponsiveContainer>
        {byAmount && (
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="text-xs text-text-muted">Total</span>
            <span className="text-lg font-bold text-text!">{compactAmount(total)}</span>
          </div>
        )}
      </div>
      {byAmount && (
        <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 mt-2 text-xs text-text-muted">
          {rows.map((row, i) => (
            <li key={row.status} className="flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: colorOf(i) }} />
              {row.status}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
