import { Card } from '../../../shared/components/dashboard/DashboardKit'

// Live "Freight invoices" (compta/facture/freight-invoice-list.php) and "New freight invoice" (freight-invoice.php) are server-drawn pages: the list is
// printed into the page and the form is submitted as a normal form. The server has no key (fapi) endpoint for either, so the app has no data to show or
// save. This card says so, instead of the "Page Not Available" page the menu rows used to open. Tracked as BUG-256.
export function FreightInvoicesPage({ mode }: { mode: 'list' | 'new' }) {
  return (
    <Card className="!h-auto items-center py-10 text-center">
      <p data-banner-keep className="font-semibold text-text!">{mode === 'list' ? 'Freight invoices' : 'New freight invoice'}</p>
      <p className="mt-1 text-sm text-text-muted">Not available in this app yet: the server has no API for freight invoices.</p>
    </Card>
  )
}
