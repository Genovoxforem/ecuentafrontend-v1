import { useMemo, useState, type ComponentType, type ReactNode } from 'react'
import {
  Box,
  Plus,
  Package,
  Cog,
  Tags,
  TriangleAlert,
  Warehouse,
  FolderTree,
  BarChart3,
  History,
  PieChart as PieChartIcon,
  Zap,
  LineChart,
  ArrowRight,
  PlusCircle,
  List,
  Layers,
  Barcode,
  Network,
  BarChart2,
  FileInput,
  Folder,
  Truck,
  File,
  CheckCircle2,
  Settings,
  CircleArrowRight,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ROUTES } from '../../../routes'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import { useCategories } from '../../customers/categories.queries'
import { useProductAreaSummary } from '../products.queries'
import { useLatestProducts, useProductStockOverview, type LatestProductRow } from '../productAreaDashboard.data'

// The live Product area and Services area (product/index.php?type=0 and ?type=1) are one dashboard: six figure tiles,
// "Top 10 products by stock value", the latest 15 recorded products (or services), the product/service ratio, the
// category distribution, quick links and the product reports. The live page prints several of its labels as raw
// translation keys (TotalProducts, OnSale, Top10ProductsByStockValue, ...); they are spelled out here.
type Icon = ComponentType<{ size?: number; className?: string }>

