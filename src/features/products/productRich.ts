// A row of the "All Products" report: the columns the JSON list lacks (category, desired / reserved / physical stock,
// ZRA status, classification, country, lot status, avatar colours). Filled from product/fapi/list.php (productListMapper.ts).

export interface RichProductRow {
  id: string
  ref: string
  name: string
  productUrl: string | null
  category: string
  price: string
  // Which price `price` is: the product's own base (the list shows it as "45.00 Inc. Tax" like the classic list).
  priceBaseType: 'HT' | 'TTC'
  stockDesired: number
  stockReserved: number
  stockPhysical: number
  // The backend sends no stock figure at all (stock null): shown as before, but not an "Empty" stock.
  stockMissing: boolean
  classification: string | null
  zraStatus: string
  vatCode: string
  country: string
  createdDate: string
  // Parsed from createdDate ("17,Jun 2026") for real chronological sorting
  // — 0 when unparseable, never fabricated.
  createdAt: number
  lotStatus: string
  // The product's nature as the classic list prints it ("Raw Material"); '' when the backend does not send it (AN-201).
  nature: string
  // llx_product.tobatch (0 off, 1 lot, 2 serial); null when the backend does not send it.
  toBatch: number | null
  // The product has a unit of measure (the classic list's "UOM" card counts these).
  hasUnit: boolean
  // The ZRA item registration succeeded (code 000): the live list's green dot on the product icon.
  zraOk: boolean
  // llx_product.seuil_stock_alerte: the live list puts a warning sign on a stock below it; null = no alert level set (no sign, as live).
  stockAlert: number | null
  // The legacy row's own colored circular icon badge (background + icon
  // color, e.g. "#e8f0fe" / "#397db9") — carried through as-is so the React
  // list can render the same per-product avatar instead of a flat icon.
  avatarBg: string | null
  avatarColor: string | null
}
