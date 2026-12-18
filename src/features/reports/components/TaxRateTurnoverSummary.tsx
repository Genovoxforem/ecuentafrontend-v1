import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../../api/fapiEnvelope'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { KpiCard } from './ReportWidgets'

// The cards and the VAT-rate table above the monthly blocks of the live "Turnover invoiced, By sale tax rate" page (compta/stats/byratecountry.php, 16 Dec 2026),
// from compta/stats/fapi/byratecountry.php: VAT rates (count + country), Sales HT, Purchases HT, Margin (sales less purchases), then one row per
// dictionary rate (Tax rate / Code / LocalTax1 / LocalTax2 / Sale account. code / Purchase account. code / Sales HT / Purchases HT / Note).
// The JSON also answers a rate row without a code (the amounts of invoice lines whose VAT code is empty); live lists the 9 coded rates only, so it is left out.
// Not in the JSON: the live Mode tabs (Turnover collected answers invoiced only).

interface FapiRate {
  rate: number
  code: string | null
  localtax1: number
  localtax2: number
  accountancy_code_sell: string
  accountancy_code_buy: string
  note: string | null
  sales_ht: number
  purchases_ht: number
}

interface FapiByRate {
  country_code: string
  vat_rates: FapiRate[]
  sales: { total_ht: number }
  purchases: { total_ht: number }
}

const four = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
const two = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const th = 'px-3 py-2 text-xs font-medium uppercase text-text-faint'
const num = 'px-3 py-2 text-right tabular-nums'

export function TaxRateTurnoverSummary() {
  const q = useQuery({ queryKey: ['reports', 'byRateSummary'], queryFn: () => fapiGet<FapiByRate>('/compta/stats/fapi/byratecountry.php', {}), staleTime: 30_000 })
  if (!q.data) return null
  const d = q.data
  const rates = d.vat_rates.filter((r) => r.code)
  const sales = Number(d.sales.total_ht) || 0
  const purchases = Number(d.purchases.total_ht) || 0
  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="VAT rates" value={rates.length} sub={`${d.country_code} · Active`} tone="blue" />
        <KpiCard label="Sales HT" value={four(sales)} sub="Customers invoices" tone="green" />
        <KpiCard label="Purchases HT" value={four(purchases)} sub="Vendors invoices" tone="amber" />
        <KpiCard label="Margin" value={four(sales - purchases)} sub="Sales - Purchases" tone="rose" />
      </div>
      <Card className="!h-auto !p-0 overflow-hidden">
        <div className="border-b border-border px-3 py-2 text-sm font-semibold text-text!">
          VAT rates <span className="font-normal text-text-faint">· {rates.length} Active · {d.country_code}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left">
                <th className={th}>Tax rate</th>
                <th className={th}>Code</th>
                <th className={th}>LocalTax1</th>
                <th className={th}>LocalTax2</th>
                <th className={th}>Sale account. code</th>
                <th className={th}>Purchase account. code</th>
                <th className={`${th} text-right`}>Sales HT</th>
                <th className={`${th} text-right`}>Purchases HT</th>
                <th className={th}>Note</th>
              </tr>
            </thead>
            <tbody>
              {rates.map((r) => (
                <tr key={`${r.rate}-${r.code}`} className="border-b border-border hover:bg-surface-hover">
                  <td className="px-3 py-2">{Number(r.rate)}</td>
                  <td className="px-3 py-2">{r.code}</td>
                  <td className="px-3 py-2">{Number(r.localtax1) ? r.localtax1 : '—'}</td>
                  <td className="px-3 py-2">{Number(r.localtax2) ? r.localtax2 : '—'}</td>
                  <td className="px-3 py-2">{r.accountancy_code_sell}</td>
                  <td className="px-3 py-2">{r.accountancy_code_buy}</td>
                  <td className={num}>{two(Number(r.sales_ht) || 0)}</td>
                  <td className={num}>{two(Number(r.purchases_ht) || 0)}</td>
                  <td className="px-3 py-2">{r.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  )
}
