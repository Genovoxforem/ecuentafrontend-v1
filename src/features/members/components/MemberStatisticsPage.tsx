import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { loadSubscriptionsByMonth } from '../membersApi.data'
import { LegacyLoadingCard, LegacyErrorCard } from '../../products/components/LegacyReportStates'
import { MEMBER_PAGES, useMemberTables, type MemberPage } from '../membersClassic.data'
import { MemberClassicTable } from './MemberClassicTable'

// The six tabs of the classic adherents/stats pages: Subscriptions (stats.php), Country, Region, State/Province, City, By nature
// (stats.php?breakdown=country|region|state|town|nature, M-4), with the classic columns and the "No validated members found" line.
const TABS = [
  { key: 'subscriptions', label: 'Subscriptions', path: MEMBER_PAGES.statsSubscriptions, title: 'Statistics on subscriptions' },
  { key: 'country', label: 'Country', path: MEMBER_PAGES.statsCountry, title: 'Members statistics by country' },
  { key: 'region', label: 'Region', path: MEMBER_PAGES.statsRegion, title: 'Members statistics by region' },
  { key: 'state', label: 'State/Province', path: MEMBER_PAGES.statsState, title: 'Members statistics by state/province' },
  { key: 'town', label: 'City', path: MEMBER_PAGES.statsTown, title: 'Members statistics by town' },
  { key: 'nature', label: 'By nature', path: MEMBER_PAGES.statsNature, title: 'Members statistics by nature' },
] as const

function StatsTab({ path, title }: { path: MemberPage; title: string }) {
  const { data, isLoading, isError, error, refetch } = useMemberTables(path)
  if (isLoading) return <LegacyLoadingCard label={`Loading ${title.toLowerCase()}…`} />
  if (isError) return <LegacyErrorCard title={`Couldn't load ${title.toLowerCase()}`} message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />
  if (!data || data.length === 0) return <LegacyErrorCard title={`Couldn't read ${title.toLowerCase()}`} message="The backend page has no statistics table." onRetry={() => refetch()} />
  return (
    <div className="space-y-3">
      {data.map((t, i) => (
        <MemberClassicTable key={i} table={t} title={title} />
      ))}
    </div>
  )
}

const SERIES = ['#397db9', '#25a580', '#bc9526', '#d9534f', '#8a94a6', '#88b337']

function SubscriptionCharts() {
  const q = useQuery({ queryKey: ['members', 'subscriptionsByMonth'], queryFn: loadSubscriptionsByMonth, staleTime: 60_000 })
  if (!q.data) return null
  const { years, count, amount } = q.data
  const chart = (title: string, data: typeof count) => (
    <div className="rounded-xl border border-border bg-surface-alt p-4">
      <p className="mb-2 text-sm font-semibold text-text">{title}</p>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="month" />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Legend />
            {years.map((y, i) => (
              <Line key={y} type="monotone" dataKey={String(y)} stroke={SERIES[i % SERIES.length]} dot={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {chart('Number of subscriptions', count)}
      {chart('Amount of subscriptions', amount)}
    </div>
  )
}

export function MemberStatisticsPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('subscriptions')
  const active = TABS.find((t) => t.key === tab) ?? TABS[0]
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1 border-b border-border" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={t.key === tab}
            onClick={() => setTab(t.key)}
            className={`px-3 py-2 text-sm -mb-px border-b-2 ${t.key === tab ? 'border-brand text-brand font-medium' : 'border-transparent text-text-muted hover:text-text'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <StatsTab key={active.key} path={active.path} title={active.title} />
      {active.key === 'subscriptions' && <SubscriptionCharts />}
    </div>
  )
}