const TONES = {
  blue: { value: 'text-blue-600 dark:text-blue-400', icon: 'bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400' },
  grey: { value: 'text-slate-500 dark:text-slate-400', icon: 'bg-slate-100 text-slate-500 dark:bg-slate-500/10 dark:text-slate-400' },
  green: { value: 'text-emerald-600 dark:text-emerald-400', icon: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400' },
  red: { value: 'text-rose-600 dark:text-rose-400', icon: 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400' },
  cyan: { value: 'text-cyan-600 dark:text-cyan-400', icon: 'bg-cyan-50 text-cyan-600 dark:bg-cyan-500/10 dark:text-cyan-400' },
  amber: { value: 'text-amber-500 dark:text-amber-400', icon: 'bg-amber-50 text-amber-500 dark:bg-amber-500/10 dark:text-amber-400' },
} as const

const CHART_COLORS = ['#397db9', '#17a2b8', '#28a745', '#f0ad4e', '#dc3545', '#6f42c1', '#fd7e14', '#6c757d']
const count = (n: number) => n.toLocaleString('en-US')

function Tile({ to, title, value, sub, icon: I, tone }: { to: string; title: string; value: string; sub: string; icon: Icon; tone: keyof typeof TONES }) {
  return (
    <Link to={to} className="block h-full min-w-0">
      <Card className="!flex-row items-start justify-between gap-3 hover:border-brand/40">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">{title}</p>
          <p className={`mt-1 truncate text-2xl font-bold tabular-nums ${TONES[tone].value}`}>{value}</p>
          <p className="mt-1 truncate text-xs text-text-faint">{sub}</p>
        </div>
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${TONES[tone].icon}`}>
          <I size={20} />
        </span>
      </Card>
    </Link>
  )
}

// A panel stretches to its grid row / column, and its body takes the height left under the title, so panels side by side end on one line.
function Panel({ icon: I, title, action, children, bodyClass = 'p-4', className = '' }: { icon: Icon; title: string; action?: ReactNode; children: ReactNode; bodyClass?: string; className?: string }) {
  return (
    <Card className={`!p-0 overflow-hidden ${className}`}>
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3" data-banner-keep>
        <h3 className="flex items-center gap-2 text-sm font-semibold text-text!">
          <I size={16} className="text-brand" /> {title}
        </h3>
        {action}
      </div>
      <div className={`min-h-0 flex-1 ${bodyClass}`}>{children}</div>
    </Card>
  )
}

function Donut({ data, loading, legend = 'bottom' }: { data: { name: string; value: number }[]; loading: boolean; legend?: 'bottom' | 'right' }) {
  const total = data.reduce((s, d) => s + d.value, 0)
  if (loading) return <p className="py-10 text-center text-sm text-text-faint">Loading…</p>
  if (!total) return <p className="py-10 text-center text-sm text-text-faint">No data</p>
  const side = legend === 'right'
  return (
    <div className={side ? 'flex items-center gap-3' : ''}>
      <div className={`relative h-56 ${side ? 'min-w-0 flex-1' : ''}`}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius="64%"
              outerRadius="92%"
              stroke="var(--color-surface-alt, #fff)"
              strokeWidth={2}
              isAnimationActive={false}
              labelLine={false}
              label={({ percent, midAngle, innerRadius, outerRadius, cx, cy }) => {
                if (!percent || percent < 0.02) return null
                const r = (Number(innerRadius) + Number(outerRadius)) / 2
                const a = (-Number(midAngle) * Math.PI) / 180
                return (
                  <text x={Number(cx) + r * Math.cos(a)} y={Number(cy) + r * Math.sin(a)} fill="#fff" fontSize={11} fontWeight={600} textAnchor="middle" dominantBaseline="central">
                    {(percent * 100).toFixed(1)}%
                  </text>
                )
              }}
            >
              {data.map((d, i) => (
                <Cell key={d.name} fill={CHART_COLORS[i % CHART_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip formatter={(v) => count(Number(v))} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xs font-semibold text-text-muted">Total</span>
          <span className="text-2xl font-bold text-text!">{count(total)}</span>
        </div>
      </div>
      <ul className={side ? 'flex max-h-56 w-2/5 shrink-0 flex-col gap-1.5 overflow-y-auto text-xs text-text-muted' : 'mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-text-muted'}>
        {data.map((d, i) => (
          <li key={d.name} className="flex min-w-0 items-center gap-1.5" title={`${d.name}: ${count(d.value)}`}>
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />
            <span className={side ? 'truncate' : ''}>{d.name}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function TopStockChart() {
  const { data, isLoading } = useProductStockOverview()
  if (isLoading) return <p className="py-10 text-center text-sm text-text-faint">Loading…</p>
  if (!data?.top.length) return <p className="py-10 text-center text-sm text-text-faint">No data</p>
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data.top} layout="vertical" margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid horizontal={false} strokeDasharray="4 4" stroke="rgba(33,37,41,.08)" />
          <XAxis type="number" tick={{ fontSize: 11, fill: '#667085' }} tickFormatter={(v: number) => count(v)} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="code" width={120} interval={0} tick={{ fontSize: 11, fill: '#667085' }} axisLine={false} tickLine={false} />
          <Tooltip formatter={(v) => count(Number(v))} />
          <Bar dataKey="value" name="value" fill="#397db9" radius={4} barSize={13} isAnimationActive={false}>
            <LabelList dataKey="value" position="center" formatter={(v: unknown) => count(Number(v))} style={{ fontSize: 11, fontWeight: 600, fill: '#fff' }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

const Dot = ({ on, onText, offText }: { on: boolean; onText: string; offText: string }) => (
  <span title={on ? onText : offText} className={`inline-block h-2.5 w-2.5 rounded-full ${on ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'}`} />
)

function LatestTable({ type }: { type: 0 | 1 }) {
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: 15, q: '', sort: 'updated', dir: 'desc' })
  const { data, isLoading, isFetching, error, refetch } = useLatestProducts({ type, page: query.page, limit: query.per, search: query.q.trim(), sort: query.sort, dir: query.dir })
  const columns = useMemo<DataColumn<LatestProductRow>[]>(
    () => [
      { key: 'ref', header: 'Ref.', sort: 'ref', cell: (r) => <Link to={ROUTES.productDetail.replace(':id', String(r.id))} className="text-brand hover:underline whitespace-nowrap">{r.ref}</Link> },
      { key: 'label', header: 'Label', sort: 'label', cell: (r) => <span title={r.label}>{r.label.length > 42 ? `${r.label.slice(0, 42)}…` : r.label}</span> },
      { key: 'updated', header: 'Modification date', sort: 'updated', cell: (r) => r.updated },
      {
        key: 'price',
        header: 'Selling price',
        sort: 'price',
        num: true,
        cell: (r) => (r.price === null ? '—' : `${r.price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${r.priceIncTax ? 'Inc. tax' : 'Excl. tax'}`),
      },
      { key: 'tosell', header: 'Status', num: true, cell: (r) => <Dot on={r.toSell} onText="On sell" offText="Not on sell" /> },
      { key: 'tobuy', header: 'Purchase', num: true, cell: (r) => <Dot on={r.toBuy} onText="On buy" offText="Not on buy" /> },
    ],
    [],
  )
  return (
    <DataTable
      mode="server"
      columns={columns}
      rows={isLoading ? undefined : data?.rows}
      loading={isLoading}
      fetching={isFetching}
      error={error}
      onRetry={() => void refetch()}
      query={query}
      onQueryChange={setQuery}
      pageInfo={data ? { page: data.page, pages: data.pages, filtered: data.total } : undefined}
      perPageOptions={[15, 25, 50]}
      searchPlaceholder="Search…"
      getRowId={(r) => String(r.id)}
    />
  )
}

interface QuickLink {
  label: string
  to: string
  icon: Icon
}
const PRODUCT_LINKS: QuickLink[] = [
  { label: 'New product', to: ROUTES.productCreate, icon: PlusCircle },
  { label: 'Product list', to: ROUTES.productList, icon: List },
  { label: 'Product stocks', to: ROUTES.productStocks, icon: Warehouse },
  { label: 'Stocks by lot/serial', to: ROUTES.productStocksByLot, icon: Layers },
  { label: 'Lots/serials', to: ROUTES.lotsSerials, icon: Barcode },
  { label: 'Variant attributes', to: ROUTES.variantAttributes, icon: Network },
  { label: 'Products/Services Statistics', to: ROUTES.productStats, icon: BarChart2 },
  { label: 'Product price', to: ROUTES.productPriceUpdate, icon: Tags },
  { label: 'Product import wizard', to: ROUTES.productImport, icon: FileInput },
  { label: 'Tags/categories', to: ROUTES.productTags, icon: Folder },
]
const RECEPTION_LINKS: QuickLink[] = [
  { label: 'Receptions area', to: ROUTES.receptionsArea, icon: Truck },
  { label: 'New reception', to: ROUTES.receptionCreate, icon: PlusCircle },
  { label: 'Reception list', to: ROUTES.receptionList, icon: List },
  { label: 'Draft reception', to: ROUTES.receptionDraft, icon: File },
  { label: 'Validated reception', to: ROUTES.receptionValidated, icon: CheckCircle2 },
  { label: 'Processed', to: ROUTES.receptionProcessed, icon: Settings },
  { label: 'Reception statistics', to: ROUTES.receptionStatistics, icon: BarChart2 },
]
const SERVICE_LINKS: QuickLink[] = [
  { label: 'New service', to: ROUTES.serviceCreate, icon: PlusCircle },
  { label: 'Service list', to: ROUTES.serviceList, icon: List },
  { label: 'Service statistics', to: ROUTES.serviceStats, icon: BarChart2 },
  { label: 'Tags/categories', to: ROUTES.productTags, icon: Folder },
]
const report = (slug: string) => ROUTES.reportDetail.replace(':category', 'product-service').replace(':report', slug)
const REPORTS: QuickLink[] = [
  { label: 'Profit per product', to: report('profit-per-product'), icon: CircleArrowRight },
  { label: 'Best selling products', to: report('best-selling-products'), icon: CircleArrowRight },
  { label: 'Products/Services by popularity', to: report('products-services-by-popularity'), icon: CircleArrowRight },
  { label: 'Profit per service', to: report('profit-per-service'), icon: CircleArrowRight },
  { label: 'Best selling services', to: report('best-selling-services'), icon: CircleArrowRight },
]

function LinkGroup({ title, links }: { title?: string; links: QuickLink[] }) {
  return (
    <div className="mb-3 last:mb-0">
      {title && <p className="mb-1.5 text-[0.68rem] font-bold uppercase tracking-wider text-text-faint">{title}</p>}
      <ul className="grid grid-cols-1 gap-x-3 sm:grid-cols-3">
        {links.map((l) => (
          <li key={l.label} className="min-w-0 border-t border-border/60 first:border-t-0 sm:[&:nth-child(-n+3)]:border-t-0">
            <Link to={l.to} title={l.label} className="flex items-start gap-2 px-0.5 py-1.5 text-[0.8rem] leading-snug text-text-muted hover:text-brand">
              <l.icon size={13} className="mt-0.5 shrink-0 text-text-faint" />
              <span className="min-w-0 break-words">{l.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function ProductArea({ type = 0 }: { type?: 0 | 1 }) {
  const { data: summary, isLoading: summaryLoading } = useProductAreaSummary()
  const { data: categories, isLoading: categoriesLoading } = useCategories(0)

  const categoryData = useMemo(
    () =>
      (categories?.items ?? [])
        .filter((c) => c.itemCount > 0)
        .sort((a, b) => b.itemCount - a.itemCount)
        .map((c) => ({ name: c.label, value: c.itemCount })),
    [categories],
  )
  const money = summary ? `${summary.stock.stock_value_pmp.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${summary.currency}` : '—'
  const n = (v: number | undefined) => (v === undefined ? '—' : count(v))

  return (
    // the page fills the screen: the second row takes the height left under the charts (at least 400px), so the table's pager stays in view
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
          <Box size={20} className="text-brand" /> {type ? 'Services area' : 'Product area'}
        </h2>
        <div className="flex gap-2">
          <Link to={ROUTES.productCreate} className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand/90">
            <Plus size={16} /> New product
          </Link>
          <Link to={ROUTES.serviceCreate} className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand/90">
            <Plus size={16} /> New service
          </Link>
        </div>
      </div>

      <div className="grid shrink-0 grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
        <Tile to={ROUTES.productList} title="Products" value={n(summary?.counts.products)} sub="Total products" icon={Package} tone="blue" />
        <Tile to={ROUTES.serviceList} title="Services" value={n(summary?.counts.services)} sub="Total services" icon={Cog} tone="grey" />
        <Tile to={ROUTES.productList} title="On sale" value={n(summary?.counts.to_sell)} sub="Products and services on sale" icon={Tags} tone="green" />
        <Tile to={ROUTES.productStocks} title="Out of stock" value={n(summary?.stock.out_of_stock)} sub={`${n(summary?.stock.below_alert)} Low stock alert`} icon={TriangleAlert} tone="red" />
        <Tile to={ROUTES.productStocks} title="Stock value" value={money} sub="Stock value (excl. tax)" icon={Warehouse} tone="cyan" />
        <Tile to={ROUTES.productTags} title="Tags/categories" value={n(summary?.categories)} sub="Product categories" icon={FolderTree} tone="amber" />
      </div>

      {/* Row 1: the three charts side by side, one height. Row 2: the latest list beside quick links and reports, sized to the screen;
          the list and the links column scroll inside themselves (the list keeps its header and pager in view). */}
      <div className="grid shrink-0 grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        <Panel icon={BarChart3} title="Top 10 products by stock value" bodyClass="flex flex-col justify-center p-3">
          <TopStockChart />
        </Panel>
        <Panel icon={PieChartIcon} title="Product/Service ratio" bodyClass="flex flex-col justify-center p-4">
          <Donut
            loading={summaryLoading}
            data={[
              { name: 'Products', value: summary?.counts.products ?? 0 },
              { name: 'Services', value: summary?.counts.services ?? 0 },
            ]}
          />
        </Panel>
        <Panel icon={FolderTree} title="Category distribution" bodyClass="flex flex-col justify-center p-4">
          <Donut data={categoryData} loading={categoriesLoading} legend="right" />
        </Panel>
      </div>

      <div className="grid shrink-0 grid-cols-1 gap-3 lg:min-h-[400px] lg:shrink lg:flex-1 lg:grid-cols-3 lg:grid-rows-[minmax(0,1fr)]">
        <Panel
          icon={History}
          title={type ? 'Latest 15 recorded services' : 'Latest 15 recorded products'}
          className="lg:col-span-2"
          bodyClass="relative flex h-[520px] flex-col lg:h-auto"
          action={
            <Link to={type ? ROUTES.serviceList : ROUTES.productList} className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-text-muted hover:text-brand">
              Full list <ArrowRight size={14} />
            </Link>
          }
        >
          {/* out of the flow on wide screens, so the rows never make the row taller than the screen; the list's own frame is dropped */}
          <div className="flex min-h-0 flex-1 flex-col lg:absolute lg:inset-0 [&>section]:rounded-none [&>section]:border-0">
            <LatestTable key={type} type={type} />
          </div>
        </Panel>
        <div className="soft-scrollbar flex min-h-0 min-w-0 flex-col gap-3 lg:overflow-y-auto">
          <Panel icon={Zap} title="Quick links" className="!h-auto shrink-0">
            {type ? (
              <LinkGroup title="Services" links={SERVICE_LINKS} />
            ) : (
              <>
                <LinkGroup title="Products" links={PRODUCT_LINKS} />
                <LinkGroup title="Receptions" links={RECEPTION_LINKS} />
              </>
            )}
          </Panel>
          <Panel icon={LineChart} title="Reports" className="!h-auto shrink-0 lg:flex-1">
            <LinkGroup links={REPORTS} />
          </Panel>
        </div>
      </div>
    </div>
  )
}
