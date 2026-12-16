// "Upload Products" / "Download Sample" of the New quotation page (classic comm/propal/index_v2.php + js/proposal_v2.js, read on 172.16.5.10).
// The classic page reads the CSV in the browser: skip the header line, take 6 columns per row, find the product by its ref, and add one line.
// Nothing here calls the backend; the products come from the product list the form already has.
import type { ProductRow } from '../products/products.queries'

// The file the classic "Download Sample" button gives (comm/propal/generatecsv.php?action=download_sample): the header line only.
export const QUOTATION_SAMPLE_FILENAME = 'productQuotation.csv'
export const QUOTATION_SAMPLE_CSV = '"Product Ref",Qty,Price(Exclusive),Price(Inclusive),"Multicurrency Price(Exclusive)","Multicurrency Price(Inclusive)"\n'

export interface UploadedRow {
  ref: string
  qty: number
  priceExcl: number
  priceIncl: number
  multiExcl: number
  multiIncl: number
}

// Same rule as the classic parseCSVLine: a double quote switches "inside quotes" on or off and is dropped, a comma outside quotes ends the field.
export function parseCsvLine(line: string): string[] {
  const out: string[] = []
  let inQuotes = false
  let field = ''
  for (const ch of line) {
    if (ch === '"') inQuotes = !inQuotes
    else if (ch === ',' && !inQuotes) {
      out.push(field)
      field = ''
    } else field += ch
  }
  out.push(field)
  return out
}

// Rows after the header line. Empty lines are skipped; a row with fewer than 6 columns or no product ref is an error (counted, not added).
export function parseQuotationCsv(text: string): { rows: UploadedRow[]; errors: number } {
  const rows: UploadedRow[] = []
  let errors = 0
  const lines = text.split(/\r\n|\n/)
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue
    const c = parseCsvLine(lines[i])
    const ref = String(c[0] ?? '').trim()
    if (c.length < 6 || !ref) {
      errors++
      continue
    }
    rows.push({ ref, qty: parseFloat(c[1]) || 0, priceExcl: parseFloat(c[2]) || 0, priceIncl: parseFloat(c[3]) || 0, multiExcl: parseFloat(c[4]) || 0, multiIncl: parseFloat(c[5]) || 0 })
  }
  return { rows, errors }
}

export interface UploadedLine {
  productId: string
  description: string
  qty: number
  unitPrice: number
  vatRate: number
  vatCode: string
  buyingPrice: number
}

// The price of the line, in the order the classic page uses: Price(Inclusive), else Price(Exclusive), else the multicurrency prices divided by the
// exchange rate, else the product's own price. The excl. price is always worked out from the incl. one with the product's VAT rate.
export function uploadedUnitPrice(row: UploadedRow, product: Pick<ProductRow, 'priceExclTax'>, vatRate: number, exchangeRate: number): number {
  const rate = exchangeRate > 0 ? exchangeRate : 1
  if (row.priceIncl) return row.priceIncl / (1 + vatRate / 100)
  if (row.priceExcl) return row.priceExcl
  if (row.multiExcl) return row.multiExcl / rate
  if (row.multiIncl) return row.multiIncl / rate / (1 + vatRate / 100)
  return product.priceExclTax
}

// A product that is not in the list, or a quantity of 0 or less, is an error and no line is added (the classic page counts a 0 quantity as added
// although it shows "valid quantity and price" and adds nothing; here the count says what was really added).
export function buildUploadedLines(rows: UploadedRow[], products: ProductRow[], exchangeRate: number): { lines: UploadedLine[]; errors: number } {
  const byRef = new Map<string, ProductRow>()
  for (const p of products) if (!byRef.has(p.ref)) byRef.set(p.ref, p)
  const lines: UploadedLine[] = []
  let errors = 0
  for (const row of rows) {
    const p = byRef.get(row.ref)
    if (!p || row.qty <= 0) {
      errors++
      continue
    }
    const unitPrice = uploadedUnitPrice(row, p, p.vatRatePct, exchangeRate)
    if (unitPrice < 0) {
      errors++
      continue
    }
    lines.push({ productId: p.id, description: p.label, qty: row.qty, unitPrice, vatRate: p.vatRatePct, vatCode: p.vatCode, buyingPrice: p.costPrice })
  }
  return { lines, errors }
}

// The message the classic page shows after an upload.
export function uploadSummary(added: number, errors: number): string {
  return `Processed ${added} products successfully.${errors > 0 ? ` ${errors} products had errors.` : ''}`
}
