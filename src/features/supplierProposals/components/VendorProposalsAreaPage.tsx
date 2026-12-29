import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { ChevronRight, CircleCheck, CircleX, FileText, Flag, FolderOpen, Layers, Pencil, PieChart as PieIcon, type LucideIcon } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { formatMoney } from '../../../utils/format'
import { LegacyErrorCard, LegacyLoadingCard } from '../../products/components/LegacyReportStates'
import { useSupplierProposals, type SupplierProposalRow } from '../supplierProposals.queries'

// The live "Vendor Quotation area" (supplier_proposal/index.php, newecuenta 18 Dec 2026): six status tiles (Draft, Open, Accepted, Refused,
// Closed, Total), the donut "Statistics — Price requests", the Draft requests and Open price requests tables and the Latest 8 modified price
// requests. Read from supplier_proposal/fapi/list.php (the old /api/ summary is gone). Status codes: 0 draft, 1 validated = Open, 2 signed =
// Accepted, 3 not signed = Refused, 4 closed. The list JSON has no modification date, so that column cannot be filled (see BUG-226).
const STATUS = [
  { name: 'Draft', code: 0, color: '#64748b', icon: FileText },
  { name: 'Open', code: 1, color: '#f59e0b', icon: CircleCheck },
  { name: 'Accepted', code: 2, color: '#10b981', icon: Pencil },
  { name: 'Refused', code: 3, color: '#ef4444', icon: CircleX },
  { name: 'Closed', code: 4, color: '#6366f1', icon: Flag },
] as const

function Tile({ icon: Icon, value, label, color }: { icon: LucideIcon; value: number; label: string; color: string }) {
  return (
    <Card className="!h-auto !flex-row items-center gap-3 !p-4">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl" style={{ background: `${color}22`, color }}>
        <Icon size={20} />
      </span>
      <div>
        <p className="text-xl font-bold leading-tight text-text!">{value}</p>
        <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">{label}</p>
      </div>
    </Card>
  )
}

function Panel({ icon: Icon, title, viewAll, children, className = '' }: { icon: LucideIcon; title: string; viewAll?: boolean; children: ReactNode; className?: string }) {
  return (
    <Card className={`!h-auto !p-0 ${className}`}>
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-text!">
          <Icon size={15} className="text-brand" /> {title}
        </h3>
        {viewAll && (
          <Link to={ROUTES.supplierProposalList} className="flex items-center text-xs font-medium text-brand hover:underline">
            ViewAll <ChevronRight size={12} />
          </Link>
        )}
      </div>
      {children}
    </Card>
  )
}

const th = 'px-4 py-2 text-left text-xs font-semibold uppercase tracking-wide text-text-faint'
function VendorCell({ p }: { p: SupplierProposalRow }) {
  return p.vendorId ? (
    <Link to={`${ROUTES.customerDetail.replace(':id', String(p.vendorId))}?tab=vendor`} className="text-brand hover:underline">
      {p.vendor}
    </Link>
  ) : (
    <>{p.vendor}</>
  )
}
const RefCell = ({ p }: { p: SupplierProposalRow }) => (
  <Link to={ROUTES.supplierProposalDetail.replace(':id', String(p.id))} className="text-brand hover:underline">
    {p.ref}
  </Link>
)

export function VendorProposalsAreaPage() {
  const { data: rows, isLoading, isError, error, refetch } = useSupplierProposals({ from: '', to: '' })
  const view = useMemo(() => {
    const all = rows ?? []
    const counts = STATUS.map((s) => all.filter((p) => p.statusCode === s.code).length)
    return {
      counts,
      total: all.length,
      drafts: all.filter((p) => p.statusCode === 0).slice(0, 8),
      open: all.filter((p) => p.statusCode === 1).slice(0, 8),
      latest: [...all].sort((a, b) => b.createdIso.localeCompare(a.createdIso) || b.id - a.id).slice(0, 8),
    }
  }, [rows])

  if (isLoading) return <LegacyLoadingCard label="Loading the vendor quotation area…" />
  if (isError) return <LegacyErrorCard title="Couldn't load the vendor quotation area" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />

  const chart = STATUS.map((s, i) => ({ name: s.name, value: view.counts[i], color: s.color }))
  return (
    <div className="space-y-4">
      <BannerNote>Price requests to vendors by status</BannerNote>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {STATUS.map((s, i) => (
          <Tile key={s.name} icon={s.icon} value={view.counts[i]} label={s.name} color={s.color} />
        ))}
        <Tile icon={Layers} value={view.total} label="Total" color="#0ea5e9" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Panel icon={PieIcon} title="Statistics — Price requests">
          <div className="flex items-center gap-4 p-4">
            <div className="h-56 min-w-0 flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={view.total ? chart : [{ name: 'Draft', value: 1, color: '#64748b' }]} dataKey="value" nameKey="name" innerRadius="52%" outerRadius="92%" stroke="none" isAnimationActive={false}>
                    {(view.total ? chart : [{ color: '#64748b' }]).map((d, i) => (
                      <Cell key={i} fill={d.color} />
                    ))}
                  </Pie>
                  {view.total > 0 && <Tooltip />}
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="space-y-1.5 text-sm text-text-muted">
              {STATUS.map((s) => (
                <li key={s.name} className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} /> {s.name}
                </li>
              ))}
            </ul>
          </div>
        </Panel>

        <Panel icon={Pencil} title="Draft requests" viewAll>
          <table data-no-autopage data-no-sort className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className={th}>Ref.</th>
                <th className={th}>Vendor</th>
                <th className={`${th} text-right`}>Amount (Inc. Tax)</th>
              </tr>
            </thead>
            <tbody>
              {view.drafts.map((p) => (
                <tr key={p.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3"><RefCell p={p} /></td>
                  <td className="px-4 py-3"><VendorCell p={p} /></td>
                  <td className="px-4 py-3 text-right tabular-nums text-text!">{formatMoney(p.amountInclTax)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {view.drafts.length === 0 && <p className="px-4 py-6 text-center text-sm text-text-muted">None</p>}
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <Panel icon={FolderOpen} title="Open price requests" viewAll>
          {view.open.length === 0 ? (
            <div className="flex flex-col items-center gap-1 px-4 py-6 text-text-muted">
              <FolderOpen size={26} className="self-start text-brand" />
              <p className="text-sm">None</p>
            </div>
          ) : (
            <table data-no-autopage data-no-sort className="w-full text-sm">
              <tbody>
                {view.open.map((p) => (
                  <tr key={p.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3"><RefCell p={p} /></td>
                    <td className="px-4 py-3"><VendorCell p={p} /></td>
                    <td className="px-4 py-3 text-right tabular-nums text-text!">{formatMoney(p.amountInclTax)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>

        <Panel icon={Pencil} title="Latest 8 modified price requests">
          <table data-no-autopage data-no-sort className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className={th}>Ref.</th>
                <th className={th}>Vendor</th>
                <th className={`${th} text-right`}>Modification Date</th>
                <th className={`${th} text-right`}>Status</th>
              </tr>
            </thead>
            <tbody>
              {view.latest.map((p) => (
                <tr key={p.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3"><RefCell p={p} /></td>
                  <td className="px-4 py-3"><VendorCell p={p} /></td>
                  <td className="px-4 py-3 text-right text-text-faint" title="The list API sends no modification date">—</td>
                  <td className="px-4 py-3 text-right text-text!">{p.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {view.latest.length === 0 && <p className="px-4 py-6 text-center text-sm text-text-muted">None</p>}
        </Panel>
      </div>
    </div>
  )
}
