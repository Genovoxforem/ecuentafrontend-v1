import { useState, type ComponentType } from 'react'
import { Link } from 'react-router-dom'
import { Ban, BarChart3, Check, Flag, Hourglass, PackageOpen, Pencil, Truck, Users, Warehouse } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { DateRangeFilter, NO_DATE_RANGE, rangeBounds, type DateRangeValue } from '../../../shared/components/table/DateRangeFilter'
import { LegacyErrorCard, LegacyLoadingCard } from '../../products/components/LegacyReportStates'
import { ROUTES } from '../../../routes'
import { useReceptionDashboard } from '../receptionDashboard.data'
import { shortDay } from '../inventoryList.data'

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const STATUS: Record<number, [string, string]> = {
  [-1]: ['bg-red-500/15 text-red-600', 'Cancelled'],
  0: ['bg-gray-500/15 text-text-muted', 'Draft'],
  1: ['bg-amber-500/15 text-amber-600', 'Validated'],
  2: ['bg-emerald-500/15 text-emerald-600', 'Closed'],
}
const TONE = { none: 'bg-brand/10 text-brand', warn: 'bg-amber-500/15 text-amber-600', ok: 'bg-emerald-500/15 text-emerald-600', bad: 'bg-red-500/15 text-red-600' }

function Kpi({ label, value, icon: Icon, to, tone = 'none' }: { label: string; value: number; icon: ComponentType<{ size?: number }>; to: string; tone?: keyof typeof TONE }) {
  return (
    <Link to={to} className="flex items-center gap-3 rounded-lg border border-border bg-surface px-3 py-3 hover:bg-surface-hover">
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md ${TONE[tone]}`}>
        <Icon size={16} />
      </span>
      <span className="min-w-0">
        <span className="block text-xs text-text-muted">{label}</span>
        <span className="block text-lg font-semibold text-brand">{value.toLocaleString('en-US')}</span>
      </span>
    </Link>
  )
}

function Panel({ title, extra, children }: { title: string; extra?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card className="!p-0">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <h3 className="text-sm font-semibold text-text!">{title}</h3>
        {extra}
      </div>
      <div className="p-4">{children}</div>
    </Card>
  )
}

function Empty({ icon: Icon, text, children }: { icon: ComponentType<{ size?: number }>; text: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 py-4 text-sm text-text-muted" role="status">
      <Icon size={22} />
      <div>{text}</div>
      {children}
    </div>
  )
}

// The live Receptions dashboard (reception/index.php): "Figures by reception creation date (all time)", the Reception
// created range, eight count tiles that open the matching list, Recent receptions, Receptions per month (last 12
// months) and Top suppliers. Every figure comes from reception/fapi/dashboard.php (receptionDashboard.data.ts).
export function ReceptionsAreaPage() {
  const [range, setRange] = useState<DateRangeValue>(NO_DATE_RANGE)
  const b = rangeBounds(range)
  const { data, isLoading, error, refetch } = useReceptionDashboard(b ? iso(b.from) : '', b ? iso(b.to) : '')

  if (isLoading) return <LegacyLoadingCard label="Loading receptions…" />
  if (error || !data) return <LegacyErrorCard title="Couldn't load the receptions dashboard" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => void refetch()} />

  const s = data.byStatus
  const max = Math.max(1, ...data.byMonth.map((m) => m.receptions))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <p className="text-xs text-text-muted">Figures by reception creation date{b ? '' : ' (all time)'}.</p>
        <div className="flex items-end gap-2">
          <div className="flex flex-col gap-1 text-xs text-text-muted">
            Reception created
            <DateRangeFilter value={range} onChange={setRange} placeholder="Any date" hint="Count receptions created in a date range" />
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        <Kpi label="Total receptions" value={s.total} icon={Truck} to={ROUTES.receptionList} />
        <Kpi label="Draft" value={s.draft} icon={Pencil} to={ROUTES.receptionDraft} />
        <Kpi label="Awaiting lines" value={data.pendingDispatch} icon={Warehouse} to={ROUTES.receptionDraft} tone="warn" />
        <Kpi label="Validated" value={s.validated} icon={Check} to={ROUTES.receptionValidated} />
        <Kpi label="Awaiting processing" value={data.pendingProcessing} icon={Hourglass} to={ROUTES.receptionValidated} tone="warn" />
        <Kpi label="Closed / processed" value={s.closed} icon={Flag} to={ROUTES.receptionProcessed} tone="ok" />
        <Kpi label="Cancelled" value={s.cancelled} icon={Ban} to={ROUTES.receptionList} tone="bad" />
        <Kpi label="Orders to receive" value={data.ordersToReceive} icon={PackageOpen} to={ROUTES.receptionCreate} tone="warn" />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7 [&>*]:!h-full">
          <Panel
            title="Recent receptions"
            extra={
              <Link to={ROUTES.receptionList} className="text-xs text-brand hover:underline">
                All receptions
              </Link>
            }
          >
            {data.recent.length === 0 ? (
              <Empty icon={Truck} text="No receptions yet.">
                <Link to={ROUTES.receptionCreate} className="mt-1 rounded-md bg-brand px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-hover">
                  Receive goods
                </Link>
              </Empty>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-text-muted">
                    <th className="py-2">Reference</th>
                    <th className="py-2">Supplier</th>
                    <th className="py-2">Status</th>
                    <th className="py-2 text-right">Created</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recent.map((x) => {
                    const st = STATUS[x.status] ?? STATUS[0]
                    return (
                      <tr key={x.id} className="border-b border-border last:border-0">
                        <td className="py-2 font-semibold text-text!">{x.ref}</td>
                        <td className="py-2">
                          {x.socid ? (
                            <Link to={ROUTES.customerDetail.replace(':id', String(x.socid))} className="text-brand hover:underline">
                              {x.company}
                            </Link>
                          ) : null}
                        </td>
                        <td className="py-2">
                          <span className={`rounded px-2 py-0.5 text-xs font-medium ${st[0]}`}>{st[1]}</span>
                        </td>
                        <td className="py-2 text-right text-xs text-text-muted">{shortDay(x.dateCreation)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </Panel>
        </div>
        <div className="space-y-4 lg:col-span-5">
          <Panel title="Receptions per month (last 12 months)">
            {data.byMonth.length === 0 ? (
              <Empty icon={BarChart3} text="No activity in the last 12 months." />
            ) : (
              <div className="flex h-40 items-end gap-1" role="img" aria-label="Receptions per month">
                {data.byMonth.map((m) => (
                  <div key={m.month} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${m.month}: ${m.receptions}`}>
                    <span className="w-full rounded-t bg-brand" style={{ height: `${Math.round((100 * m.receptions) / max)}%` }} />
                    <em className="text-[10px] not-italic text-text-muted">{m.month.slice(5)}</em>
                  </div>
                ))}
              </div>
            )}
          </Panel>
          <Panel title="Top suppliers">
            {data.topSuppliers.length === 0 ? (
              <Empty icon={Users} text="No validated receptions yet." />
            ) : (
              <table className="w-full text-sm">
                <tbody>
                  {data.topSuppliers.map((x) => (
                    <tr key={x.socid} className="border-b border-border last:border-0">
                      <td className="py-2">
                        <Link to={ROUTES.customerDetail.replace(':id', String(x.socid))} className="text-brand hover:underline">
                          {x.company}
                        </Link>
                      </td>
                      <td className="py-2 text-right">{x.receptions.toLocaleString('en-US')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
        </div>
      </div>
    </div>
  )
}
