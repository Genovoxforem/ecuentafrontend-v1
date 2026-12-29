import { lazy, Suspense, useState, type ComponentType } from 'react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { AssetKpi, Cur, EmptyState } from '../../fixedAsset/components/AssetUi'
import { fmtDate, int, money } from '../../fixedAsset/assetModels'
import { isoDate } from '../../fixedAsset/assetModels'
import { LAYBY_DASHBOARD_DEFAULT, useInstallmentCustomers, useInstallmentDashboard, useInstallmentTemplates, type DashboardFilter } from '../installments.data'
import { FILTER_INPUT, FilterField, InstallmentHeading, InstallmentSubNav, QueryStates } from './InstallmentUi'

const InstallmentDashboardCharts = lazy(() => import('./InstallmentDashboardCharts'))

// Installment dashboard (classic installment/dashboard.php): filters, 8 KPI tiles, 6 charts and the due calendar, all from
// installment/api/reports.php?action=dashboard (plans.php?action=customers|templates fill the customer and plan filters).
export function InstallmentDashboardPage({ icon }: { icon: ComponentType<{ size?: number; className?: string }> }) {
  const [f, setF] = useState<DashboardFilter>(LAYBY_DASHBOARD_DEFAULT)
  const set = (k: keyof DashboardFilter, v: string) => setF((cur) => ({ ...cur, [k]: v }))
  // The dashboard figures are asked first; the customer and template lists only fill the filter boxes, so they wait for the figures.
  const q = useInstallmentDashboard(f)
  const customers = useInstallmentCustomers('', !!q.data)
  const templates = useInstallmentTemplates(!!q.data)
  const d = q.data
  const today = isoDate(new Date())


  return (
    <div className="space-y-4">
      <InstallmentHeading icon={icon} title="Layby dashboard">
        Collections, outstanding balances and what falls due next.
      </InstallmentHeading>
      {/* tabs, filters and the eight figures stay pinned while the charts scroll under them */}
      <div className="sticky -top-6 z-20 -mx-6 space-y-3 border-b border-border bg-white px-6 pb-3 pt-2 dark:bg-gray-950">
      <InstallmentSubNav active="dashboard" bare />

      <Card className="!h-auto">
        <div className="flex flex-wrap items-end gap-3">
          <FilterField label="From">
            <input type="date" aria-label="From" value={f.from} onChange={(e) => set('from', e.target.value)} className={FILTER_INPUT} />
          </FilterField>
          <FilterField label="To">
            <input type="date" aria-label="To" value={f.to} onChange={(e) => set('to', e.target.value)} className={FILTER_INPUT} />
          </FilterField>
          <FilterField label="Customer">
            <select aria-label="Customer" value={f.customer} onChange={(e) => set('customer', e.target.value)} className={FILTER_INPUT}>
              <option value="">All customers</option>
              {(customers.data?.items ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </FilterField>
          <FilterField label="Plan">
            <select aria-label="Plan" value={f.template} onChange={(e) => set('template', e.target.value)} className={FILTER_INPUT}>
              <option value="">All plans</option>
              {(templates.data?.items ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </FilterField>
          <FilterField label="Currency">
            <input aria-label="Currency" placeholder="Currency" value={f.currency} onChange={(e) => set('currency', e.target.value.toUpperCase())} className={`${FILTER_INPUT} w-24!`} />
          </FilterField>
          <FilterField label="Status">
            <select aria-label="Status" value={f.status} onChange={(e) => set('status', e.target.value)} className={FILTER_INPUT}>
              <option value="">Active + completed</option>
              <option value="active">active</option>
              <option value="completed">completed</option>
            </select>
          </FilterField>
        </div>
      </Card>

      {d && (
        <div className={q.isPlaceholderData ? 'opacity-60' : ''}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-8">
            <AssetKpi label="Layby plans" value={int(d.kpi.plans)} />
            <AssetKpi label="Total installment amount" value={<Cur value={d.kpi.total} currency={d.currency} />} />
            <AssetKpi label="Total collected" value={<Cur value={d.kpi.collected} currency={d.currency} />} tone="ok" />
            <AssetKpi label="Total outstanding" value={<Cur value={d.kpi.outstanding} currency={d.currency} />} tone={d.kpi.outstanding ? 'warn' : 'ok'} />
            <AssetKpi label="Total overdue" value={<Cur value={d.kpi.overdue} currency={d.currency} />} note={`${int(d.kpi.overdue_installments)} installment(s)`} tone={d.kpi.overdue ? 'bad' : 'ok'} />
            <AssetKpi label="Collection rate" value={`${d.kpi.collection_rate}%`} note="collected / scheduled" />
            <AssetKpi label="Pending installments" value={int(d.kpi.pending)} note={`${int(d.kpi.partial)} partially paid`} />
            <AssetKpi label="Paid installments" value={int(d.kpi.paid)} tone="ok" />
          </div>
        </div>
      )}
      </div>

      <QueryStates loading={q.isLoading} error={q.error} onRetry={() => q.refetch()} what="the layby dashboard" />

      {d && (
        <div className={`space-y-4 ${q.isPlaceholderData ? 'opacity-60' : ''}`}>
          <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-surface-alt" aria-label="Loading the charts" />}>
            <InstallmentDashboardCharts d={d} />
          </Suspense>

          <Card className="!h-auto">
            <p className="text-sm font-bold text-text!">
              Due calendar <span className="font-normal text-text-muted">(last month → next 2 months)</span>
            </p>
            {d.calendar.length === 0 ? (
              <EmptyState title="Nothing due in this window" />
            ) : (
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
                {d.calendar.map((c) => {
                  const late = c.date < today
                  return (
                    <div key={c.date} className={`rounded-lg border p-3 ${late ? 'border-danger' : 'border-border'}`}>
                      <div className="text-xs text-text-muted">{fmtDate(c.date)}</div>
                      <div className="font-bold text-text!">{money(c.amount)}</div>
                      <div className="text-xs text-text-muted">
                        {c.count} installment(s){late ? ' · overdue' : ''}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  )
}
