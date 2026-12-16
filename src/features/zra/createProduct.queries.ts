import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { createProductCategory, searchZraClassification } from '../../api/products'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'
import type { FormOption } from '../products/productConstants'
import { collapse, FORM_OPTIONS_KEY, fetchProductFormOptions } from '../products/productFormOptions.queries'

// Re-exports the form options from products/productFormOptions.queries.ts for existing imports.
export { mapProductFormOptions, useProductFormOptions, type ProductFormOptions } from '../products/productFormOptions.queries'
export type { FormOption } from '../products/productConstants'

// The "Add Products" flow of the ZRA module, wired to what the backend itself
// uses (custom/zra/zra-import.php and the endpoints its own scripts call):
//   - form options and their default selections: products/productFormOptions.queries.ts
//     (GET /product/fapi/form_options.php);
//   - ASYCUDA prefill:   GET core/fapi/quicklinks.php?type=get_importproduct&taskCd= (read only, key authenticated; replaces the classic quicklinks_ajax.php);
//   - classification search: GET /product/fapi/zra_classification.php?q= (JSON; the
//     older custom/zra/productclassification.php answers when that is not deployed);
//   - new tag/category:  POST /product/fapi/categories.php?action=create (JSON, returns
//     the new id; the older product/ajax/products.php answers when that is not deployed);
//   - create product:    POST /custom/zra/ajax_products.php  type=addproducts
//     (inserts the product AND registers it with the ZRA gateway in one request).

// ---------------------------------------------------------------------------
// ASYCUDA prefill
// ---------------------------------------------------------------------------

// Everything the backend's own "Add Products" script copies out of the ASYCUDA
// declaration line into the form. The unit codes are the declaration's own
// (pkgUnitCd / qtyUnitCd); pickUnitByCode() turns them into the real form option
// exactly like the page's selectUnitByCode().
export interface ProductPrefill {
  ref: string
  label: string
  taskCode: string
  countryId: string
  qtyUnit: string // the backend's own fallback, "<rowid> (<code>)" or a blank-ish " ()"
  packUnit: string
  qtyUnitCode: string
  packUnitCode: string
  price: string
  weight: string
}

interface RawPrefill {
  error?: string
  taskcode?: string
  proreference?: string
  product?: string
  country_id?: string | number
  pack_unit?: string
  qty_unit?: string
  response?: { hsCd?: string; itemNm?: string; pkgUnitCd?: string; qtyUnitCd?: string; invcFcurAmt?: string | number; totWt?: string | number }
}

export function useProductPrefill(taskCode: string | null) {
  return useQuery({
    queryKey: ['zra', 'asycuda-imports', 'prefill', taskCode],
    queryFn: async (): Promise<ProductPrefill> => {
      // A task code with no import line answers 404 "Import product not found" (the classic page answered 200 {error}); fapiGet raises it as an Error with that message.
      const data = await fapiGet<RawPrefill>('/core/fapi/quicklinks.php', { type: 'get_importproduct', taskCd: taskCode ?? '' })
      if (data.error) throw new Error(data.error)
      const r = data.response ?? {}
      return {
        ref: String(r.hsCd || data.proreference || ''),
        label: String(r.itemNm || data.product || ''),
        taskCode: String(data.taskcode || taskCode || ''),
        countryId: data.country_id != null ? String(data.country_id) : '',
        qtyUnit: data.qty_unit ?? '',
        packUnit: data.pack_unit ?? '',
        // Same code translation as the backend's script: CT -> PACK, KG -> U.
        packUnitCode: String(r.pkgUnitCd ?? '').toUpperCase() === 'CT' ? 'PACK' : String(r.pkgUnitCd ?? ''),
        qtyUnitCode: String(r.qtyUnitCd ?? '').toUpperCase() === 'KG' ? 'U' : String(r.qtyUnitCd ?? ''),
        price: r.invcFcurAmt != null ? String(r.invcFcurAmt) : '',
        weight: r.totWt != null ? String(r.totWt) : '',
      }
    },
    enabled: !!taskCode,
    staleTime: 1000 * 30,
  })
}

// The option whose value ends in "(CODE)" for the given unit code, else the
// backend's own fallback when that is a real option, else nothing.
export function pickUnitByCode(options: FormOption[], code: string, fallback: string): string {
  const wanted = code.toUpperCase()
  if (wanted) {
    const hit = options.find((o) => o.value.match(/\(([^)]+)\)$/)?.[1].toUpperCase() === wanted)
    if (hit) return hit.value
  }
  return options.some((o) => o.value === fallback) ? fallback : ''
}

