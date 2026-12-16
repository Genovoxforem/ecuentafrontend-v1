import { useState } from 'react'
import { inputClasses } from './FormField'

// The "Scan or type barcode..." box of the live New Sales Order and New Quotation pages (core/js/barcode_scan_helper.js): Enter puts the
// product with that barcode into the line entry row, where "Add" takes it. Unit-of-measure barcodes are not covered (these forms have no unit).
export function BarcodeScanInput({ products, onFound }: { products: { id: string | number; barcode?: string | null }[] | undefined; onFound: (productId: string) => void }) {
  const [code, setCode] = useState('')
  const [notFound, setNotFound] = useState('')

  function lookUp() {
    const wanted = code.trim()
    if (!wanted) return
    const product = products?.find((p) => p.barcode === wanted)
    setCode('')
    setNotFound(product ? '' : `Product not found for barcode: ${wanted}`)
    if (product) onFound(String(product.id))
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <input
        type="text"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return
          e.preventDefault()
          lookUp()
        }}
        placeholder="Scan or type barcode..."
        aria-label="Scan product barcode"
        autoComplete="off"
        className={`${inputClasses} !w-56`}
      />
      {notFound && (
        <p role="alert" className="text-xs text-danger">
          {notFound}
        </p>
      )}
    </div>
  )
}
