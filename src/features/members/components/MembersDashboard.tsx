import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, CartesianGrid, ResponsiveContainer } from 'recharts'
import { Users, CalendarCheck, CalendarX, FileText, UserX, Coins, UserPlus, List, FileCheck2, UserCheck, ChevronDown, IdCard, PlusCircle, Tag, BarChart3 } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { ROUTES } from '../../../routes'
import { fmt } from '../../reports/reportFormat'
import { loadMemberArea } from '../membersApi.data'
import { MemberClassicTable } from './MemberClassicTable'
import { MembersModuleOffNote } from './MembersModuleOffNote'
import { LegacyLoadingCard, LegacyErrorCard } from '../../products/components/LegacyReportStates'
import { fontPx } from '../../../shared/fontScale'

const STATUS_COLORS = { outOfDate: '#bc9526', upToDate: '#25a580', resiliated: '#d9534f', draft: '#cbd3d3' }

function KpiCard({ icon: Icon, value, label, color }: { icon: typeof Users; value: string | number; label: string; color: string }) {
  return (
    // members-kpi-card keeps the card's own colour on its icon tile (the Members area of the classic page gives each card one: blue, green, amber,
    // grey, red, olive); the app-wide headline-card style (index.css, .blue-stat-card) would paint every tile the same blue.
    <Card className="members-kpi-card !h-auto flex items-center gap-3">
      <span className="shrink-0 w-11 h-11 rounded-xl flex items-center justify-center text-white" style={{ ['--kpi' as string]: color, background: color }}>
        <Icon size={20} />
      </span>
      <div>
        <p className="text-xl leading-tight font-bold text-text!">{value}</p>
        <p className="text-xs text-text-faint">{label}</p>
      </div>
    </Card>
  )
}

function QuickLinkTile({ icon: Icon, label, to }: { icon: typeof Users; label: string; to: string }) {
  return (
    <Link to={to} className="flex h-[88px] w-[84px] shrink-0 flex-col items-center justify-center gap-1.5 rounded-lg bg-surface-hover text-text-muted text-center hover:bg-brand/10 hover:text-brand transition-colors">
      <Icon size={18} />
      <span className="text-sm leading-tight px-1">{label}</span>
    </Link>
  )
}