// ---------------------------------------------------------------------------
// Product classification typeahead
// ---------------------------------------------------------------------------

export interface ProductClassification {
  id: string
  code: string
  label: string
}

// product/fapi/zra_classification.php?q= only (21 Nov 2026: the classic custom/zra/productclassification.php fallback was removed; the endpoint
// answered live that day, q=beer -> 50202201 Beer).
export function useProductClassificationSearch(term: string) {
  return useQuery({
    queryKey: ['zra', 'product-classifications', term],
    queryFn: async (): Promise<ProductClassification[]> => {
      // The dictionary holds ~150,000 rows, so the endpoint wants two characters or more.
      const found = await searchZraClassification(term.trim())
      return found.items.map((r) => ({ id: r.code, code: r.code, label: collapse(r.label) }))
    },
    enabled: term.trim().length >= 2,
    staleTime: 1000 * 30,
  })
}

// ---------------------------------------------------------------------------
// Create tag / category
// ---------------------------------------------------------------------------

export interface CreateCategoryInput {
  label: string
  description?: string
  parentId?: string
  // ids currently ticked on the product form; the backend action takes them along
  selected?: string[]
}

// POST /product/fapi/categories.php?action=create returns the new category's id straight away (a duplicate name at the same level is a 409 with
// its own message). The only path since 21 Nov 2026: the classic product/ajax/products.php save_categories fallback (used only when that
// endpoint was missing) was removed.
export function useCreateCategory() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: CreateCategoryInput): Promise<{ categoryId: string; label: string }> => {
      const created = await createProductCategory({ label: input.label, parent: input.parentId ? Number(input.parentId) : 0 })
      // The form's own tag list must show it too.
      await queryClient.fetchQuery({ queryKey: FORM_OPTIONS_KEY, queryFn: fetchProductFormOptions, staleTime: 0 })
      return { categoryId: String(created.id), label: created.label }
    },
  })
}

// ---------------------------------------------------------------------------
// Create product
// ---------------------------------------------------------------------------

export interface CreateProductFullInput {
  ref: string
  label: string
  prodType?: 0 | 1
  statut: string
  statutBuy: string
  finished: string
  // "<code>_<name>" as the typeahead shows it, or just the code; the backend
  // is sent the code (that is what its own typeahead puts in the field).
  itemClassification: string
  itemClassificationCode?: string
  // "Use lot/serial number": status_batch 0 = No, 1 = Yes (lot/serial required). Checked live on newecuenta on 21 Nov 2026: a product created with
  // status_batch=1 through ajax_products.php reads back tobatch 1 (the throwaway product was deleted afterwards).
  lotSerial?: boolean
  // BUG-53 (9 Dec 2026): saved by custom/zra/fapi/ajax_products.php under the classic card's input names. VAT 16 (B) needs TPIN, item code and RRP (422 otherwise).
  publicUrl?: string
  rrp?: string
  manufacturerTpin?: string
  manufacturerItemCode?: string
  notePrivate?: string
  // the vendor company id (one only) and the state / province id of origin
  manufacturerId?: string
  stateId?: string
  customsCode?: string
  countryId: string
  warehouseId?: string
  stockAlertLimit?: string
  desiredStock?: string
  units: string
  packing: string
  price: string
  priceBaseType?: 'HT' | 'TTC'
  priceMin?: string
  vatCategory?: string
  iplCategory?: string
  tourismCategory?: string
  exciseCategory?: string
  barcodeType?: string
  barcode?: string
  weight?: string
  // *Unit fields carry Dolibarr's scale codes (0 = base unit, negative = smaller
  // prefix, 98/99 = imperial) — the values of the real form's unit selects.
  weightUnit?: string
  length?: string
  width?: string
  height?: string
  sizeUnit?: string
  surface?: string
  surfaceUnit?: string
  volume?: string
  volumeUnit?: string
  accountancySell?: string
  accountancySellExport?: string
  accountancyBuy?: string
  accountancyBuyExport?: string
  categories?: string[]
  isWebsite?: boolean
  taskCode?: string
}

