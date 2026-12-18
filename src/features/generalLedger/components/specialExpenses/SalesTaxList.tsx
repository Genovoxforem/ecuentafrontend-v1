import { Percent } from 'lucide-react'
import { ROUTES } from '../../../../routes'
import { BannerNote } from '../../../../shared/components/layout/bannerSlot'
import { formatMoney } from '../../../../utils/format'
import { KpiCard } from '../../../reports/components/ReportWidgets'
import { JsonListPage } from '../JsonListPage'
import { loadVatPayments } from '../../specialPaymentsFapi'
import { VatTabs } from './VatPeriodBar'

const num = (text: string | undefined) => Number((text ?? '').replace(/[^\d.-]/g, '')) || 0

// compta/tva/fapi/list.php — the real list of sales tax (VAT) payments. Title, subtitle, cards, button and empty text follow the live page (16 Dec 2026).
// The live period tabs (All dates / Month / Quarter / Year / Custom, vs previous) and the type / account selects are not here: list.php takes only the
// search_* fields, so the cards say "all dates".
export function SalesTaxList() {
  return (
    <>
      <BannerNote>Every VAT payment with its period, bank line and account.</BannerNote>
      {/* the live VAT tab bar (16 Dec 2026) */}
      <div className="mb-4">
        <VatTabs active="VAT payments" />
      </div>
      <JsonListPage
        emptyText="No VAT payment matches"
        load={loadVatPayments}
        icon={Percent}
        title="VAT payments"
        queryKey="/compta/tva/list.php"
        addTo={{ label: 'New VAT payment', to: ROUTES.ledgerSalesTaxCreate }}
        linkFor={(header, cell) => {
          const id = new URLSearchParams((cell.href ?? '').split('?')[1] ?? '').get('id')
          return /^Account$/i.test(header) && cell.href?.includes('/compta/bank/card.php') && id ? ROUTES.bankingAccountDetail.replace(':id', id) : null
        }}
        summary={(table) => {
          const paid = num(table.totals[0]?.[8]?.text)
          const count = table.rows.length
          return (
            <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <KpiCard label="VAT paid (all dates)" value={`${formatMoney(paid)} ZMW`} sub={`${count} payment(s)`} tone="blue" />
              <KpiCard label="Average payment" value={`${formatMoney(count ? paid / count : 0)} ZMW`} tone="green" />
            </div>
          )
        }}
        searchable
      />
    </>
  )
}