// The Members area (classic adherents/index.php) on adherents/fapi/area.php (API #481, M-1): the counts, the "Members types" status table, the
// "Subscriptions / Year" block and the latest modified members / subscriptions, each with the classic columns, titles and "None".
export function MembersDashboard() {
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ['members', 'area'], queryFn: loadMemberArea, staleTime: 1000 * 30 })
  const k = data?.kpis

  return (
    <div className="space-y-4">
      {isLoading && <LegacyLoadingCard label="Loading members…" />}
      {isError && <LegacyErrorCard title="Couldn't load members" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />}

      {data && k && (
        <>
          <MembersModuleOffNote off={!data.moduleEnabled} />
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            <KpiCard icon={Users} value={k.total} label={k.labels.total ?? 'Total'} color="#397db9" />
            <KpiCard icon={CalendarCheck} value={k.upToDate} label={k.labels.up_to_date ?? 'Up-to-date'} color="#25a580" />
            <KpiCard icon={CalendarX} value={k.outOfDate} label={k.labels.out_of_date ?? 'Out-of-date'} color="#bc9526" />
            <KpiCard icon={FileText} value={k.draft} label={k.labels.draft ?? 'Draft members'} color="#8a94a6" />
            <KpiCard icon={UserX} value={k.terminated} label={k.labels.terminated ?? 'Terminated members'} color="#d9534f" />
            <KpiCard icon={Coins} value={fmt(k.subscriptionsAmount)} label={k.labels.subscriptions_amount ?? 'Subscriptions'} color="#88b337" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card className="!h-auto !p-0 overflow-hidden">
              <div className="px-4 py-3 border-b border-border">
                <h3 className="text-sm font-semibold text-text!">Statistics</h3>
              </div>
              <div className="p-3" style={{ height: 220 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={[
                        { name: 'Out-of-date', value: k.outOfDate },
                        { name: 'Up-to-date', value: k.upToDate },
                        { name: 'Terminated members', value: k.terminated },
                        { name: 'Draft members', value: k.draft },
                      ]}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={50}
                      outerRadius={80}
                    >
                      <Cell fill={STATUS_COLORS.outOfDate} />
                      <Cell fill={STATUS_COLORS.upToDate} />
                      <Cell fill={STATUS_COLORS.resiliated} />
                      <Cell fill={STATUS_COLORS.draft} />
                    </Pie>
                    <Tooltip />
                    {/* the classic legend keeps the data order: Out-of-date, Up-to-date, Terminated members, Draft members */}
                    <Legend itemSorter={null} wrapperStyle={{ fontSize: fontPx('sm') }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="!h-auto !p-0 overflow-hidden">
              <div className="px-4 py-3 border-b border-border">
                <h3 className="text-sm font-semibold text-text!">{data.perYear.title} — Total amount</h3>
              </div>
              {/* adherents/index.php draws this box as a bar chart only (empty axes when there is no subscription); the year table is the
                  separate "Subscriptions / Year" box at the bottom, next to "Members types". */}
              <div className="p-3" style={{ height: 220 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.yearBars}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="year" tick={{ fontSize: fontPx('sm') }} />
                    <YAxis tick={{ fontSize: fontPx('sm') }} width={48} />
                    <Tooltip />
                    <Bar dataKey="amount" fill={STATUS_COLORS.upToDate} name="Total amount" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="!h-auto !p-0 overflow-hidden">
              <div className="px-4 py-3 border-b border-border">
                <h3 className="text-sm font-semibold text-text!">Members types</h3>
              </div>
              <div className="p-3" style={{ height: 220 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.byType}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="type" tick={{ fontSize: fontPx('sm') }} />
                    <YAxis tick={{ fontSize: fontPx('sm') }} width={24} allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="draft" stackId="a" fill={STATUS_COLORS.draft} name="Draft members" />
                    <Bar dataKey="outOfDate" stackId="a" fill={STATUS_COLORS.outOfDate} name="Out-of-date" />
                    <Bar dataKey="upToDate" stackId="a" fill={STATUS_COLORS.upToDate} name="Up-to-date" />
                    <Bar dataKey="terminated" stackId="a" fill={STATUS_COLORS.resiliated} name="Terminated members" />
                    <Legend itemSorter={null} wrapperStyle={{ fontSize: fontPx('sm') }} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <h3 className="text-sm font-semibold text-text-faint uppercase tracking-wide flex items-center gap-1.5">
            <ChevronDown size={14} /> Quick links
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="!h-auto !p-0 overflow-hidden">
              <div className="px-4 py-3 border-b border-border">
                <h4 className="text-sm font-semibold text-text!">Members</h4>
              </div>
              <div className="flex flex-wrap gap-2 p-3">
                <QuickLinkTile icon={UserPlus} label="New member" to={ROUTES.memberNew} />
                <QuickLinkTile icon={List} label="List" to={ROUTES.memberList} />
                <QuickLinkTile icon={FileText} label="Draft members" to={ROUTES.memberListDraft} />
                <QuickLinkTile icon={UserCheck} label="Validated members" to={ROUTES.memberListValidated} />
                <QuickLinkTile icon={CalendarCheck} label="Up-to-date" to={ROUTES.memberListUpToDate} />
                <QuickLinkTile icon={CalendarX} label="Out-of-date" to={ROUTES.memberListOutOfDate} />
                <QuickLinkTile icon={UserX} label="Terminated members" to={ROUTES.memberListTerminated} />
                <QuickLinkTile icon={FileCheck2} label="Statistics" to={ROUTES.memberStatistics} />
                <QuickLinkTile icon={IdCard} label="Members business cards" to={ROUTES.memberCards} />
              </div>
            </Card>
            <Card className="!h-auto !p-0 overflow-hidden">
              <div className="px-4 py-3 border-b border-border">
                <h4 className="text-sm font-semibold text-text!">Subscriptions</h4>
              </div>
              <div className="flex flex-wrap gap-2 p-3">
                <QuickLinkTile icon={PlusCircle} label="New subscription" to={ROUTES.memberListNewSubscription} />
                <QuickLinkTile icon={List} label="List" to={ROUTES.memberSubscriptions} />
                <QuickLinkTile icon={BarChart3} label="Statistics" to={ROUTES.memberStatistics} />
              </div>
            </Card>
            <Card className="!h-auto !p-0 overflow-hidden">
              <div className="px-4 py-3 border-b border-border">
                <h4 className="text-sm font-semibold text-text!">Tags/Categories</h4>
              </div>
              <div className="flex flex-wrap gap-2 p-3">
                <QuickLinkTile icon={Tag} label="New tag/category" to={`${ROUTES.memberTags}?action=create`} />
              </div>
            </Card>
            <Card className="!h-auto !p-0 overflow-hidden">
              <div className="px-4 py-3 border-b border-border">
                <h4 className="text-sm font-semibold text-text!">Members types</h4>
              </div>
              <div className="flex flex-wrap gap-2 p-3">
                <QuickLinkTile icon={PlusCircle} label="New" to={`${ROUTES.memberTypes}?new=1`} />
                <QuickLinkTile icon={List} label="List" to={ROUTES.memberTypes} />
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <MemberClassicTable table={data.byTypeTable} />
            <MemberClassicTable table={data.perYear} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <MemberClassicTable table={data.latestMembers} />
            <MemberClassicTable table={data.latestSubscriptions} />
          </div>
        </>
      )}
    </div>
  )
}
