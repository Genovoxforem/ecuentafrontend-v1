import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Empty } from '../../../shared/components/dashboard/PanelKit'

export { Bars, Box, Empty } from '../../../shared/components/dashboard/PanelKit'

export function StatusDonut({ slices }: { slices: Array<{ label: string; count: number; color: string }> }) {
  if (!slices.some((s) => s.count > 0)) return <Empty>No ticket yet.</Empty>
  return (
    <ResponsiveContainer width="100%" height={220}>
      <PieChart>
        <Pie data={slices} dataKey="count" nameKey="label" innerRadius={55} outerRadius={85}>
          {slices.map((s) => (
            <Cell key={s.label} fill={s.color} />
          ))}
        </Pie>
        <Tooltip />
        <Legend itemSorter={null} />
      </PieChart>
    </ResponsiveContainer>
  )
}

export function MonthBars({ data }: { data: Array<{ label: string; created: number; closed: number }> }) {
  return (
    <ResponsiveContainer width="100%" height={250}>
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.3} vertical={false} />
        <XAxis dataKey="label" tick={{ fontSize: 12 }} />
        <YAxis allowDecimals={false} tick={{ fontSize: 12 }} width={32} />
        <Tooltip />
        <Legend itemSorter={null} />
        <Bar dataKey="created" name="Created" fill="#3b5bdb" />
        <Bar dataKey="closed" name="Closed" fill="#12805c" />
      </BarChart>
    </ResponsiveContainer>
  )
}
