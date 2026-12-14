import { useSearchParams } from 'react-router-dom'
import { Store } from 'lucide-react'
import { PriceHistoryTab } from './PriceHistoryTab'
import { PriceListsTab } from './PriceListsTab'
import { PriceSettingsTab } from './PriceSettingsTab'
import { ProductBulkPricePage } from './ProductBulkToolsPages'

// The tabs and their names as on the classic screen (#lists, #wizard, #history, #settings).
const TABS = [
  ['lists', 'Price lists'],
  ['wizard', 'Bulk update'],
  ['history', 'Update history'],
  ['settings', 'Settings'],
] as const

// product/prod_price_list.php, "Product Prices". The classic Bulk update is a 4-step wizard; here that tab holds the
// existing bulk price change (product/fapi/bulk_price.php: filters, preview, apply).
export function ProductPricesPage() {
  const [params, setParams] = useSearchParams()
  const tab = TABS.find(([key]) => key === params.get('tab'))?.[0] ?? 'lists'
  const open = (key: string) => setParams(key === 'lists' ? {} : { tab: key })

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
          <Store size={22} className="text-brand" /> Product Prices
        </h2>
        <p className="text-sm text-text-muted">Price history, bulk price updates with preview and undo</p>
      </div>
      <nav aria-label="Prices" className="flex flex-wrap gap-1 border-b border-border">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-current={tab === key ? 'page' : undefined}
            onClick={() => open(key)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${tab === key ? 'border-brand font-medium text-brand' : 'border-transparent text-text-muted hover:text-text'}`}
          >
            {label}
          </button>
        ))}
      </nav>
      {tab === 'lists' && <PriceListsTab onBulkUpdate={() => open('wizard')} />}
      {tab === 'wizard' && <ProductBulkPricePage />}
      {tab === 'history' && <PriceHistoryTab />}
      {tab === 'settings' && <PriceSettingsTab />}
    </div>
  )
}
