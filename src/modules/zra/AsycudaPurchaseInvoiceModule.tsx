import { ZraPurchaseList } from '../../features/zra/components/ZraPurchaseList'

// ZRA > Create Asycuda Invoice = the live "ASYCUDA Import Invoices" list (fourn/facture/fapi/zra_purchase_list.php source=asycuda), since 29 Dec 2026.
export function AsycudaPurchaseInvoiceModule() {
  return <ZraPurchaseList source="asycuda" />
}
