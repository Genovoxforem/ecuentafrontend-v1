import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

// "Operations by status" of the classic warehouse dashboard: inventories, shipments and receptions as stacked horizontal bars, split into
// Draft, Validated and Closed / other. Its own file so the page can load recharts on demand.
export interface OperationBarRow {
  label: string
  draft: number
  validated: number
  other: number
}

export default function OperationsBars({ rows }: { rows: OperationBarRow[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%" minHeight={240}>
      <BarChart data={rows} layout="vertical" margin={{ top: 8, right: 16, left: 8, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--color-border)" />
        <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 12 }} />
        <YAxis type="category" dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12 }} width={84} />
        <Tooltip cursor={{ fill: 'var(--color-surface-hover)' }} />
        <Legend verticalAlign="top" align="right" iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="draft" name="Draft" stackId="ops" fill="#dfe2e6" />
        <Bar dataKey="validated" name="Validated" stackId="ops" fill="#95bdf2" />
        <Bar dataKey="other" name="Closed / other" stackId="ops" fill="var(--color-chart-1)" />
      </BarChart>
    </ResponsiveContainer>
  )
}
