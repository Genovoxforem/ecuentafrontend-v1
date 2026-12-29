import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ChevronLeft,
  ChevronRight,
  X,
  Package,
  Info,
  History,
  Eye,
  SquarePen,
  Copy,
  Tag,
  Trash2,
  Users,
  Truck,
  MapPin,
  Calendar,
  BarChart2,
} from 'lucide-react'
import JsBarcode from 'jsbarcode'
import { useQuery } from '@tanstack/react-query'
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts'
import { fapiGet } from '../../../api/fapiEnvelope'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { ProductHeroImage } from './ProductHeroImage'
import { useTheme } from '../../../context/ThemeContext'
import { ROUTES } from '../../../routes'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { formatMoney, formatNumber, formatDateTimeAmPm } from '../../../utils/format'
import { NATURE_OPTIONS, WEIGHT_UNITS, SIZE_UNITS, SURFACE_UNITS, VOLUME_UNITS } from '../productConstants'
import { LegacyLoadingCard, LegacyErrorCard } from './LegacyReportStates'
import {
  useProductDetail,
  useZraEnabled,
  useAccountNames,
  useProductDocuments,
  useProductDashboard,
  useDeleteProduct,
  useDuplicateProduct,
} from '../products.queries'
import {
  Field,
  FieldRow,
  SectionHeader,
  StatusPill,
  modalInputCls,
  visibleProductTabs,
  TABS,
  sameOriginPath,
  type Tab,
} from './ProductDetailShared'

// Non-default tabs (Selling Prices, Stock, UOM, Supplier Prices, Variants,
// Composition, Statistics, Invoice Stats, Notes, Documents, Events)
// are lazy-loaded from a separate chunk — only the active tab's code
// downloads, cutting the initial ProductDetail chunk significantly.
// ProductTab stays inline (it's the default, always visible).
const LazyTabRenderer = lazy(() => import('./ProductDetailTabs').then((m) => ({ default: m.LazyTabRenderer })))

// Matches legacy's primary/overflow tab split (product/card.php's own
// rendered tab bar): 7 primary + 6 "More..." tabs. Icons are a redesign
// addition (legacy's own primary tab bar has none - only the More...
// dropdown does) for visual consistency between the two.
// Same set/order/labels as the reference page's own tab bar
// (productinfo/index.php, backed by productinfo/json/tabs.json): Product
// Card, Selling Prices, Supplier Prices, Stock, UOM, Variants, Composition,
// Statistics, Invoice Stats, Notes, Documents, Events. Each label maps to
// the same underlying data/component (e.g. variant_api.php uses the same
// ProductCombination class as "Product Combinations").
// That reference has no "Margins" tab, so there is none here either. The live product list and product/card.php's own "Product" tab both
// open productinfo/index.php (checked 28 Dec 2026), so it is the page this one copies, not product/card.php.

// Scannable barcode, rendered client-side from the product's barcode value
// via jsbarcode (CODE128 - matches product.barcodeType, "Code 128").
// lineColor: 'currentColor' lets the SVG inherit the wrapper's text color so
// it stays legible in both themes without a second color prop to keep in
// sync. width is the bar-thickness multiplier, not a pixel target -
// jsbarcode derives the SVG's rendered width from the encoded value's
// module count × this. Thinner bars (a lower value) read as a barcode at
// small sizes rather than chunky/blocky bars at a compact height.
function ProductBarcodeGraphic({ value, height = 28, width = 1 }: { value: string; height?: number; width?: number }) {
  const ref = useRef<SVGSVGElement>(null)
  useEffect(() => {
    if (!ref.current || !value) return
    try {
      JsBarcode(ref.current, value, {
        format: 'CODE128',
        displayValue: false,
        height,
        width,
        margin: 0,
        background: 'transparent',
        lineColor: 'currentColor',
      })
    } catch {
      // Value has a character CODE128 can't encode - leave the SVG empty
      // rather than crash the whole detail page over a cosmetic element.
    }
  }, [value, height, width])
  if (!value) return null
  return <svg ref={ref} className="text-text! shrink-0" />
}


