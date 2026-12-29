import { useMemo, useState } from 'react'
import { InBanner, BannerNote } from '../../../shared/components/layout/bannerSlot'
import { Link } from 'react-router-dom'
import { Plus, Tag, TriangleAlert } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { StatusTabs } from '../../../shared/components/StatusTabs'
import { formatMoney } from '../../../utils/format'
import { ROUTES } from '../../../routes'
import { useAllProductsRich, useProductRows, useZraEnabled, type ProductRow, type ProductsSummary, type RichProductRow } from '../products.queries'
import { useProductFormOptions } from '../productFormOptions.queries'
import { ProductAvatar } from './ProductAvatar'
import { ProductDetailPanel } from './ProductDetailPanel'
import { DEFAULT_PRODUCT_FILTERS, activeFilterCount, matchesProductFilters, type ProductFilters } from '../productFilters'

const PAGE_SIZE_OPTIONS = [15, 25, 50, 100]
const SELECT = 'rounded-md border border-input-border bg-input-bg px-2 py-1.5 text-sm text-text'

// The live Products & Services page (product/js/all-products.js on newecuenta, read 9 Dec 2026): ONE list of products and services with the shared
// status tabs (the list script's default segments: they filter nothing, every value returns the same 116 rows), four dropdowns (Product type:
// All types / Products / Services / RRP, Nature, Stock, On sell), and the search "Search ref, label, barcode, ZRA id". Both menu entries, Product
// List and Service List, open this same page; since the 29 Dec 2026 check live starts the Product type select on the menu's type (Product List
// type=0 "Products", 118 of 141; Service List type=1 "Services"), sorts on the record id (init sort rowid desc) and only Product and Created sort.
const STATUS_TABS = [
  { key: '', label: 'All' },
  { key: '0', label: 'Draft' },
  { key: '1', label: 'Validated' },
  { key: '8', label: 'Paid' },
  { key: '9', label: 'Unpaid' },
  { key: '3', label: 'Abandoned' },
]

type Kind = 'all' | 'product' | 'service' | 'rrp'

// the Nature choices in the live dropdown's order and wording
const NATURE_CHOICES = [
  { value: '1', label: 'Raw Material' },
  { value: '2', label: 'Finished' },
  { value: '3', label: 'Service' },
]

// The live list prints dates as "02 Nov 2026"; the rich row carries "2,Nov 2026".
const prettyDate = (d: string | undefined) => (d ? d.replace(',', ' ').padStart(11, '0') : '')
// The live Selling Price column follows the price's stored base (re-checked 28 Dec 2026 on the first 15 live rows against product/fapi/list.php):
// price_base_type TTC prints price_ttc "Incl. VAT" (RM-106: ZMW 1,160.00 Incl. VAT), HT prints price "Excl. VAT" (SVC-SERVICE1: ZMW 12.00 Excl. VAT),
// for products and services alike. (On 9 Dec the live list still chose by type.)
const sellingPrice = (p: ProductRow) => (p.priceBaseType === 'TTC' ? { amount: p.priceInclTax, label: 'Incl. VAT' } : { amount: p.priceExclTax, label: 'Excl. VAT' })
const natureLabel = (rich: RichProductRow | undefined, p: ProductRow) => {
  const n = rich?.nature || (p.type === 'service' ? 'Service' : '')
  return n === 'Finished Product' ? 'Finished' : n
}

function searchMatches(p: ProductRow, query: string) {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return [p.ref, p.label, p.barcode, p.zraId ?? ''].some((field) => field.toLowerCase().includes(q))
}

// The live list's badges (all-products.js badge-outline theme-*): live erp-soft.css turns every theme-* badge into a
// soft tint with the hue as text and a faint border, so Disabled / VAT "A" read as grey chips, Finished as green.
function Badge({ children, tone }: { children: string; tone: 'ok' | 'muted' | 'info' | 'warn' | 'outline' }) {
  const cls =
    tone === 'ok' ? 'bg-success-bg text-success-fg border-success/30' : tone === 'warn' ? 'bg-warning-bg text-warning-fg border-warning-border/60' : tone === 'info' ? 'bg-info-bg text-info-fg border-info-fg/30' : 'bg-neutral-bg text-neutral-fg border-border/60'
  return <span className={`inline-block rounded-full border px-2 py-0.5 text-xs font-medium ${cls}`}>{children}</span>
}

