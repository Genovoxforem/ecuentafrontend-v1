import { useState } from 'react'
import { Package, Search } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { useProfitPerProduct, useProfitPerService, useProfitProducts, useProfitServices } from '../profitPerProduct.data'
import { primaryBtn, ReportError, ReportLoading, SelectField } from './ReportWidgets'
import { TableWithTotals, Title } from './ReceivablesReportViews'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'

// Profit Per Product / Profit per Service: the classic page's form (a select and "View Details") and its table, filled from
// compta/resultat/fapi/profitper_product.php and profitper_service.php (profitPerProduct.data.ts).
export function ProfitPerProductView({ kind = 'product' }: { kind?: 'product' | 'service' }) {
  const service = kind === 'service'
  const title = service ? 'Profit per service' : 'Profit Per Product'
  const noun = service ? 'service' : 'product'
  const products = useProfitProducts(!service)
  const services = useProfitServices(service)
  const options = service ? services : products
  const [chosen, setChosen] = useState('')
  const [asked, setAsked] = useState('')
  const productQ = useProfitPerProduct(service ? '' : asked)
  const serviceQ = useProfitPerService(service ? asked : '')
  const q = service ? serviceQ : productQ
  const list = options.data ?? []
  const shown = list.find((p) => p.value === asked)?.label
  return (
    <div className="space-y-4">
      {service && <BannerNote>Selling price minus cost price for each invoice line of the chosen service. Pick a service, then View details.</BannerNote>}
      <Title icon={Package}>{title}</Title>
      <Card className="!h-auto">
        <div className="flex flex-wrap items-end gap-3">
          <SelectField label={`Select ${noun}`} value={chosen} onChange={setChosen} options={list} blank={`Select ${noun}`} minWidth="min-w-72" />
          <button type="button" disabled={!chosen} onClick={() => setAsked(chosen)} className={primaryBtn}>
            <Search size={14} /> View Details
          </button>
        </div>
      </Card>
      {options.isError && <ReportError error={options.error} onRetry={() => void options.refetch()} />}
      {asked && (
        <>
          {shown && (
            <div className="text-center">
              <p className="text-sm font-semibold text-text">{shown}</p>
            </div>
          )}
          {q.isLoading && <ReportLoading label={`Loading the profit per ${noun}…`} />}
          {q.isError && <ReportError error={q.error} onRetry={() => void q.refetch()} />}
          {q.data && q.data.rows.length > 0 && <TableWithTotals title={title} table={q.data} />}
          {q.data && q.data.rows.length === 0 && (
            <Card className="!h-auto">
              <p className="text-sm italic text-text-faint">No Data Available In Table</p>
            </Card>
          )}
        </>
      )}
    </div>
  )
}
