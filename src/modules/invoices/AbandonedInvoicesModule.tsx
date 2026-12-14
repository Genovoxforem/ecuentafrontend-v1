import { InvoicesList } from '../../features/invoices/components/InvoicesList'

// The classic "Abandoned (Customers only)" menu entry, list.php?search_status=3: the Sales Invoices list opened on its Abandoned tab.
export function AbandonedInvoicesModule() {
  return <InvoicesList defaultTab="3" />
}