function Kpi({ label, value, caption }: { label: string; value: string; caption: string }) {
  return (
    <Card className="!p-2 !flex-col gap-0.5">
      <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">{label}</p>
      <p className="text-base font-bold leading-tight text-text!">{value}</p>
      <p className="text-xs text-text-faint">{caption}</p>
    </Card>
  )
}

/** `createPath`: where "New" goes (the Service List entry creates a service) */
export function ProductsList({ summary, createPath = ROUTES.productCreate, initialKind = 'product' }: { summary: ProductsSummary; createPath?: string; initialKind?: 'product' | 'service' }) {
  const [kind, setKind] = useState<Kind>(initialKind)
  const [segment, setSegment] = useState('')
  const [filters, setFilters] = useState<ProductFilters>(DEFAULT_PRODUCT_FILTERS)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const { data: all } = useProductRows()
  const { data: richProducts } = useAllProductsRich(0)
  const { data: richServices } = useAllProductsRich(1)
  const { data: formOptions } = useProductFormOptions()
  const { data: zraEnabled = false } = useZraEnabled(summary.products[0]?.id)
  const currency = all?.currency || summary.currency

  // products and services: the live page lists both. Newest record first, so that rows created at the same moment keep the live page's order
  // (it sorts on the record id; the table keeps this order between equal dates).
  const items = useMemo(() => [...(all?.rows ?? summary.products)].sort((a, b) => Number(b.id) - Number(a.id)), [all, summary.products])
  const richByRef = useMemo(() => {
    const map = new Map<string, RichProductRow>()
    richProducts?.forEach((r) => map.set(r.ref, r))
    richServices?.forEach((r) => map.set(r.ref, r))
    return map
  }, [richProducts, richServices])
  const categoryLabelById = useMemo(() => {
    const map = new Map<string, string>()
    formOptions?.categories.forEach((c) => map.set(c.value, c.label))
    return map
  }, [formOptions])

  const rows = useMemo(
    () =>
      items.filter((p) => {
        if (kind === 'product' && p.type !== 'product') return false
        if (kind === 'service' && p.type !== 'service') return false
        return matchesProductFilters(p, richByRef.get(p.ref), filters, categoryLabelById)
      }),
    [items, kind, filters, richByRef, categoryLabelById],
  )

  // the live KPI cards, counted from the rows
  const rich = [...richByRef.values()]
  const nature = (label: string) => rich.filter((r) => r.nature === label).length
  const succeeded = rich.filter((r) => /succeeded/i.test(r.zraStatus)).length
  const inStock = rich.filter((r) => r.stockPhysical > 0).length
  const negative = rich.filter((r) => r.stockPhysical < 0).length
  const lots = rich.filter((r) => (r.toBatch ?? 0) > 0).length
  const uom = rich.filter((r) => r.hasUnit).length

  const patchFilters = (patch: Partial<ProductFilters>) => setFilters((f) => ({ ...f, ...patch }))
  const clearAll = () => {
    setKind('all')
    setSegment('')
    setFilters(DEFAULT_PRODUCT_FILTERS)
  }

  const columns = useMemo<DataColumn<ProductRow>[]>(
    () => [
      {
        key: 'product',
        header: 'Product',
        sort: true,
        value: (p) => p.label,
        cell: (p) => (
          <Link to={ROUTES.productDetail.replace(':id', p.id)} onClick={(e) => e.stopPropagation()} className="group flex items-center gap-2">
            <ProductAvatar kind={p.type} zraOk={richByRef.get(p.ref)?.zraOk} />
            {/* name over the ref, as on the live list */}
            <span className="flex min-w-0 flex-col leading-tight">
              <span className="font-medium text-brand group-hover:underline">{p.label}</span>
              <span className="whitespace-nowrap text-xs text-text-faint">Ref: {p.ref}</span>
            </span>
          </Link>
        ),
      },
      {
        key: 'category',
        header: 'Category',
        value: (p) => richByRef.get(p.ref)?.category ?? '',
        cell: (p) => {
          const category = richByRef.get(p.ref)?.category
          if (!category) return <span className="text-text-faint">—</span>
          return (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-text-muted">
              <Tag size={13} fill="currentColor" className="shrink-0 text-brand" aria-hidden="true" /> {category}
            </span>
          )
        },
      },
      {
        key: 'nature',
        header: 'Nature',
        fit: true,
        value: (p) => natureLabel(richByRef.get(p.ref), p),
        cell: (p) => {
          // all-products.js natureBadge: Raw Material warning, Finished success, Service info
          const n = natureLabel(richByRef.get(p.ref), p)
          return n ? <Badge tone={n === 'Raw Material' ? 'warn' : n === 'Service' ? 'info' : 'ok'}>{n}</Badge> : <span className="text-text-faint">—</span>
        },
      },
      { key: 'vatCode', header: 'VAT Code', fit: true, value: (p) => richByRef.get(p.ref)?.vatCode ?? '', cell: (p) => { const v = richByRef.get(p.ref)?.vatCode; return v ? <Badge tone="outline">{v}</Badge> : <span className="text-text-faint">—</span> } },
      {
        key: 'price',
        header: 'Selling Price',
        num: true,
        value: (p) => sellingPrice(p).amount,
        cell: (p) => {
          const price = sellingPrice(p)
          return (
            <span className="whitespace-nowrap font-semibold">
              {currency} {formatMoney(price.amount)} <span className="text-xs font-normal text-text-muted">{price.label}</span>
            </span>
          )
        },
      },
      {
        key: 'stock',
        header: 'Stock',
        value: (p) => richByRef.get(p.ref)?.stockPhysical ?? p.stock,
        cell: (p) => {
          const r = richByRef.get(p.ref)
          if (!r) return <span className="tabular-nums text-text-muted">{p.stock}</span>
          // as allproducts_ajax.php draws it (29 Dec 2026): the figure over "res N · des N" for products and services alike; red when negative,
          // warning up to the desired stock, success above it; the warning sign only when an alert level is set and the stock is below it
          const tone = r.stockPhysical < 0 ? 'text-danger' : r.stockPhysical <= r.stockDesired ? 'text-warning-fg' : 'text-success'
          return (
            <span className="flex flex-col whitespace-nowrap">
              <span className={`inline-flex items-center gap-1 font-semibold tabular-nums ${tone}`}>
                {r.stockAlert !== null && r.stockPhysical < r.stockAlert && <TriangleAlert size={13} role="img" aria-label="Stock lower than limit" />}
                {r.stockPhysical}
              </span>
              <span className="text-xs text-text-faint">
                Res {r.stockReserved} · Des {r.stockDesired}
              </span>
            </span>
          )
        },
      },
      { key: 'classification', header: 'Classification', value: (p) => richByRef.get(p.ref)?.classification ?? '', cell: (p) => <span className="whitespace-nowrap text-text-muted">{richByRef.get(p.ref)?.classification || '—'}</span> },
      { key: 'lotStatus', header: 'Lot Status', fit: true, value: (p) => richByRef.get(p.ref)?.lotStatus ?? '', cell: (p) => { const v = richByRef.get(p.ref)?.lotStatus; return v ? <Badge tone={/lot/i.test(v) && !/disabled/i.test(v) ? 'ok' : 'muted'}>{v}</Badge> : <span className="text-text-faint">—</span> } },
      { key: 'country', header: 'Country', value: (p) => richByRef.get(p.ref)?.country ?? '', cell: (p) => <span className="whitespace-nowrap text-text-muted">{richByRef.get(p.ref)?.country || '—'}</span> },
      { key: 'created', header: 'Created', sort: true, fit: true, value: (p) => richByRef.get(p.ref)?.createdAt ?? 0, cell: (p) => <span className="whitespace-nowrap text-text-muted">{prettyDate(richByRef.get(p.ref)?.createdDate) || '—'}</span> },
    ],
    [richByRef, currency],
  )

  return (
    // -m-6 + flex-1 flex-col: same pattern as ThirdPartyList.tsx / StickyFormShell.tsx.
    <div className="-m-6 flex-1 flex flex-col min-h-0">
      <InBanner>
        <Link to={createPath} className="flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-sm font-medium text-white hover:bg-brand-hover">
          <Plus size={14} /> New
        </Link>
      </InBanner>
      <BannerNote>Catalog with ZRA classification, stock and pricing.</BannerNote>

      <div className="flex-1 flex flex-col min-h-0 space-y-2 px-6 py-2">
        {/* the clicked row's record, above the cards as on the live page */}
        {expandedId && <ProductDetailPanel key={expandedId} productId={expandedId} currency={currency} onClose={() => setExpandedId(null)} />}
        <div className="grid shrink-0 grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Kpi label="Products & Services" value={String(rows.length)} caption={`of ${summary.totalProducts + summary.totalServices} in entity`} />
          {zraEnabled && <Kpi label="ZRA" value={`${succeeded} / ${rich.length - succeeded}`} caption="succeeded / pending" />}
          <Kpi label="Nature" value={`${nature('Raw Material')} / ${nature('Finished Product')} / ${nature('Service')}`} caption="raw / finished / service" />
          <Kpi label="Stock" value={`${inStock} / ${negative}`} caption="in stock / negative" />
          <Kpi label="Lot tracking" value={`${lots} / ${rich.length - lots}`} caption="lot / non-lot" />
          <Kpi label="UOM" value={`${uom} / ${rich.length - uom}`} caption="uom / non-uom" />
        </div>

        {/* keeps a few rows in view when the panel is open on a short window: the page scrolls instead */}
        <div className="flex min-h-96 flex-1 flex-col">
          <DataTable
            mode="client"
            columns={columns}
            rows={all || summary.products.length ? rows : undefined}
            loading={!all && summary.products.length === 0}
            initialQuery={{ per: PAGE_SIZE_OPTIONS[0] }}
            perPageOptions={PAGE_SIZE_OPTIONS}
            searchPlaceholder="Search ref, label, barcode, ZRA id"
            searchMatch={searchMatches}
            getRowId={(p) => p.id}
            emptyTitle={items.length === 0 ? 'No Data Available In Table' : 'No product or service matches'}
            onRowClick={(p) => setExpandedId((cur) => (cur === p.id ? null : p.id))}
            rowClassName={(p) => (expandedId === p.id ? 'bg-surface-hover' : '')}
            canClear={Boolean(kind !== 'all' || segment || activeFilterCount(filters) > 0)}
            onClear={clearAll}
            leading={
              <StatusTabs
                tabs={STATUS_TABS}
                value={segment}
                onChange={setSegment}
                label="Status tabs"
              />
          }
          filters={
            <>
              <select
                aria-label="Product type"
                value={kind}
                onChange={(e) => {
                  const next = e.target.value as Kind
                  setKind(next)
                  patchFilters({ isRrp: next === 'rrp' })
                }}
                className={SELECT}
              >
                <option value="all">All types</option>
                <option value="product">Products</option>
                <option value="service">Services</option>
                <option value="rrp">RRP</option>
              </select>
              <select aria-label="Nature" value={filters.finished} onChange={(e) => patchFilters({ finished: e.target.value as ProductFilters['finished'] })} className={SELECT}>
                <option value="-1">All natures</option>
                {NATURE_CHOICES.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <select aria-label="Stock" value={filters.stockFilter} onChange={(e) => patchFilters({ stockFilter: e.target.value as ProductFilters['stockFilter'] })} className={SELECT}>
                <option value="-1">Stock</option>
                <option value="1">Negative</option>
                <option value="2">Empty</option>
                <option value="3">In stock</option>
              </select>
              <select aria-label="On sell" value={filters.tosell} onChange={(e) => patchFilters({ tosell: e.target.value as ProductFilters['tosell'] })} className={SELECT}>
                <option value="-1">On sell</option>
                <option value="1">On sell</option>
                <option value="0">Not on sell</option>
              </select>
            </>
          }
          exportTitle="Product List"
          exportFormats={['pdf', 'csv']}
          exportData={(list) => ({
            headers: columns.map((c) => String(c.header)),
            rows: list.map((p) => {
              const r = richByRef.get(p.ref)
              return [
                `${p.label} (Ref: ${p.ref})`,
                r?.category ?? '',
                natureLabel(r, p),
                r?.vatCode ?? '',
                `${currency} ${formatMoney(sellingPrice(p).amount)} ${sellingPrice(p).label}`,
                String(r?.stockPhysical ?? p.stock),
                r?.classification ?? '',
                r?.lotStatus ?? '',
                r?.country ?? '',
                prettyDate(r?.createdDate),
              ]
            }),
          })}
        />
        </div>
      </div>
    </div>
  )
}