export function useCreateProduct() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: CreateProductFullInput): Promise<{ status: number }> => {
      // Whatever the caller leaves out takes the value the real form pre-selects.
      const d = (await queryClient.ensureQueryData({ queryKey: FORM_OPTIONS_KEY, queryFn: fetchProductFormOptions, staleTime: 1000 * 60 * 10 })).defaults
      const pick = (v: string | undefined, key: string, fallback = '') => (v !== undefined && v !== '' ? v : (d[key] ?? fallback))

      const body = new URLSearchParams()
      const set = (k: string, v: string) => body.append(k, v)
      set('asycuda_type', input.taskCode || d.asycuda_type || '0')
      set('prod_type', String(input.prodType ?? d.prod_type ?? '0'))
      set('ref', input.ref)
      set('label', input.label)
      set('statut', input.statut)
      set('statut_buy', input.statutBuy)
      set('itemclassification', input.itemClassificationCode ?? input.itemClassification.split('_')[0])
      set('finished', input.finished)
      set('country_id', input.countryId)
      set('fk_default_warehouse', pick(input.warehouseId, 'fk_default_warehouse', '-1'))
      set('seuil_stock_alerte', input.stockAlertLimit ?? '')
      set('desiredstock', input.desiredStock ?? '')
      set('units', input.units)
      set('packing', input.packing)
      set('price', input.price)
      set('price_base_type', pick(input.priceBaseType, 'price_base_type', 'TTC'))
      set('price_min', input.priceMin ?? '')
      set('tva_tx', pick(input.vatCategory, 'tva_tx', '0'))
      set('iplCatCd', pick(input.iplCategory, 'iplCatCd', '0'))
      set('tlCatCd', pick(input.tourismCategory, 'tlCatCd', '0'))
      set('exciseTxCatCd', pick(input.exciseCategory, 'exciseTxCatCd', '0'))
      set('fk_barcode_type', pick(input.barcodeType, 'fk_barcode_type', '0'))
      set('barcode', input.barcode ?? '')
      set('weight', input.weight ?? '')
      set('weight_units', pick(input.weightUnit, 'weight_units', '0'))
      set('size', input.length ?? '')
      set('sizewidth', input.width ?? '')
      set('sizeheight', input.height ?? '')
      set('size_units', pick(input.sizeUnit, 'size_units', '0'))
      set('surface', input.surface ?? '')
      set('surface_units', pick(input.surfaceUnit, 'surface_units', '0'))
      set('volume', input.volume ?? '')
      set('volume_units', pick(input.volumeUnit, 'volume_units', '0'))
      set('accountancy_code_sell', pick(input.accountancySell, 'accountancy_code_sell', ' '))
      set('accountancy_code_sell_export', pick(input.accountancySellExport, 'accountancy_code_sell_export', ' '))
      set('accountancy_code_buy', pick(input.accountancyBuy, 'accountancy_code_buy', ' '))
      set('accountancy_code_buy_export', pick(input.accountancyBuyExport, 'accountancy_code_buy_export', ' '))
      for (const c of input.categories ?? []) set('categories[]', c)
      if (input.isWebsite) set('is_website', '1') // a checkbox: only posted when ticked
      set('status_batch', input.lotSerial ? '1' : '0')
      // only sent when given (the server leaves a field out of the ZRA payload then); the classic card's own input names
      if (input.publicUrl) set('url', input.publicUrl)
      if (input.rrp) set('rrp', input.rrp)
      if (input.manufacturerTpin) set('manufactuterTpin', input.manufacturerTpin)
      if (input.manufacturerItemCode) set('manufacturerItemCd', input.manufacturerItemCode)
      if (input.notePrivate) set('note_private', input.notePrivate)
      if (input.manufacturerId) set('manufacturer_id', input.manufacturerId)
      if (input.stateId) set('state_id', input.stateId)
      if (input.customsCode) set('customcode', input.customsCode)
      set('type', 'addproducts')

      // custom/zra/fapi/ajax_products.php type=addproducts (API #514, 4 Dec 2026): the classic field names, key-authenticated. 201 {id, product,
      // zra, import_row}; 422 (required fields), 409 (duplicate ref, or the ZRA module on without TPIN / branch) and 503 (ZRA not reachable)
      // come before anything is written, with the reason as the error text. The backend compared the writes with the classic file in a
      // contract harness; never run on newecuenta (it registers the item at ZRA).
      await fapiPost('/custom/zra/fapi/ajax_products.php', body)
      return { status: 200 }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] })
      queryClient.invalidateQueries({ queryKey: ['zra'] })
    },
  })
}
