import { useEffect, useMemo, useState } from 'react'
import { useBankAccountDictionary, usePaymentModeDictionary, useProjectOptions } from '../../../api/lookups'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Plus, Pencil, Trash2, LoaderCircle, Save } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { StickyFormShell } from '../../../shared/components/layout/StickyFormShell'
import { Field, inputClasses } from '../../../shared/components/forms/FormField'
import { BarcodeScanInput } from '../../../shared/components/forms/BarcodeScanInput'
import { SearchableSelect } from '../../../shared/components/forms/SearchableSelect'
import { Avatar } from '../../../shared/components/Avatar'
import { fapi } from '../../../api/axios'
import { requireJson } from '../orderApi'
import { formatMoney, formatNumber } from '../../../utils/format'
import { useCustomerOptions } from '../../customers/customerOptions'
import { useCustomerDetail } from '../../customers/customerDetail.queries'
import { useProductOptions } from '../../products/products.queries'
import { getProductSuppliers } from '../../../api/products'
import { useWarehousePickerOptions } from '../../warehouses/warehouseExtras.queries'
import { useCustomerLookups } from '../../customers/thirdPartyOptions.queries'
import { loadCustomerDocumentDefaults, type CustomerDocumentDefaults } from '../../customers/customerDocumentDefaults'
import { QuickCustomerCreateModal } from './QuickCustomerCreateModal'
import { QuickProductCreateModal } from './QuickProductCreateModal'
import { useSettingConstants } from '../../settings/settingConstants.data'


// The Project picker lists every open project (useProjectOptions: projet/fapi/list.php?status=open), not only the chosen customer's own
// linked projects, matching what this dropdown is meant to offer.

interface DictionaryOption {
  id: string
  text: string
}


// Bank accounts and payment modes come from the shared lookups (api/lookups.ts, key API). The availability delays, shipping methods and
// payment terms come from commande/fapi/meta.php (llx_c_availability / llx_c_shipment_mode / llx_c_payment_term as JSON).
interface OrderDictionaries {
  availabilityDelays: DictionaryOption[]
  shippingMethods: DictionaryOption[]
  paymentTerms: DictionaryOption[]
}

const byText = (list: DictionaryOption[]) => [...list].sort((a, b) => a.text.localeCompare(b.text, 'en', { sensitivity: 'base', numeric: true }))

function useOrderDictionaries() {
  return useQuery({
    queryKey: ['salesorder', 'dictionaries'],
    queryFn: async (): Promise<OrderDictionaries> => {
      type Meta = { success: boolean; data: {
        availability?: { value: string; label: string }[]
        shipping_methods?: { value: string; label: string }[]
        payment_terms?: { value: string; label: string }[]
      } }
      const { data } = requireJson(await fapi.get<Meta>('/commande/fapi/meta.php'))
      if (!data.success || !data.data) throw new Error('Order form options API did not return dictionary options.')
      const d = data.data
      const map = (l: { value: string; label: string }[] | undefined) => (l ?? []).map((o) => ({ id: o.value, text: o.label }))
      // live (commande/salesorder/index_v2.php, 28 Dec 2026) lists the availability delays and shipping methods by label
      return { availabilityDelays: byText(map(d.availability)), shippingMethods: byText(map(d.shipping_methods)), paymentTerms: map(d.payment_terms) }
    },
    staleTime: 1000 * 60 * 10,
  })
}

// A customer's own stored defaults (bank account, shipping method, currency + rate, notes) carried onto a new order the way the legacy
// form does when you pick a customer. Read from key APIs only: societe/fapi/get.php + accountancy/fapi/currency.php (see
// customerDocumentDefaults.ts; it replaced /api/salesorder/?action=get_customer, which gave the same values for every customer on
// 28 Dec 2026). get.php has no default-warehouse field, so the warehouse is not pre-filled from the customer (get_customer had none for any customer); the MAIN_DEFAULT_WAREHOUSE setting is (below).
function useCustomerDefaults(socid: string) {
  const queryClient = useQueryClient()
  return useQuery({
    queryKey: ['salesorder', 'customer-defaults', socid],
    queryFn: (): Promise<CustomerDocumentDefaults> => loadCustomerDocumentDefaults(queryClient, socid),
    enabled: socid !== '',
    staleTime: 1000 * 30,
  })
}

// The product catalog (/api/products/, used by the entry row's picker) has
// no cost_price value in its response at all on this backend — confirmed by
// reading its real schema live (the key is simply absent from every row).
// The reference layout has this exact same gap: its own product-search
// action (commande/salesorder/api/order_handler.php's handleSearchProducts())
// never selects a cost_price column either, so its Cost Price field always
// ends up showing "NaN" when a product is picked (parseFloat(undefined) with
// no fallback, read directly in commande/salesorder/js/salesorder.js). The
// one real, working source for a product's actual cost price is the Product
// Detail page's own Supplier Prices tab data (product/fapi/suppliers.php) — fetched here per
// selected product instead of repeating the reference layout's own broken result.
function useProductCostPrice(productId: string) {
  return useQuery({
    queryKey: ['productinfo', 'supplier-cost-price', productId],
    queryFn: async (): Promise<number> => Number((await getProductSuppliers(productId)).cost_price ?? 0) || 0,
    enabled: productId !== '',
    staleTime: 1000 * 60,
  })
}

// '1' = percentage off the line (the reference layout's own "%" option),
// '2' = a flat amount off the line (its "P" option) — verified directly
// against commande/salesorder/index_v2.php's real <select id="line_discount_type">
// (<option value="1">%</option><option value="2">P</option>) and its
// OrderManager.calculateInlineTotal()'s real math for each type.
type DiscountType = '1' | '2'

