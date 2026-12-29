import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { ListKpiCard, ListKpiRow } from '../../../shared/components/ListKpiCard'
import { BannerNote, InBanner } from '../../../shared/components/layout/bannerSlot'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { formatMoney, formatNumber } from '../../../utils/format'
import { PrintPreviewDialog } from '../../expenses/components/PrintPreviewDialog'
import { freightTotals, useFreightInvoices, usDate, type FreightApiItem } from '../freightInvoices.data'
import { FreightInvoiceCreateForm } from './FreightInvoiceCreateForm'

// "Freight invoices" (the live compta/facture/freight-invoice-list.php): customer invoices billed per km / tonne with route and vehicle details, read from
// compta/facture/fapi/freight_invoices.php. "New freight invoice" (compta/facture/freight-invoice.php) is FreightInvoiceCreateForm.tsx.
export function FreightInvoicesPage({ mode }: { mode: 'list' | 'new' }) {
  if (mode === 'new') return <FreightInvoiceCreateForm />
  return <FreightInvoicesList />
}

const dash = (v: string | number | null | undefined) => (v === '' || v === null || v === undefined ? '' : String(v))

function FreightInvoicesList() {
  const q = useFreightInvoices()
  const [pdf, setPdf] = useState<{ url: string; id: number } | null>(null)
  const rows = q.data
  const totals = useMemo(() => freightTotals(rows ?? []), [rows])

  const columns = useMemo<DataColumn<FreightApiItem>[]>(
    () => [
      {
        key: 'ref',
        header: 'Invoice',
        sort: true,
        value: (r) => r.ref,
        cell: (r) => (
          <Link to={ROUTES.invoiceDetail.replace(':id', String(r.id))} className="font-medium text-brand hover:underline">
            {r.ref}
          </Link>
        ),
      },
      { key: 'date', header: 'Date', sort: true, fit: true, value: (r) => r.date, cell: (r) => usDate(r.date) },
      {
        key: 'customer',
        header: 'Customer',
        sort: true,
        value: (r) => r.customer.name,
        cell: (r) =>
          r.customer.id ? (
            <Link to={ROUTES.customerDetail.replace(':id', String(r.customer.id))} className="text-brand hover:underline">
              {r.customer.name}
            </Link>
          ) : (
            r.customer.name
          ),
      },
      { key: 'route', header: 'Route', value: (r) => r.route.label, cell: (r) => <span title={r.route.via ? `via ${r.route.via}` : undefined}>{r.route.label}</span> },
      { key: 'km', header: 'Km', num: true, sort: true, value: (r) => r.distance_km, cell: (r) => formatNumber(r.distance_km) },
      { key: 't', header: 'T', num: true, sort: true, value: (r) => r.weight_t, cell: (r) => r.weight_t.toFixed(2) },
      { key: 'vehicle', header: 'Vehicle', value: (r) => r.vehicle_reg, cell: (r) => dash(r.vehicle_reg) },
      { key: 'waybill', header: 'Waybill', value: (r) => r.waybill_no, cell: (r) => dash(r.waybill_no) },
      { key: 'ht', header: 'Excl. VAT', num: true, sort: true, value: (r) => r.total_ht, cell: (r) => formatMoney(r.total_ht) },
      { key: 'ttc', header: 'Total', num: true, sort: true, value: (r) => r.total_ttc, cell: (r) => formatMoney(r.total_ttc) },
      { key: 'status', header: 'Status', value: (r) => r.status_label, cell: (r) => r.status_label },
      {
        key: 'zra',
        header: 'ZRA',
        value: (r) => r.zra.label,
        cell: (r) => (
          <span title={r.zra.status || undefined} className={r.zra.state === 'accepted' ? 'text-success-fg' : r.zra.state === 'rejected' ? 'text-danger-fg' : 'text-text-muted'}>
            {r.zra.label}
          </span>
        ),
      },
      {
        key: 'pdf',
        header: 'PDF',
        cell: (r) =>
          r.pdf_url ? (
            <button type="button" onClick={() => setPdf({ url: r.pdf_url as string, id: r.id })} className="text-brand hover:underline">
              PDF
            </button>
          ) : null,
      },
    ],
    [],
  )

  return (
    <div className="-m-6 flex min-h-0 flex-1 flex-col">
      <BannerNote>Customer invoices billed per km / tonne, with route and vehicle details.</BannerNote>
      <InBanner>
        <Link to={ROUTES.freightInvoiceCreate} className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-2 text-sm font-medium text-white hover:opacity-90">
          <Plus size={14} /> New freight invoice
        </Link>
      </InBanner>
      <div className="flex min-h-0 flex-1 flex-col space-y-4 px-[16px] py-4">
        <ListKpiRow count={4}>
          <ListKpiCard label="Freight invoices" value={formatNumber(totals.count)} caption="freight invoices" />
          <ListKpiCard label="Validated, excl. VAT" value={formatMoney(totals.exclVat)} caption="validated, excl. VAT (ZMW)" />
          <ListKpiCard label="Km invoiced" value={formatNumber(totals.km)} caption="km invoiced" />
          <ListKpiCard label="Tonnes invoiced" value={totals.tonnes.toFixed(2)} caption={`${formatNumber(totals.accepted)} accepted by ZRA`} />
        </ListKpiRow>
        <DataTable
          mode="client"
          columns={columns}
          rows={q.isLoading ? undefined : rows}
          loading={q.isLoading}
          error={q.error}
          onRetry={() => void q.refetch()}
          getRowId={(r) => String(r.id)}
          initialQuery={{ sort: 'ref', dir: 'desc' }}
          searchPlaceholder="Search invoice, customer, route, vehicle…"
          searchMatch={(r, s) => [r.ref, r.customer.name, r.route.label, r.vehicle_reg, r.waybill_no].some((v) => v.toLowerCase().includes(s.toLowerCase()))}
          emptyTitle="No freight invoices"
          exportTitle="Freight invoices"
          exportData={(list) => ({
            headers: ['Invoice', 'Date', 'Customer', 'Route', 'Km', 'T', 'Vehicle', 'Waybill', 'Excl. VAT', 'Total', 'Status', 'ZRA'],
            rows: list.map((r) => [r.ref, usDate(r.date), r.customer.name, r.route.label, String(r.distance_km), r.weight_t.toFixed(2), r.vehicle_reg, r.waybill_no, formatMoney(r.total_ht), formatMoney(r.total_ttc), r.status_label, r.zra.label]),
          })}
        />
      </div>
      {pdf && <PrintPreviewDialog url={pdf.url} invoiceId={pdf.id} onClose={() => setPdf(null)} />}
    </div>
  )
}