export function ProductDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { theme } = useTheme()
  const isBlueMetal = theme === 'blue-metal'
  const { data: product, isLoading, isError, error } = useProductDetail(id)
  const deleteProduct = useDeleteProduct()
  const duplicateProduct = useDuplicateProduct()
  const confirm = useConfirm()
  const [actionError, setActionError] = useState('')
  const [cloneOpen, setCloneOpen] = useState(false)
  // ?tab=Stock opens that tab (the Reports Center tables link a product to its stock page)
  const [searchParams] = useSearchParams()
  const [requestedTab, setTab] = useState<Tab>(() => (TABS.find((t) => t.label === searchParams.get('tab'))?.label as Tab | undefined) ?? 'Product Card')
  // Fetched here (not just inside LinkedFilesTab) so its real file count can
  // badge the "Documents" tab button, matching legacy's own file-count badge
  // there - same query, react-query just
  // reuses the cached result when the tab itself is opened, no duplicate call.
  const { data: documents } = useProductDocuments(id)

  // English country name from the real ISO code (llx_c_country.code) via the
  // browser's own Intl.DisplayNames - the DB's own `label` column is French
  // ("Zambie"), so this isn't a guess, just a locale-correct rendering of a
  // real stored code. Falls back to the raw DB label if the code is missing
  // or unrecognized. Declared before the loading/error early returns below
  // to keep hook-call order stable across renders (Rules of Hooks).
  const originLabel = useMemo(() => {
    if (!product) return ''
    if (product.originCountryCode) {
      try {
        const name = new Intl.DisplayNames(['en'], { type: 'region' }).of(product.originCountryCode)
        if (name) return name
      } catch {
        // Invalid/unsupported region code - fall through to the raw DB label.
      }
    }
    return product.originCountry
  }, [product])

  if (isLoading) {
    return (
      <div className="-m-6 flex-1 flex items-center justify-center">
        <p className="text-sm text-text-muted">Loading...</p>
      </div>
    )
  }

  if (isError || !product) {
    return (
      <div className="-m-6 flex-1 flex flex-col items-center justify-center gap-3">
        <p className="text-sm text-text-muted">{isError && error instanceof Error ? error.message : `No product found for id "${id}".`}</p>
        <Link to={ROUTES.productList} className="text-sm text-brand hover:underline">
          Back to Products list
        </Link>
      </div>
    )
  }

  // Live: confirmDialog('Delete this product? This cannot be undone.'), then back to the product list.
  async function handleDelete() {
    const confirmed = await confirm({
      title: 'Delete Product',
      message: 'Delete this product? This cannot be undone.',
    })
    if (!confirmed) return
    setActionError('')
    deleteProduct.mutate(id!, {
      onSuccess: () => navigate(ROUTES.productList),
      onError: (err) => setActionError(err instanceof Error ? err.message : 'Failed to delete product'),
    })
  }

  // Live Clone dialog: the copy opens once it is made, as live does.
  function handleClone(ref: string, label: string) {
    setActionError('')
    duplicateProduct.mutate(
      { id: id!, ref, label, originalLabel: product!.label },
      {
        onSuccess: (result) => {
          setCloneOpen(false)
          if (result.labelError) setActionError(`Cloned as ${result.ref}, but the new label was not stored: ${result.labelError}`)
          navigate(ROUTES.productDetail.replace(':id', String(result.id)))
        },
      },
    )
  }

  // The tabs this product shows (legacy hides Selling Prices / Supplier Prices / Stock by the product's flags); a tab it hides, asked for
  // by ?tab= or left selected after the product changed, falls back to the Product Card.
  const tabs = visibleProductTabs(product)
  const tab: Tab = tabs.some((t) => t.label === requestedTab) ? requestedTab : 'Product Card'

  return (
    <div className="-m-6 flex-1 flex flex-col min-h-0 overflow-x-hidden">
      <div className="sticky -top-6 z-10 flex items-center justify-between gap-3 border-b border-border bg-white p-2.5 dark:bg-gray-950">
        <Link to={ROUTES.productList} className="flex items-center gap-1.5 text-sm text-text-faint hover:text-text" title="Back to list">
          <ChevronLeft size={18} /> Products
        </Link>
        <Link to={ROUTES.productList} className="p-1.5 rounded-md text-text-faint hover:bg-surface-hover hover:text-text" title="Close">
          <X size={18} />
        </Link>
      </div>

      <div className="sticky top-0 z-10 bg-white dark:bg-gray-950">
          {/* Hero + tab bar are ONE card now, not two stacked with a
              gap between them - the hero's own bottom border is what separates
              it from the tab bar, matching a single continuous panel instead
              of two separate boxes. Card itself goes !p-0 so the tab bar/
              content (which already assumed edge-to-edge placement) aren't
              double-padded; the hero section gets its own p-4 wrapper instead. */}
          <Card className="!h-auto !p-0 overflow-hidden !border-0 !rounded-none">
          {/* The productinfo/index.php header (checked 28 Dec 2026): photo, name, "SKU <ref>", then type, country and creation date; on the
              right the four icon buttons Modify / Clone / Delete / Back to list over the For sale and For purchase badges. No price or stock
              chips and no barcode here (the barcode is in About). */}
          <div className="flex flex-wrap items-start justify-between gap-4 p-3 border-b border-border">
          <div className="flex items-center gap-4 min-w-[240px] flex-1">
            <ProductHeroImage
              src={product.hasImage && product.imageUrl ? sameOriginPath(product.imageUrl) : undefined}
              name={product.label}
              fallbackRounded={isBlueMetal ? 'full' : 'lg'}
              fallbackColor={isBlueMetal ? 'bg-teal-600' : 'bg-brand'}
            />
            <div className="space-y-1 pt-0.5 min-w-0">
              <h2 className="text-base font-bold text-text!">{product.label}</h2>
              <p className="text-sm">
                <span className="text-text-faint">SKU</span> <span className="font-semibold text-text!">{product.ref}</span>
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-faint">
                <span className="flex items-center gap-1">
                  <Package size={12} /> {product.type === 'service' ? 'Service' : 'Product'}
                </span>
                {originLabel && (
                  <span className="flex items-center gap-1">
                    <MapPin size={12} /> {product.originCountryCode ? `${product.originCountryCode} - ${originLabel}` : originLabel}
                  </span>
                )}
                {product.createdAt && (
                  <span className="flex items-center gap-1">
                    <Calendar size={12} /> Creation date {formatDateTimeAmPm(product.createdAt)}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col items-end gap-2 shrink-0">
            <div className="flex items-center gap-1">
              {/* Modify opens ProductEditForm.tsx (the native rebuild of productinfo/api/edit_wizard.php); Clone and Delete call
                  product/fapi/product.php (not run on live). */}
              <Link to={ROUTES.productEdit.replace(':id', id ?? '')} title="Modify" aria-label="Modify" className={HEAD_BTN}>
                <SquarePen size={15} />
              </Link>
              <button type="button" onClick={() => setCloneOpen(true)} disabled={duplicateProduct.isPending} title="Clone" aria-label="Clone" className={HEAD_BTN}>
                <Copy size={15} />
              </button>
              <button type="button" onClick={handleDelete} disabled={deleteProduct.isPending} title="Delete" aria-label="Delete" className={`${HEAD_BTN} hover:!text-danger`}>
                <Trash2 size={15} />
              </button>
              <Link to={ROUTES.productList} title="Back to list" aria-label="Back to list" className={HEAD_BTN}>
                <X size={15} />
              </Link>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <StatusPill active={product.forSale} activeLabel="For sale" inactiveLabel="Not for sale" tone="info" />
              <StatusPill active={product.forPurchase} activeLabel="For purchase" inactiveLabel="Not for purchase" tone="info" />
            </div>
          </div>
          </div>

          <div className="border-t border-border">
            <div className="flex flex-wrap items-center gap-0 -mx-6 px-6">
              {tabs.map(({ label: t, icon: Icon }) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={`flex items-center gap-1.5 shrink-0 px-3 py-2.5 text-sm font-medium border-b-3 cursor-pointer -mb-px whitespace-nowrap transition-colors ${
                    tab === t ? 'border-brand text-brand' : 'border-transparent text-text-muted hover:text-text hover:border-border'
                  }`}
                >
                  <Icon size={14} className="shrink-0" /> {t}
                  {t === 'Documents' && !!documents?.count && (
                    <span className="shrink-0 inline-flex items-center justify-center min-w-[1.1rem] h-[1.1rem] px-1 rounded-full bg-danger text-white text-xs font-semibold">
                      {documents.count}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </Card>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-6 py-4 space-y-4 no-scrollbar">
        {actionError && <p className="text-sm text-danger mt-2">{actionError}</p>}

        {/* Content is its own section now, separate from the hero+tab-bar
            card above (space-y-4 on the parent gives the real visible gap
            between them) rather than packed into the same card.
            Product Card/Notes/Statistics render directly, no shared wrapper -
            each already carries its own card styling internally (Product
            Card's About/Pricing/Product Accountancy/Overview/Timeline/
            Connections/Teams; Notes' own Card; Statistics' grid of
            per-metric Cards).
            Wrapping any of those in another Card here would nest a card
            inside a card, which is exactly what silently disappeared for
            Activity Timeline earlier (same bg-surface-alt as its parent,
            border and fill both blending in) - this avoids repeating that.
            Every remaining tab is a bare table with no card of its own, so
            it still gets one shared Card, same as before the hero/tab-bar
            merge. */}
        {tab === 'Product Card' && <ProductTab product={product} id={id} />}
        {tab !== 'Product Card' && (
          <Suspense fallback={<LegacyLoadingCard label='Loading…' />}>
            <LazyTabRenderer tab={tab} id={id} />
          </Suspense>
        )}
      </div>
      {cloneOpen && (
        <CloneDialog
          product={product}
          pending={duplicateProduct.isPending}
          error={duplicateProduct.error instanceof Error ? duplicateProduct.error.message : duplicateProduct.isError ? 'Failed to clone product' : ''}
          onCancel={() => {
            setCloneOpen(false)
            duplicateProduct.reset()
          }}
          onClone={handleClone}
        />
      )}
    </div>
  )
}

const HEAD_BTN =
  'inline-flex items-center justify-center w-8 h-8 rounded-md border border-border text-text-muted hover:bg-surface-hover hover:text-text disabled:opacity-60'

// The live "Clone Product" dialog: New Reference (ref + "_COPY") and New Label (label + " (copy)"), Cancel / Clone; an empty reference
// answers "Reference is required", as live.
function CloneDialog({
  product,
  pending,
  error,
  onCancel,
  onClone,
}: {
  product: { ref: string; label: string }
  pending: boolean
  error: string
  onCancel: () => void
  onClone: (ref: string, label: string) => void
}) {
  const [ref, setRef] = useState(`${product.ref}_COPY`)
  const [label, setLabel] = useState(`${product.label} (copy)`)
  const [missing, setMissing] = useState(false)
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-20" role="dialog" aria-modal="true" aria-label="Clone Product">
      <Card className="!h-auto w-full max-w-md">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-lg font-semibold text-text!">Clone Product</p>
          <button type="button" onClick={onCancel} aria-label="Close" className="text-text-muted hover:text-text">
            <X size={18} />
          </button>
        </div>
        <label className="mb-3 block">
          <span className="mb-1 block text-sm text-text-muted">New Reference</span>
          <input
            value={ref}
            onChange={(e) => {
              setRef(e.target.value)
              setMissing(false)
            }}
            autoComplete="off"
            className={modalInputCls}
          />
        </label>
        <label className="mb-3 block">
          <span className="mb-1 block text-sm text-text-muted">New Label</span>
          <input value={label} onChange={(e) => setLabel(e.target.value)} autoComplete="off" className={modalInputCls} />
        </label>
        {missing && <p className="text-sm text-danger">Reference is required</p>}
        {error && <p className="text-sm text-danger">{error}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="px-3 py-1.5 rounded-md border border-border text-sm text-text-muted hover:bg-surface-hover">
            Cancel
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => (ref.trim() ? onClone(ref.trim(), label.trim()) : setMissing(true))}
            className="px-3 py-1.5 rounded-md bg-brand text-white text-sm font-medium hover:bg-brand-hover disabled:opacity-60"
          >
            {pending ? 'Cloning…' : 'Clone'}
          </button>
        </div>
      </Card>
    </div>
  )
}

// The Product Card tab of productinfo/index.php (the page the live product list opens; template productinfo_card-v3.js, checked
// 28 Dec 2026): on the left one panel with About, Pricing and Overview as label / value rows, in the live order and wording; on the right
// the Sales & purchase trend, the Activity Timeline, Connections (Customers) and Teams (Vendors).
function ProductTab({ product, id }: { product: ReturnType<typeof useProductDetail>['data'] & object; id: string | undefined }) {
  const hasAccountCodes = !!(product.accountancySell || product.accountancySellExport || product.accountancyBuy || product.accountancyBuyExport)
  const { data: accountNames } = useAccountNames(hasAccountCodes)
  const { data: zraEnabled } = useZraEnabled(id)
  const account = (code: string) => (code && accountNames?.get(code) ? `${code} - ${accountNames.get(code)}` : code)
  const withCurrency = (amount: number) => `${formatMoney(amount)}${product.currency ? ` ${product.currency}` : ''}`
  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-4 items-start">
      <Card className="!h-auto">
        <SectionHeader icon={Info} color="blue">
          About
        </SectionHeader>
        <div>
          <Field label="Type" value={product.type === 'service' ? 'Service' : 'Product'} />
          {/* The classic card draws Item Code and ZRA Updated Product Code only when the product has one, and the status row only
              while ZRA is on, saying "Pending" when the product has no status yet. */}
          {product.classification && <Field label="Item Code" value={product.classification} />}
          {product.zraId && <Field label="ZRA Updated Product Code" value={product.zraId} />}
          {zraEnabled !== false && (
            <FieldRow label="ZRA Updated Status">
              {/* productinfo_card.js: green only when the ZRA code is '000', red otherwise; the status text exactly as the backend gives it. */}
              <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-medium ${product.zraCode === '000' ? 'bg-success-bg text-success' : 'bg-danger-bg text-danger-fg'}`}>
                {product.zraStatus || 'Pending'}
              </span>
            </FieldRow>
          )}
          <FieldRow label="BaseUnit">
            {product.baseUnit ? <span className="inline-block px-2 py-0.5 rounded text-xs font-medium bg-info-bg text-info-fg">{product.baseUnit}</span> : '—'}
          </FieldRow>
          <FieldRow label="PackingUnit">
            {product.packingUnit ? <span className="inline-block px-2 py-0.5 rounded text-xs font-medium bg-neutral-bg text-neutral-fg">{product.packingUnit}</span> : '—'}
          </FieldRow>
          <Field label="Barcode type" value={product.barcodeType} />
          <FieldRow label="Barcode value">
            {product.barcode ? (
              <span className="inline-flex items-center gap-2">
                {product.barcode}
                <ProductBarcodeGraphic value={product.barcode} height={34} width={1.1} />
              </span>
            ) : (
              '—'
            )}
          </FieldRow>
          <Field label="Product Accountancy Sell Code" value={account(product.accountancySell)} />
          <Field label="Product Accountancy Sell Export Code" value={account(product.accountancySellExport)} />
          <Field label="Product Accountancy Buy Code" value={account(product.accountancyBuy)} />
          <Field label="Product Accountancy Buy Export Code" value={account(product.accountancyBuyExport)} />
          <Field label="Use lot/serial number" value={product.useLotSerial ? 'Yes (lot/serial used)' : 'No (lot/serial not used)'} />
          <Field label="Description" value={product.description} />
          <Field label="Public URL" value={product.publicUrl} />
          <Field label="Default warehouse" value={product.defaultWarehouse} />
          <Field label="RRP" value={withCurrency(product.rrp)} />
        </div>

        <div className="mt-5">
          <SectionHeader icon={Tag} color="green">
            Pricing
          </SectionHeader>
          <Field label="Price (HT)" value={withCurrency(product.priceExclTax)} />
          <Field label="Price (TTC)" value={withCurrency(product.priceInclTax)} />
          <Field label="Tax Rate" value={product.vatRatePct || product.vatCode ? `${product.vatRatePct.toFixed(3)}%${product.vatCode ? ` (${product.vatCode})` : ''}` : ''} />
          {/* product/fapi/get.php total_sold_qty / total_sold_amount; live reads its own session API and printed other figures for t001 on
              28 Dec 2026 (191 / 134,549.0102 against 198 / 146,717.85): a backend card. */}
          <Field label="Total Sold Qty" value={formatNumber(product.totalSoldQty)} />
          <Field label="Total Sold Amount" value={formatMoney(product.totalSoldAmount)} />
          <Field label="Manufacturer / Vendor" value={product.manufacturer} />
        </div>

        <div className="mt-5">
          <SectionHeader icon={Eye} color="amber">
            Overview
          </SectionHeader>
          <Field label="Nature of product" value={NATURE_OPTIONS.find((o) => o.value === String(product.finished))?.label ?? ''} />
          <Field label="Weight" value={formatDimension(product.weight, product.weightUnits, WEIGHT_UNITS)} />
          <Field
            label="Length x Width x Height"
            value={[product.length, product.width, product.height].some((v) => v !== null) ? formatDimension3(product.length, product.width, product.height, product.lengthUnits) : '— × — × —'}
          />
          <Field label="Area" value={formatDimension(product.surface, product.surfaceUnits, SURFACE_UNITS)} />
          <Field label="Volume" value={formatDimension(product.volume, product.volumeUnits, VOLUME_UNITS)} />
          <Field label="Customs|Commodity|HS code" value={product.customCode} />
          <Field label="Origin" value={product.originCountryCode} />
          <FieldRow label="Tags/categories">
            {product.categories.length === 0 ? (
              <span className="text-sm text-text!">—</span>
            ) : (
              <span className="flex flex-wrap justify-end gap-1.5">
                {product.categories.map((c) => (
                  <span key={c.id} className="px-2.5 py-0.5 rounded-full bg-brand text-white text-xs font-medium">
                    {c.label}
                  </span>
                ))}
              </span>
            )}
          </FieldRow>
        </div>
      </Card>

      {/* !bg-surface: these cards would vanish against a surface-alt parent in dark mode (same border and fill colour). */}
      <div className="flex flex-col gap-4">
        <Card className="!h-auto !p-0 !bg-surface">
          <ProductTrendCard id={id} />
        </Card>
        <Card className="!h-auto !p-0 !bg-surface">
          <ActivityTimeline id={id} />
        </Card>
        <Card className="!h-auto !p-0 !bg-surface">
          <ConnectionsPanel id={id} />
        </Card>
        <Card className="!h-auto !p-0 !bg-surface">
          <TeamsPanel id={id} />
        </Card>
      </div>
    </div>
  )
}

// The live "Sales & purchase trend" card (productinfo_card-v4.js loadTrend / drawTrend, read 29 Dec 2026): Value / Qty toggle, the line
// "<sales> sold" (+ "<purchases> bought" when can_purchase) and "last 12 months", then the chart "Monthly sales and purchases": Sales as
// bars, Purchases as a line, the month as a short name. Data: productinfo/fapi/stats_ws.php?action=monthly&id=&months=12, which answers the
// API key since round 21 (BUG-281; GET-checked 29 Dec 2026 for t001: summary 191 sold, 134,549.01 ZMW, can_purchase true, as live).
interface TrendMonth {
  month: string
  sales_qty: number
  sales_amount: number
  purchase_qty: number
  purchase_amount: number
}
interface TrendData {
  months: TrendMonth[]
  summary: { sales_qty: number; sales_amount: number; purchase_qty: number; purchase_amount: number }
  can_purchase: boolean
  currency: string
}
const monthShort = (ym: string) => {
  const [y, m] = ym.split('-')
  return new Date(Number(y), Number(m) - 1, 1).toLocaleString(undefined, { month: 'short' })
}
const money2 = (v: number) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const qtyText = (v: number) => Number(v || 0).toLocaleString(undefined, { maximumFractionDigits: 3 })

function ProductTrendCard({ id }: { id: string | undefined }) {
  const [metric, setMetric] = useState<'amount' | 'qty'>('amount')
  const q = useQuery({
    queryKey: ['products', 'trend', id],
    queryFn: ({ signal }) => fapiGet<TrendData>('/productinfo/fapi/stats_ws.php', { action: 'monthly', id: id!, months: 12 }, signal),
    enabled: !!id,
    staleTime: 5 * 60 * 1000,
  })
  const d = q.data
  const qty = metric === 'qty'
  const cur = d?.currency ?? ''
  const fmt = (v: number) => (qty ? qtyText(v) : `${money2(v)} ${cur}`)
  const rows = (d?.months ?? []).map((m) => ({ label: monthShort(m.month), sales: qty ? m.sales_qty : m.sales_amount, purchase: qty ? m.purchase_qty : m.purchase_amount }))
  const toggle = 'px-2.5 py-1 text-xs font-medium'
  return (
    <div className="p-4">
      <div className="flex items-start justify-between gap-2">
        <SectionHeader icon={BarChart2} color="green">
          Sales &amp; purchase trend
        </SectionHeader>
        <div className="inline-flex overflow-hidden rounded-md border border-border" role="group" aria-label="Trend measure">
          {(['amount', 'qty'] as const).map((k) => (
            <button key={k} type="button" aria-pressed={metric === k} onClick={() => setMetric(k)} className={`${toggle} ${metric === k ? 'bg-brand text-white' : 'text-text-muted hover:bg-surface-hover'}`}>
              {k === 'amount' ? 'Value' : 'Qty'}
            </button>
          ))}
        </div>
      </div>
      {q.isLoading && <p className="text-xs text-text-faint">Loading...</p>}
      {q.isError && <p className="text-xs text-text-faint">{q.error instanceof Error ? q.error.message : 'Could not load the trend.'}</p>}
      {d && (
        <>
          <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-muted">
            <span>
              <b className="text-text!">{qty ? qtyText(d.summary.sales_qty) : `${money2(d.summary.sales_amount)} ${cur}`}</b> sold
            </span>
            {d.can_purchase && (
              <span>
                <b className="text-text!">{qty ? qtyText(d.summary.purchase_qty) : `${money2(d.summary.purchase_amount)} ${cur}`}</b> bought
              </span>
            )}
            <span className="text-text-faint">last 12 months</span>
          </div>
          <div className="h-[170px]" role="img" aria-label="Monthly sales and purchases">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={rows} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} interval={0} />
                <YAxis tick={{ fontSize: 10 }} width={48} tickFormatter={(v: number) => qtyText(v)} />
                <RTooltip formatter={(v) => fmt(Number(v))} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="sales" name="Sales" fill="#3b82f6" radius={[3, 3, 0, 0]} />
                {d.can_purchase && <Line dataKey="purchase" name="Purchases" stroke="#f59e0b" strokeWidth={2} dot={false} />}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </div>
  )
}

function formatDimension(value: number | null, unitCode: number | null, table: { value: string; label: string }[]): string {
  if (value === null) return ''
  const unit = unitCode === null ? '' : (table.find((u) => u.value === String(unitCode))?.label ?? '')
  return unit ? `${value} ${unit}` : String(value)
}
function formatDimension3(length: number | null, width: number | null, height: number | null, unitCode: number | null): string {
  const parts = [length, width, height].filter((v) => v !== null)
  const unit = unitCode === null ? '' : (SIZE_UNITS.find((u) => u.value === String(unitCode))?.label ?? '')
  return `${parts.join(' x ')}${unit ? ' ' + unit : ''}`
}

// Real order/invoice history, customers, and vendors for this product - all
// from product/ajax/product_dashboard.php (see useProductDashboard), the
// SAME AJAX endpoint legacy's own Product tab dashboard cards call. Paid
// dot uses status_id (2 = Paid in that endpoint's own status map), matching
// its "Unpaid"/"Paid"/"Draft"/"Cancelled" labels directly rather than
// re-deriving from a different source.
// productinfo_card: the dot and the badge follow status_id: 0 Draft grey, 1 Unpaid amber, 2 Paid green, 3 Cancelled red.
const TIMELINE_TONE: Record<number, { dot: string; badge: string }> = {
  0: { dot: 'bg-text-faint', badge: 'bg-neutral-bg text-neutral-fg' },
  1: { dot: 'bg-warning', badge: 'bg-warning-bg text-warning-fg' },
  2: { dot: 'bg-success', badge: 'bg-success-bg text-success-fg' },
  3: { dot: 'bg-danger', badge: 'bg-danger-bg text-danger-fg' },
}

function ActivityTimeline({ id }: { id: string | undefined }) {
  const [page, setPage] = useState(1)
  const { data, isLoading, isError, error, refetch } = useProductDashboard(id, page)
  const totalPages = data ? Math.max(1, Math.ceil(data.timelineTotal / data.timelinePerPage)) : 1
  const rangeStart = data ? (data.timelinePage - 1) * data.timelinePerPage + 1 : 0
  const rangeEnd = data ? Math.min(data.timelinePage * data.timelinePerPage, data.timelineTotal) : 0

  return (
    <div className="p-4">
      <SectionHeader icon={History} color="indigo">
        Activity Timeline
      </SectionHeader>
      {isLoading && <p className="text-xs text-text-faint">Loading...</p>}
      {isError && <LegacyErrorCard title="Couldn't load activity" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />}
      {data && data.timeline.length === 0 && <p className="text-xs text-text-faint italic">No invoices found for this product.</p>}
      {data && data.timeline.length > 0 && (
        <>
          <ul className="space-y-3">
            {data.timeline.map((t) => (
              <li key={t.invoiceId} className="flex items-start gap-2">
                <span className={`mt-1.5 inline-flex w-2 h-2 rounded-full shrink-0 ${(TIMELINE_TONE[t.statusId] ?? TIMELINE_TONE[0]).dot}`} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-text! truncate">{t.ref}</span>
                    <span className="text-xs text-text-faint whitespace-nowrap">{t.date}</span>
                  </div>
                  <p className="text-xs text-text-muted">
                    {t.customer} — {t.amount}
                  </p>
                  <span
                    className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-xs font-medium ${(TIMELINE_TONE[t.statusId] ?? TIMELINE_TONE[0]).badge}`}
                  >
                    {t.status}
                  </span>
                </div>
              </li>
            ))}
          </ul>
          {/* The live "X–Y of Z" pager (productinfo_card loadActivityTimeline), only when there is more than one page, as there. */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-border">
              <span className="text-xs text-text-faint">
                {rangeStart}–{rangeEnd} of {data.timelineTotal}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1 rounded-md border border-border text-text-muted hover:bg-surface-hover disabled:opacity-40 disabled:hover:bg-transparent"
                >
                  <ChevronLeft size={12} />
                </button>
                <span className="text-xs text-text-faint px-1">
                  {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1 rounded-md border border-border text-text-muted hover:bg-surface-hover disabled:opacity-40 disabled:hover:bg-transparent"
                >
                  <ChevronRight size={12} />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function InitialAvatar({ initials }: { initials: string }) {
  return (
    <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-brand/10 text-brand text-sm font-semibold shrink-0">{initials}</span>
  )
}

// Connections (Customers who bought this product) and Teams (Vendors who
// supply it) - both from the same product_dashboard.php call as the
// timeline above; react-query dedupes the fetch since it's the same
// queryKey/hook, no duplicate request.
function ConnectionsPanel({ id }: { id: string | undefined }) {
  const { data, isLoading } = useProductDashboard(id)
  if (isLoading) return null
  return (
    <div className="p-4">
      <SectionHeader icon={Users} color="cyan">
        Connections <span className="text-text-faint font-normal">(Customers)</span>
      </SectionHeader>
      {(!data || data.connections.length === 0) && <p className="text-xs text-text-faint italic">No customers found.</p>}
      {data && data.connections.length > 0 && (
        <ul className="space-y-2">
          {data.connections.map((c) => (
            <li key={c.id} className="flex items-center gap-2">
              <InitialAvatar initials={c.initials} />
              <div className="min-w-0">
                <p className="text-sm font-medium text-text! truncate">{c.name}</p>
                <p className="text-xs text-text-faint">{c.connectionsLabel}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function TeamsPanel({ id }: { id: string | undefined }) {
  const { data, isLoading } = useProductDashboard(id)
  if (isLoading) return null
  return (
    <div className="p-4">
      <SectionHeader icon={Truck} color="rose">
        Teams <span className="text-text-faint font-normal">(Vendors)</span>
      </SectionHeader>
      {(!data || data.teams.length === 0) && <p className="text-xs text-text-faint italic">No vendors found.</p>}
      {data && data.teams.length > 0 && (
        <ul className="space-y-2">
          {data.teams.map((t) => (
            <li key={t.id} className="flex items-center gap-2">
              <InitialAvatar initials={t.initials} />
              <div className="min-w-0">
                <p className="text-sm font-medium text-text! truncate">{t.name}</p>
                <p className="text-xs text-text-faint">{t.connectionsLabel}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