interface OrderLine {
  key: number
  productId: string
  description: string
  qty: number
  unitPrice: number
  // VAT and discount ARE real, sent fields (Commande::addline()'s tva_tx and
  // remise_percent params, read directly from api/salesorder/index.php's
  // handleCreateOrder() — see the mutationFn below). Cost Price has no
  // corresponding param exposed by this endpoint's addline() call, so that
  // one stays display-only.
  vatRate: number
  // Display-only "A"/"B"/etc. suffix so added lines can show "16%(A)" the
  // same way the entry row and the reference layout do — not sent on
  // submit, vatRate carries the real numeric rate for that.
  vatCode: string
  // The raw entered number — its meaning depends on discountType (a percent
  // for '1', a flat currency amount for '2').
  discountPct: number
  discountType: DiscountType
  costPrice: number
  // The live line's "Reserve Stock" tick (line_stock_reserve, ticked by default), sent as the line's stock_reserve.
  reserveStock: boolean
  // The live line's "Expiry" date (YYYY-MM-DD, '' for none), shown when the PRODUCT_EXPIRY_ON_DOCS setting is on; sent as the line's expiry_date (BUG-270).
  expiryDate: string
}

// Same math as OrderManager.calculateInlineTotal() in
// commande/salesorder/js/salesorder.js, read directly from source: '1' takes
// a percentage off the qty×unitPrice(Excl.) subtotal; '2' subtracts a flat
// amount from that same subtotal directly, before VAT is applied either way.
function lineExclAfterDiscount(qty: number, unitPrice: number, discount: number, discountType: DiscountType): number {
  if (discountType === '2') return qty * unitPrice - discount
  return qty * unitPrice * (1 - discount / 100)
}

function lineTotalIncl(qty: number, unitPrice: number, vatRate: number, discount: number, discountType: DiscountType): number {
  return lineExclAfterDiscount(qty, unitPrice, discount, discountType) * (1 + vatRate / 100)
}

// Commande::addline() (called directly by api/salesorder/index.php's own
// handleCreateOrder(), read from its real source) only ever accepts a
// remise_percent param — there's no flat-amount discount parameter at all
// (its only other discount-shaped arg, fk_remise_except, refers to applying
// a customer's pre-existing absolute credit note, not a manually entered
// line amount). A '2' (flat amount) line is converted to the equivalent
// percentage here so the real backend still ends up with the correct total,
// even though it can't preserve *how* the discount was entered.
function discountToRemisePercent(qty: number, unitPrice: number, discount: number, discountType: DiscountType): number {
  if (discountType === '1') return discount
  const subtotal = qty * unitPrice
  return subtotal > 0 ? (discount / subtotal) * 100 : 0
}

let lineKeySeq = 0

interface CreateOrderResponse {
  success: boolean
  error?: string
  message?: string
  details?: Record<string, string>
  // commande/fapi/create.php: field -> list of messages
  errors?: Record<string, string[] | string> | unknown[]
}

// Hides the native up/down spinner on number inputs (Chrome/Safari via the
// pseudo-elements, Firefox via -moz-appearance) — scoped to this file's own
// Item Table entry row rather than shared inputClasses, since that's used
// by number inputs across the rest of the app too.
const noSpinnerCls = '[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none'

