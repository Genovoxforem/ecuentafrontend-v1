import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { fmt } from '../reportFormat'
import { fontPx } from '../../../shared/fontScale'
import type { YearEndLine, YearEndMonth } from '../yearEndSummary.data'

// The charts of the live Year End Summary (custom/reports/yearend_report.php): same series, colours and chart kinds.
const GREEN = '#2e7d32'
const BLUE = '#1565c0'
const ORANGE = '#e65100'
const PURPLE = '#6a1b9a'
const PALETTE = ['#0a84ff', '#00d08f', '#ffa91d', '#f43f5e', '#7c5cdb', '#16a34a', '#06b6d4', '#a855f7']
const tick = { fontSize: fontPx('xs') }
const axis = (v: number) => (Math.abs(v) >= 1000 ? `${Math.round(v / 1000)}K` : String(v))

export function MonthlyChart({ data }: { data: YearEndMonth[] }) {
  return (
    <div className="h-72" role="img" aria-label="Monthly sales, purchases, expenses and net profit">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border, #e2e8f0)" />
          <XAxis dataKey="label" tick={tick} tickLine={false} />
          <YAxis tick={tick} tickFormatter={axis} width={50} />
          <Tooltip formatter={(v) => fmt(v as number)} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: fontPx('xs') }} />
          <Bar dataKey="sales" name="Sales" fill={GREEN} />
          <Bar dataKey="purchases" name="Purchases" fill={BLUE} />
          <Bar dataKey="expenses" name="Expenses" fill={ORANGE} />
          <Line type="linear" dataKey="netProfit" name="Net Profit" stroke={PURPLE} strokeWidth={2} dot={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}

export function ExpenseChart({ lines }: { lines: YearEndLine[] }) {
  const data = lines.map((l) => ({ name: `${l.account} - ${l.label}`.trim(), amount: l.amount }))
  return (
    <div className="h-56" role="img" aria-label="Expense breakdown">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 0, left: 8 }}>
          <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--color-border, #e2e8f0)" />
          <XAxis type="number" tick={tick} tickFormatter={axis} />
          <YAxis type="category" dataKey="name" tick={tick} width={150} tickLine={false} />
          <Tooltip formatter={(v) => fmt(v as number)} />
          <Bar dataKey="amount" name="Amount" fill={ORANGE} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function SalesWentChart({ purchases, expenses, netProfit }: { purchases: number; expenses: number; netProfit: number }) {
  const data = [
    { name: 'Purchases', value: Math.max(purchases, 0), fill: BLUE },
    { name: 'Expenses', value: Math.max(expenses, 0), fill: ORANGE },
    { name: 'Net Profit', value: Math.max(netProfit, 0), fill: PURPLE },
  ]
  const total = data.reduce((s, d) => s + d.value, 0)
  return (
    <div className="h-64" role="img" aria-label="Where sales went">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="85%" label={({ value }) => (total && value ? `${(((value as number) / total) * 100).toFixed(1)}%` : '')} labelLine={false}>
            {data.map((d) => (
              <Cell key={d.name} fill={d.fill} />
            ))}
          </Pie>
          <Tooltip formatter={(v) => fmt(v as number)} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: fontPx('xs') }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  )
}

export function BalanceChart({ assets, liabilities, equity }: { assets: number; liabilities: number; equity: number }) {
  const data = [
    { name: 'Assets', value: assets, fill: '#4c8f4f' },
    { name: 'Liabilities', value: liabilities, fill: '#e8692a' },
    { name: 'Equity', value: equity, fill: '#2f72c4' },
  ]
  return (
    <div className="h-56" role="img" aria-label="Assets, liabilities and equity">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border, #e2e8f0)" />
          <XAxis dataKey="name" tick={tick} tickLine={false} />
          <YAxis tick={tick} tickFormatter={axis} width={50} />
          <Tooltip formatter={(v) => fmt(v as number)} />
          <Bar dataKey="value" name="Amount">
            {data.map((d) => (
              <Cell key={d.name} fill={d.fill} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function AssetPie({ assets }: { assets: YearEndLine[] }) {
  const data = assets.filter((a) => a.amount > 0).map((a) => ({ name: `${a.account} - ${a.label}`, value: a.amount }))
  const total = data.reduce((s, d) => s + d.value, 0)
  return (
    <div className="h-72" role="img" aria-label="Asset composition">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" outerRadius="80%" label={({ value }) => `${(((value as number) / total) * 100).toFixed(1)}%`} labelLine={false}>
            {data.map((d, i) => (
              <Cell key={d.name} fill={PALETTE[i % PALETTE.length]} />
            ))}
          </Pie>
          <Tooltip formatter={(v) => fmt(v as number)} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: fontPx('xs') }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  )
}