// `fixedCustomerId` powers OrderCreateFromCustomerForm.tsx (reached from a
// specific customer's own Customer tab, "AddOrder" button) — same real
// customer-locked-field-not-a-different-page behavior confirmed for
// Quotations (see QuotationCreateForm.tsx's own comment), generalized here
// the same way rather than duplicated.
export function OrderCreateForm({ fixedCustomerId, backTo }: { fixedCustomerId?: string; backTo?: string } = {}) {
  const today = new Date().toISOString().slice(0, 10)
  const [customerId, setCustomerId] = useState(fixedCustomerId ?? '')
  const [refCustomer, setRefCustomer] = useState('')
  const [date, setDate] = useState(today)
  // Added/confirmed lines only — the in-progress line being built lives in
  // the draft* state below, matching the legacy page's own entry-row-then-
  // Add-button pattern (index_v2.php's #lines-tbody-modern + OrderManager.
  // addLineFromInline() in commande/salesorder/js/salesorder.js), rather
  // than every row being directly editable inline.
  const [lines, setLines] = useState<OrderLine[]>([])
  const [draftProductId, setDraftProductId] = useState('')
  const [draftDescription, setDraftDescription] = useState('')
  const [draftVatRate, setDraftVatRate] = useState(0)
  const [draftVatCode, setDraftVatCode] = useState('')
  const [draftUnitPrice, setDraftUnitPrice] = useState(0)
  const [draftQty, setDraftQty] = useState(1)
  const [draftDiscountPct, setDraftDiscountPct] = useState(0)
  const [draftDiscountType, setDraftDiscountType] = useState<DiscountType>('1')
  const [draftCostPrice, setDraftCostPrice] = useState(0)
  const [costOpen, setCostOpen] = useState(false)
  const [draftReserveStock, setDraftReserveStock] = useState(true)
  const [editingLineKey, setEditingLineKey] = useState<number | null>(null)
  const [projectId, setProjectId] = useState('')
  const [formError, setFormError] = useState('')
  const [showCustomerModal, setShowCustomerModal] = useState(false)
  const [showProductModal, setShowProductModal] = useState(false)
  const [warehouse, setWarehouse] = useState('')
  const [deliveryDate, setDeliveryDate] = useState('')
  const [notePublic, setNotePublic] = useState('')
  const [notePrivate, setNotePrivate] = useState('')

  const listLink = backTo ?? ROUTES.orderList
  const customerOptionsQuery = useCustomerOptions()
  const { data: customers, isLoading: customersLoading } = customerOptionsQuery
  const { data: fixedCustomer } = useCustomerDetail(fixedCustomerId)
  // Rich picker for the Customer field — matches the reference layout's own customer search
  // dropdown (Form::select_thirdparty_list()), which shows ref/Tpin/Country per result
  // instead of a plain name. Same pattern as productOptions below.
  const customerSelectOptions = useMemo(
    () =>
      (customers ?? []).map((c) => ({
        value: c.id,
        label: c.name,
        keywords: `${c.ref} ${c.tpin} ${c.phone} ${c.country}`,
        description: (
          <>
            {c.ref}
            {c.tpin ? ` | Tpin: ${c.tpin}` : ''}
            {c.country ? ` | Country: ${c.country}` : ''}
          </>
        ),
      })),
    [customers],
  )
  const productOptionsQuery = useProductOptions()
  const { data: products } = productOptionsQuery
  // Rich picker for the entry row's Product/Service field — matches the reference layout's
  // own product search dropdown (Form::select_produits()), which shows Ref/Classification/
  // Price/Stock per result rather than a plain label. Built client-side from the same
  // already-loaded product catalog rather than a new per-keystroke server search, since the
  // whole catalog is already fetched here for the plain-select fallback elsewhere in the app.
  const productOptions = useMemo(
    () =>
      (products ?? []).map((p) => ({
        value: p.id,
        label: p.label,
        keywords: `${p.ref} ${p.classification} ${p.barcode}`,
        description: (
          <>
            Ref :{p.ref} | Classification: {p.classification || '—'}
            <br />
            Price: {formatMoney(p.priceBaseType === 'TTC' ? p.priceInclTax : p.priceExclTax)} {p.priceBaseType === 'TTC' ? 'Inc.' : 'Excl.'} tax | Stock:{' '}
            {formatNumber(p.stock)}
          </>
        ),
      })),
    [products],
  )
  const projectOptionsQuery = useProjectOptions()
  const { data: projects } = projectOptionsQuery
  // Warehouses: product/stock/fapi/warehouses.php (JSON — see
  // useWarehousePickerOptions), the same list the quick invoice form uses.
  // Currency/Incoterms: real (customers/lookups/, llx_multicurrency / llx_c_incoterms).
  // Bank account/Payment Type: real dictionaries (see useDictionary above).
  // Availability delay/Shipping method/Payment Terms: also real, but from
  // commande/salesorder/index_v2.php's own rendered <select>s rather than a
  // REST route — see useOrderDictionaries above.
  const warehouseQuery = useWarehousePickerOptions()
  const warehouseList = (warehouseQuery.data ?? []).map((w) => ({
    id: w.id,
    ref: w.label && w.label !== w.ref ? `${w.ref} — ${w.label}` : w.ref,
  }))
  // Live index_v2.php opens with the warehouse of the MAIN_DEFAULT_WAREHOUSE setting already picked (newecuenta: 1 = "Warehouse"; the
  // stock warehouse picker's default). Read with core/fapi/constants.php (admins only: for other users nothing is preselected).
  const settingConstants = useSettingConstants({}, ['MAIN_DEFAULT_WAREHOUSE', 'PRODUCT_EXPIRY_ON_DOCS'])
  const defaultWarehouse = settingConstants.value('MAIN_DEFAULT_WAREHOUSE')
  // Live (index_v2.php + salesorder-v5.js, 28 Dec 2026) has an "Expiry" date under the product of the line entry when PRODUCT_EXPIRY_ON_DOCS is on
  // (newecuenta: 1), sends it as the line's expiry_date (YYYY-MM-DD) and prints "Expiry <date>" under the product of the added line. commande/fapi/meta.php
  // does not carry the setting, so it is read with core/fapi/constants.php like the warehouse above (admins only: other users do not see the field).
  const expiryOnDocs = settingConstants.value('PRODUCT_EXPIRY_ON_DOCS') === '1'
  const [draftExpiry, setDraftExpiry] = useState('')
  const defaultWarehouseListed = !!defaultWarehouse && warehouseList.some((w) => String(w.id) === defaultWarehouse)
  useEffect(() => {
    if (defaultWarehouseListed && defaultWarehouse) setWarehouse((prev) => prev || defaultWarehouse)
  }, [defaultWarehouseListed, defaultWarehouse])
  const customerLookupsQuery = useCustomerLookups()
  const { data: lookups } = customerLookupsQuery
  const { data: customerDefaults } = useCustomerDefaults(customerId)
  const { data: draftProductCostPrice } = useProductCostPrice(draftProductId)
  const bankAccountsQuery = useBankAccountDictionary()
  // live shows the account's label alone ("Bank"), sorted by it; the shared dictionary adds the ref in brackets
  const bankAccounts = bankAccountsQuery.data ? byText(bankAccountsQuery.data.map((b) => ({ ...b, text: b.text.replace(/\s*\([^()]*\)$/, '') }))) : undefined
  const paymentTypesQuery = usePaymentModeDictionary()
  const { data: paymentTypes } = paymentTypesQuery
  const orderDictionariesQuery = useOrderDictionaries()
  const { data: orderDictionaries } = orderDictionariesQuery
  const availabilityDelays = orderDictionaries?.availabilityDelays
  const shippingMethods = orderDictionaries?.shippingMethods
  const paymentTerms = orderDictionaries?.paymentTerms
  const [currencyCode, setCurrencyCode] = useState('')
  const [exchangeRate, setExchangeRate] = useState('1.0')
  const [bankAccountId, setBankAccountId] = useState('')
  const [shippingMethodId, setShippingMethodId] = useState('')
  const [availabilityId, setAvailabilityId] = useState('')
  const [paymentTermId, setPaymentTermId] = useState('')
  const [paymentTypeId, setPaymentTypeId] = useState('')
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  // Carries the selected customer's own real stored defaults onto the
  // order — same behavior as the legacy form's own customer-change handler
  // (index_v2.php fetches the customer and auto-fills currency/rate/
  // warehouse/notes). Only applied once per customer selection, and only
  // into fields still at their initial value, so it never clobbers
  // something the user already typed.
  useEffect(() => {
    if (!customerDefaults) return
    if (customerDefaults.multicurrencyCode) setCurrencyCode((prev) => prev || customerDefaults.multicurrencyCode!)
    setExchangeRate((prev) => (prev === '1.0' ? String(customerDefaults.multicurrencyTx) : prev))
    if (customerDefaults.notePublic) setNotePublic((prev) => prev || customerDefaults.notePublic!)
    if (customerDefaults.notePrivate) setNotePrivate((prev) => prev || customerDefaults.notePrivate!)
    if (customerDefaults.fkAccount) setBankAccountId((prev) => prev || String(customerDefaults.fkAccount))
    if (customerDefaults.shippingMethodId) setShippingMethodId((prev) => prev || String(customerDefaults.shippingMethodId))
  }, [customerDefaults])

  // Cost Price for the draft row's selected product isn't available from the
  // already-loaded catalog (see useProductCostPrice's own header comment) —
  // it arrives asynchronously from a separate real endpoint, so it's synced
  // in here once that request resolves rather than inline in pickDraftProduct.
  useEffect(() => {
    if (draftProductId && draftProductCostPrice !== undefined) setDraftCostPrice(draftProductCostPrice)
  }, [draftProductId, draftProductCostPrice])

  function pickDraftProduct(productId: string) {
    const product = products?.find((p) => String(p.id) === productId)
    setDraftProductId(productId)
    setDraftDescription(product?.label ?? '')
    setDraftUnitPrice(product?.priceExclTax ?? 0)
    setDraftVatRate(product?.vatRatePct ?? 0)
    setDraftVatCode(product?.vatCode ?? '')
    setDraftCostPrice(0)
  }

  function resetDraftLine() {
    setDraftProductId('')
    setDraftDescription('')
    setDraftVatRate(0)
    setDraftVatCode('')
    setDraftUnitPrice(0)
    setDraftQty(1)
    setDraftDiscountPct(0)
    setDraftDiscountType('1')
    setDraftCostPrice(0)
    setDraftReserveStock(true)
    setDraftExpiry('')
    setEditingLineKey(null)
  }

  function addDraftLine() {
    if (!draftDescription.trim() && !draftProductId) {
      setFormError('Select an item or enter a description.')
      return
    }
    if (draftQty <= 0) {
      setFormError('Quantity must be greater than 0.')
      return
    }
    setFormError('')

    // Picking the same catalog product again just bumps that line's quantity instead of
    // adding a duplicate row — only when adding fresh (not while editing an existing line,
    // which should update that one line in place) and only for real products (a productId),
    // since two free-text custom lines can't be reliably compared as "the same" item.
    if (editingLineKey == null && draftProductId) {
      const existing = lines.find((l) => l.productId === draftProductId)
      if (existing) {
        setLines((prev) => prev.map((l) => (l.key === existing.key ? { ...l, qty: l.qty + draftQty } : l)))
        resetDraftLine()
        return
      }
    }

    const line: OrderLine = {
      key: editingLineKey ?? lineKeySeq++,
      productId: draftProductId,
      description: draftDescription,
      qty: draftQty,
      unitPrice: draftUnitPrice,
      vatRate: draftVatRate,
      vatCode: draftVatCode,
      discountPct: draftDiscountPct,
      discountType: draftDiscountType,
      costPrice: draftCostPrice,
      reserveStock: draftReserveStock,
      expiryDate: expiryOnDocs ? draftExpiry : '',
    }
    setLines((prev) => (editingLineKey != null ? prev.map((l) => (l.key === editingLineKey ? line : l)) : [...prev, line]))
    resetDraftLine()
  }

  function editLine(key: number) {
    const line = lines.find((l) => l.key === key)
    if (!line) return
    setDraftProductId(line.productId)
    setDraftDescription(line.description)
    setDraftVatRate(line.vatRate)
    setDraftVatCode(line.vatCode)
    setDraftUnitPrice(line.unitPrice)
    setDraftQty(line.qty)
    setDraftDiscountPct(line.discountPct)
    setDraftDiscountType(line.discountType)
    setDraftCostPrice(line.costPrice)
    setDraftReserveStock(line.reserveStock)
    setDraftExpiry(line.expiryDate)
    setEditingLineKey(key)
  }

  function deleteLine(key: number) {
    setLines((prev) => prev.filter((l) => l.key !== key))
    if (editingLineKey === key) resetDraftLine()
  }

  const total = lines.reduce((sum, l) => sum + lineExclAfterDiscount(l.qty, l.unitPrice, l.discountPct, l.discountType), 0)
  const totalTax = lines.reduce((sum, l) => sum + lineExclAfterDiscount(l.qty, l.unitPrice, l.discountPct, l.discountType) * (l.vatRate / 100), 0)
  const totalQty = lines.reduce((sum, l) => sum + l.qty, 0)

  // POST /api/salesorder/?action=create — full real contract, read directly
  // from handleCreateOrder() in api/salesorder/index.php. Two bugs fixed
  // here vs. what this form sent before: (1) each line's product was sent
  // as `product_id`, but the backend's addline() call reads `fk_product` —
  // every line was silently created with no product attached regardless of
  // what was picked; (2) note_public/note_private/warehouse_id/
  // date_livraison/tva_tx/remise_percent are all real, accepted fields that
  // were simply never included in the request at all.
  const createMutation = useMutation({
    mutationFn: async (validate: boolean) => {
      const body = {
        action: 'create',
        socid: Number(customerId),
        date,
        ref_client: refCustomer || undefined,
        // Sent under both the correct property name (fk_project — what
        // ecnta10's handler assigns to Commande::$fk_project) and a
        // misspelled duplicate (fk_projet — what ecuenta9's handler
        // actually reads, per a real typo in that backend's create
        // action). Harmless extra key on either backend; without it,
        // ecuenta9 silently drops the project link on every order.
        fk_project: projectId ? Number(projectId) : undefined,
        fk_projet: projectId ? Number(projectId) : undefined,
        date_livraison: deliveryDate || undefined,
        warehouse_id: warehouse ? Number(warehouse) : undefined,
        note_public: notePublic || undefined,
        note_private: notePrivate || undefined,
        multicurrency_code: currencyCode || undefined,
        multicurrency_tx: currencyCode ? Number(exchangeRate) || 1 : undefined,
        fk_account: bankAccountId ? Number(bankAccountId) : undefined,
        shipping_method_id: shippingMethodId ? Number(shippingMethodId) : undefined,
        availability_id: availabilityId ? Number(availabilityId) : undefined,
        cond_reglement_id: paymentTermId ? Number(paymentTermId) : undefined,
        mode_reglement_id: paymentTypeId ? Number(paymentTypeId) : undefined,
        validate,
        lines: lines
          .filter((l) => l.description.trim() && l.qty > 0)
          .map((l) => ({
            fk_product: l.productId ? Number(l.productId) : undefined,
            desc: l.description,
            subprice: l.unitPrice,
            qty: l.qty,
            tva_tx: l.vatRate,
            remise_percent: discountToRemisePercent(l.qty, l.unitPrice, l.discountPct, l.discountType),
            stock_reserve: l.reserveStock ? 1 : 0,
            expiry_date: l.expiryDate || undefined,
          })),
      }
      // commande/fapi/create.php (15 Oct 2026). It answers success even when the order's lines were refused (for example
      // "Stock is not enough for product ..." with stock-checked sales), leaving an order with no lines, so the lines
      // are counted back before the order is reported as created.
      const data = requireJson(await fapi.post<CreateOrderResponse>('/commande/fapi/create.php', body, { validateStatus: () => true })).data
      if (!data.success) {
        const fieldErrors = data.errors && !Array.isArray(data.errors) ? Object.values(data.errors).flat().join(' ') : ''
        const detail = data.details ? Object.values(data.details).join(' ') : fieldErrors || undefined
        throw new Error(detail ?? data.error ?? data.message ?? 'Failed to create order')
      }
      const sent = body.lines.length
      const created = (data as { data?: { id?: number; ref?: string } }).data
      if (created?.id && sent > 0) {
        const saved = await fapi
          .get<{ data?: { lines?: unknown[] } }>('/commande/fapi/order.php', { params: { id: created.id } })
          .then((r) => r.data?.data?.lines?.length ?? sent)
          .catch(() => sent)
        if (saved < sent) {
          throw new Error(`Order ${created.ref ?? `#${created.id}`} was created, but only ${saved} of ${sent} line(s) were saved. The backend gave no reason for the missing lines (a product without enough stock is the usual cause), so check the order before using it.`)
        }
      }
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['salesOrders'] })
      navigate(listLink)
    },
    onError: (err: unknown) => setFormError(err instanceof Error ? err.message : 'Failed to create order'),
  })

  // `validate` is a real accepted field (handleCreateOrder() checks
  // $input['validate'] and, if truthy and the user has commande->creer
  // rights, calls Commande::valid() right after creating) — this is what
  // actually distinguishes Save Draft from Create Order now, rather than
  // both buttons issuing the identical request.
  function handleSubmit(validate: boolean) {
    setFormError('')
    if (!customerId) {
      setFormError('Customer is required.')
      return
    }
    if (!date) {
      setFormError('Order date is required.')
      return
    }
    if (!lines.some((l) => l.description.trim() && l.qty > 0)) {
      setFormError('At least one Product is required.')
      return
    }
    if (!paymentTypeId) {
      setFormError('Payment type is required.')
      return
    }
    createMutation.mutate(validate)
  }


  const dropdownErrors = [
    { label: 'Customers', isError: customerOptionsQuery.isError, error: customerOptionsQuery.error },
    { label: 'Products', isError: productOptionsQuery.isError, error: productOptionsQuery.error },
    { label: 'Projects', isError: projectOptionsQuery.isError, error: projectOptionsQuery.error },
    { label: 'Warehouses', isError: warehouseQuery.isError, error: warehouseQuery.error },
    { label: 'Customer lookups', isError: customerLookupsQuery.isError, error: customerLookupsQuery.error },
    { label: 'Bank accounts', isError: bankAccountsQuery.isError, error: bankAccountsQuery.error },
    { label: 'Payment types', isError: paymentTypesQuery.isError, error: paymentTypesQuery.error },
    { label: 'Order form options', isError: orderDictionariesQuery.isError, error: orderDictionariesQuery.error },
  ]
    .filter((query) => query.isError)
    .map(({ label, error }) => `${label}: ${error instanceof Error ? error.message : 'Request failed.'}`)

  return (
    <>
      <StickyFormShell
        header={
          <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
            New Sales Order <span className="text-sm font-normal text-text-faint">Create a new order for your customer</span>
          </h2>
        }
        // The live page (commande/salesorder/index_v2.php, newecuenta 10 Dec 2026) is one page: Customer & Order Details, Item Table and
        // Additional Information on the left; Order Summary, Totals and Notes on the right; Total Amount / Total Quantity at the bottom left
        // and Cancel, Save Draft, Create Order at the bottom right.
        footerLeft={
          <div className="flex items-center gap-4">
            <div className="text-sm leading-tight text-text">
              <p>Total Amount: {lines.length > 0 && <span className="font-medium tabular-nums">{formatMoney(total + totalTax)}</span>}</p>
              <p>Total Quantity: {lines.length > 0 && <span className="font-medium tabular-nums">{formatNumber(totalQty)}</span>}</p>
            </div>
            {formError && <p className="text-sm font-medium text-danger">{formError}</p>}
          </div>
        }
        footerRight={
          <>
            <Link to={listLink} className="flex items-center gap-1.5 rounded-lg bg-danger px-4 py-2 text-sm font-medium text-white hover:opacity-90">
              Cancel
            </Link>
            <button
              type="button"
              disabled={createMutation.isPending}
              onClick={() => handleSubmit(false)}
              className="flex items-center gap-1.5 rounded-lg border border-border px-4 py-2 text-sm font-medium text-text hover:bg-surface-hover disabled:opacity-60"
            >
              <Save size={14} /> Save Draft
            </button>
            <button
              type="button"
              disabled={createMutation.isPending}
              onClick={() => handleSubmit(true)}
              className="flex items-center gap-1.5 rounded-lg bg-success px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
            >
              {createMutation.isPending ? <LoaderCircle size={14} className="animate-spin" /> : <Check size={14} />}
              {createMutation.isPending ? 'Creating…' : 'Create Order'}
            </button>
          </>
        }
      >
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4 flex-none">
        <div className="flex flex-col gap-4 min-w-0">
          <Card className="!h-auto shrink-0">
            <h3 className="font-semibold text-text!">Customer & Order Details</h3>
            <p className="text-sm text-text-faint mb-4">Customer, reference, date, currency & project</p>
              {dropdownErrors.length > 0 && (
                <div role="alert" className="mb-4 rounded-md border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger">
                  Some order-form options could not be loaded. Sign out and back in if your backend session has expired.
                  <ul className="mt-1 list-inside list-disc">
                    {dropdownErrors.map((message) => <li key={message}>{message}</li>)}
                  </ul>
                </div>
              )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-4">
                <Field label="Customer" required>
                  {fixedCustomerId ? (
                    <div className={`${inputClasses} flex items-center gap-2`}>
                      <Avatar name={fixedCustomer?.name ?? ''} size={20} color="bg-brand" />
                      {fixedCustomer ? (
                        <Link to={ROUTES.customerDetail.replace(':id', fixedCustomerId)} className="text-brand hover:underline">
                          {fixedCustomer.name}
                        </Link>
                      ) : (
                        <span className="text-text-faint">Loading…</span>
                      )}
                    </div>
                  ) : (
                    <SearchableSelect
                      value={customerId}
                      onChange={setCustomerId}
                      options={customerSelectOptions}
                      placeholder={customersLoading ? 'Loading…' : 'Search customer by name, TPIN or phone'}
                      onAddNew={() => setShowCustomerModal(true)}
                      addNewLabel="Add New Customer"
                    />
                  )}
                </Field>
                <Field label="Date">
                  <div className="flex items-center gap-2">
                    <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClasses} />
                    <button type="button" onClick={() => setDate(today)} className="shrink-0 rounded-md border border-input-border px-3 py-2 text-sm text-text-muted hover:bg-surface-hover">
                      Now
                    </button>
                  </div>
                </Field>
                <Field label="Ref. customer">
                  <input type="text" value={refCustomer} onChange={(e) => setRefCustomer(e.target.value)} className={inputClasses} />
                </Field>
                <Field label="Planned date of delivery">
                  <input type="date" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} className={inputClasses} />
                </Field>
                <Field label="Project">
                  <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className={inputClasses}>
                    <option value="">-- Select --</option>
                    {projects?.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.ref} — {p.title}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="flex flex-col gap-1">
                  <span className="text-sm text-text">Currency</span>
                  <select
                    value={currencyCode}
                    onChange={(e) => {
                      setCurrencyCode(e.target.value)
                      // Same-currency orders always convert 1:1 — a real rate for
                      // anything else only arrives via useCustomerDefaults above
                      // (multicurrency_tx, sourced from the customer's own stored
                      // rate or MultiCurrency::getIdAndTxFromCode()), so picking a
                      // currency the current customer has no rate for leaves this
                      // at 1.0 rather than guessing a conversion.
                      if (!e.target.value) setExchangeRate('1.0')
                    }}
                    className={inputClasses}
                  >
                    <option value="">Zambian Kwacha (ZMW)</option>
                    {lookups?.currencies?.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <p className="text-right text-xs text-text-faint">Rate: {exchangeRate}</p>
                </div>
            </div>
          </Card>

            <Card className="!h-auto shrink-0 !p-0 overflow-hidden">
              <div className="flex items-center justify-between p-4 border-b border-border">
                <div>
                  <h3 className="font-semibold text-text!">Item Table</h3>
                  <p className="text-sm text-text-faint">Add products or services to this order</p>
                </div>
                <BarcodeScanInput products={products} onFound={pickDraftProduct} />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border bg-surface">
                      <th className="font-medium px-1.5 py-2.5">Product / Service</th>
                      <th className="font-medium px-1.5 py-2.5 w-32">VAT</th>
                      <th className="font-medium px-1.5 py-2.5 w-24">Unit price (excl.)</th>
                      <th className="font-medium px-1.5 py-2.5 w-24">Unit price (inc. tax)</th>
                      <th className="font-medium px-1.5 py-2.5 w-16">Qty</th>
                      <th className="font-medium px-1.5 py-2.5 w-32">Disc.</th>
                      <th className="font-medium px-1.5 py-2.5 w-32 text-right">Total (incl.)</th>
                      <th className="font-medium px-1 py-2.5 w-20 text-center">Reserve stock</th>
                      <th className="w-24 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {/* Entry row — builds one line at a time, "Add" appends it to the added-lines
                        list below. Matches the reference layout's own #lines-tbody-modern +
                        OrderManager.addLineFromInline() pattern (commande/salesorder/index_v2.php /
                        js/salesorder.js) instead of this app's earlier every-row-directly-editable
                        table. Cost Price is real on the product/Dolibarr side but this endpoint's
                        addline() call hardcodes pa_ht to 0 — kept here for parity with the reference
                        layout, but not sent on submit (see mutationFn above). */}
                    <tr className="border-b border-border align-top bg-surface-alt/50">
                      <td className="px-1.5 py-2 space-y-1">
                        {/* No visible Description box here — matches the reference layout
                            exactly: its own #line_desc_input is a real field
                            (type="hidden", display:none), never shown to the user. It's
                            populated from the selected product automatically (pickDraftProduct
                            below) and only ever read back on submit. */}
                        <div className="w-40 min-w-full">
                          <SearchableSelect
                            value={draftProductId}
                            onChange={pickDraftProduct}
                            options={productOptions}
                            placeholder="Select Predefined Product/Services"
                            panelMinWidth={320}
                            onAddNew={() => setShowProductModal(true)}
                            addNewLabel="Add New Product"
                          />
                        </div>
                        {expiryOnDocs && (
                          <label className="block text-xs text-text-muted">
                            Expiry
                            <input type="date" value={draftExpiry} onChange={(e) => setDraftExpiry(e.target.value)} aria-label="Expiry" className={`${inputClasses} mt-0.5`} />
                          </label>
                        )}
                      </td>
                      <td className="px-1.5 py-2">
                        {/* Read-only, matching the reference layout's own line_vat_input field
                            exactly (readonly text, "16%(A)") — VAT is always derived from the
                            selected product there, never freely typed. */}
                        <input
                          type="text"
                          readOnly
                          value={`${draftVatRate}%${draftVatCode ? `(${draftVatCode})` : ''}`}
                          className={`${inputClasses} cursor-not-allowed bg-surface text-text-muted text-center`}
                        />
                      </td>
                      <td className="px-1.5 py-2">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={draftUnitPrice}
                          onChange={(e) => setDraftUnitPrice(Number(e.target.value))}
                          className={`${inputClasses} ${noSpinnerCls}`}
                        />
                      </td>
                      <td className="px-1.5 py-2">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={(draftUnitPrice * (1 + draftVatRate / 100)).toFixed(2)}
                          onChange={(e) => {
                            const incl = Number(e.target.value)
                            setDraftUnitPrice(draftVatRate > 0 ? incl / (1 + draftVatRate / 100) : incl)
                          }}
                          className={`${inputClasses} ${noSpinnerCls}`}
                        />
                        {/* live: the cost price sits under the incl. price as "Cost: 0.00"; clicking it opens the input */}
                        {costOpen ? (
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            aria-label="Cost price"
                            value={draftCostPrice}
                            onChange={(e) => setDraftCostPrice(Number(e.target.value))}
                            onBlur={() => setCostOpen(false)}
                            autoFocus
                            title="Auto-filled from Supplier Prices — not sent on submit, this endpoint's addline() call hardcodes cost price to 0"
                            className={`${inputClasses} ${noSpinnerCls} mt-1 h-7 text-xs`}
                          />
                        ) : (
                          <button type="button" onClick={() => setCostOpen(true)} className="mt-1 block w-full text-right text-xs text-text-faint hover:text-brand">
                            Cost: {formatMoney(draftCostPrice)}
                          </button>
                        )}
                      </td>
                      <td className="px-1.5 py-2">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={draftQty}
                          onChange={(e) => setDraftQty(Number(e.target.value))}
                          className={`${inputClasses} ${noSpinnerCls}`}
                        />
                      </td>
                      <td className="px-1.5 py-2">
                        <div className="flex items-stretch gap-1">
                          <input
                            type="number"
                            min={0}
                            max={draftDiscountType === '1' ? 100 : undefined}
                            step="0.01"
                            value={draftDiscountPct}
                            onChange={(e) => setDraftDiscountPct(Number(e.target.value))}
                            // Matches the reference layout's own line_discount_input exactly
                            // (onclick="this.select()") — selects the default 0 on focus so
                            // the first keystroke replaces it instead of appending to it.
                            onFocus={(e) => e.target.select()}
                            className={`${inputClasses} ${noSpinnerCls} w-14 px-2`}
                          />
                          {/* '%' (percentage) / 'P' (flat amount) — matches the reference
                              layout's own line_discount_type select exactly (values 1/2). */}
                          <select
                            value={draftDiscountType}
                            onChange={(e) => setDraftDiscountType(e.target.value as DiscountType)}
                            className={`${inputClasses} w-16 px-2`}
                          >
                            <option value="1">%</option>
                            <option value="2">P</option>
                          </select>
                        </div>
                      </td>
                      <td className="px-1.5 py-2.5 text-right tabular-nums text-text-muted">
                        {formatMoney(lineTotalIncl(draftQty, draftUnitPrice, draftVatRate, draftDiscountPct, draftDiscountType))}
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        <input type="checkbox" checked={draftReserveStock} onChange={(e) => setDraftReserveStock(e.target.checked)} aria-label="Reserve Stock" className="rounded border-border" />
                      </td>
                      <td className="px-1 py-2 text-center">
                        <button
                          type="button"
                          onClick={addDraftLine}
                          className="flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium text-brand hover:bg-surface-hover"
                        >
                          <Plus size={13} /> {editingLineKey != null ? 'Update' : 'Add'}
                        </button>
                      </td>
                    </tr>

                    {lines.map((line) => {
                      const lineIncl = lineTotalIncl(line.qty, line.unitPrice, line.vatRate, line.discountPct, line.discountType)
                      const unitPriceIncl = line.unitPrice * (1 + line.vatRate / 100)
                      return (
                        <tr key={line.key} className="border-b border-border align-top">
                          <td className="px-1.5 py-2.5 text-text!">
                            {line.description}
                            {expiryOnDocs && line.expiryDate && <span className="block text-[10px] text-text-muted">Expiry {line.expiryDate}</span>}
                          </td>
                          <td className="px-1.5 py-2.5 text-center tabular-nums text-text-muted">
                            {line.vatRate}%{line.vatCode ? `(${line.vatCode})` : ''}
                          </td>
                          <td className="px-1.5 py-2.5 text-right tabular-nums text-text-muted">{formatMoney(line.unitPrice)}</td>
                          <td className="px-1.5 py-2.5 text-right tabular-nums text-text-muted">
                            {formatMoney(unitPriceIncl)}
                            <span className="block text-xs text-text-faint">Cost: {formatMoney(line.costPrice)}</span>
                          </td>
                          <td className="px-1.5 py-2.5 text-center tabular-nums text-text-muted">{formatNumber(line.qty)}</td>
                          <td className="px-1.5 py-2.5 text-center tabular-nums text-text-muted">
                            {line.discountPct}
                            {line.discountType === '1' ? '%' : ' (flat)'}
                          </td>
                          <td className="px-1.5 py-2.5 text-right tabular-nums text-text!">{formatMoney(lineIncl)}</td>
                          <td className="px-2 py-2.5 text-center">
                            <input type="checkbox" checked={line.reserveStock} readOnly disabled aria-label={`Reserve Stock: ${line.description}`} className="rounded border-border" />
                          </td>
                          <td className="px-1 py-2 text-center whitespace-nowrap">
                            <button type="button" title="Edit line" onClick={() => editLine(line.key)} className="p-1.5 rounded-md text-text-faint hover:bg-surface-hover hover:text-brand">
                              <Pencil size={14} />
                            </button>
                            <button
                              type="button"
                              title="Delete line"
                              onClick={() => deleteLine(line.key)}
                              className="p-1.5 rounded-md text-text-faint hover:bg-surface-hover hover:text-danger"
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </Card>

          <Card className="!h-auto shrink-0">
            <h3 className="font-semibold text-text!">Additional Information</h3>
            <p className="text-sm text-text-faint mb-4">Warehouse, payment & shipment</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-4">
                <div className="flex flex-col gap-1">
                  {/* live: "Warehouse", no star; the page does not stop a save without one */}
                  <span className="text-sm text-text">Warehouse</span>
                  <select value={warehouse} onChange={(e) => setWarehouse(e.target.value)} className={inputClasses}>
                    <option value="">Select a warehouse</option>
                    {warehouseList.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.ref}
                      </option>
                    ))}
                  </select>
                </div>
                {/* Bank account/Availability delay/Shipping method/Payment Terms/Payment Type: all real,
                    accepted fields on the create endpoint (fk_account, availability_id, shipping_method_id,
                    cond_reglement_id, mode_reglement_id), backed by 5 real dictionary endpoints — the same
                    llx_bank_account/llx_c_paiement/llx_c_availability/llx_c_shipment_mode/llx_c_payment_term
                    tables commande/salesorder/index_v2.php's own select_comptes()/select_types_paiements()/
                    selectAvailabilityDelay()/selectShippingMethod()/select_conditions_paiements() calls read.
                    Bank account and Shipping method pre-select the chosen customer's own stored default
                    (useCustomerDefaults) when one exists, same as legacy's customer-change auto-fill. */}
                <Field label="Bank account">
                  <select value={bankAccountId} onChange={(e) => setBankAccountId(e.target.value)} className={inputClasses}>
                    <option value="">Select a bank account</option>
                    {bankAccounts?.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.text}
                        {customerDefaults?.fkAccount != null && String(customerDefaults.fkAccount) === b.id ? ' (customer default)' : ''}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Availability delay">
                  <select value={availabilityId} onChange={(e) => setAvailabilityId(e.target.value)} className={inputClasses}>
                    <option value="">Select a availability delay</option>
                    {availabilityDelays?.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.text}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Shipping method">
                  <select value={shippingMethodId} onChange={(e) => setShippingMethodId(e.target.value)} className={inputClasses}>
                    <option value="">Select a shipping method</option>
                    {shippingMethods?.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.text}
                        {customerDefaults?.shippingMethodId != null && String(customerDefaults.shippingMethodId) === s.id ? ' (customer default)' : ''}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Payment Terms">
                  <select value={paymentTermId} onChange={(e) => setPaymentTermId(e.target.value)} className={inputClasses}>
                    <option value="">Select a payment terms</option>
                    {paymentTerms?.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.text}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="flex flex-col gap-1">
                  <span className="text-sm text-text">
                    Payment Type<span className="text-danger">*</span>
                  </span>
                  <select value={paymentTypeId} onChange={(e) => setPaymentTypeId(e.target.value)} className={inputClasses}>
                    <option value="">Select a payment type</option>
                    {paymentTypes?.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.text}
                      </option>
                    ))}
                  </select>
                </div>
            </div>
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          <Card className="!h-auto shrink-0">
            <h3 className="font-semibold text-text! mb-3">Order Summary</h3>
            <p className="text-xs text-text-faint -mt-2 mb-3">Totals & VAT</p>
            <div className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-text">Total (excl. tax)</span>
                <span className="tabular-nums text-text!">{formatMoney(total)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-text">Total tax</span>
                <span className="tabular-nums text-text!">{formatMoney(totalTax)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-semibold text-text">Total (inc. tax)</span>
                <span className="font-semibold tabular-nums text-text!">{formatMoney(total + totalTax)}</span>
              </div>
            </div>
          </Card>
          <Card className="!h-auto shrink-0">
            <h3 className="font-semibold text-text! mb-3">Totals</h3>
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-lg bg-surface-alt p-3">
                <p className="text-sm font-medium text-text">Total Quantity</p>
                <p className="text-xl font-bold tabular-nums text-text!">{formatNumber(totalQty)}</p>
              </div>
              <div className="rounded-lg bg-surface-alt p-3">
                <p className="text-sm font-medium text-text">Items</p>
                <p className="text-xl font-bold tabular-nums text-text!">{lines.length}</p>
              </div>
            </div>
          </Card>
          {/* flex-1: the Notes card takes the rest of the column, so its bottom lines up with the Additional Information card on the left; the two boxes share that height */}
          <Card className="!h-auto min-h-0 flex-1">
            <h3 className="font-semibold text-text! mb-3">Notes</h3>
            <div className="flex min-h-0 flex-1 flex-col gap-3">
              <label className="flex flex-1 flex-col gap-1">
                <span className="text-sm text-text">Note (public)</span>
                <textarea value={notePublic} onChange={(e) => setNotePublic(e.target.value)} placeholder="Add any additional notes here..." rows={2} className={`${inputClasses} min-h-[72px] flex-1 resize-none`} />
              </label>
              <label className="flex flex-1 flex-col gap-1">
                <span className="text-sm text-text">Note (private)</span>
                <textarea value={notePrivate} onChange={(e) => setNotePrivate(e.target.value)} rows={2} className={`${inputClasses} min-h-[72px] flex-1 resize-none`} />
              </label>
            </div>
          </Card>
        </div>
      </div>
      </StickyFormShell>

      {showCustomerModal && (
        <QuickCustomerCreateModal
          onClose={() => setShowCustomerModal(false)}
          onCreated={(created) => {
            setCustomerId(created.id)
            setShowCustomerModal(false)
          }}
        />
      )}
      {showProductModal && (
        <QuickProductCreateModal
          onClose={() => setShowProductModal(false)}
          onCreated={() => setShowProductModal(false)}
        />
      )}
    </>
  )
}
