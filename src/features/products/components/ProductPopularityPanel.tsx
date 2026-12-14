import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { getProductPopularity, type PopularityMode, type ProductPopularityItem } from '../../../api/products'
import { TableExportButtons } from '../../../shared/components/TableExportButtons'
import { formatNumber } from '../../../utils/format'
import { LegacyErrorCard } from './LegacyReportStates'

const selectCls = 'h-8 min-w-40 rounded-md border border-input-border bg-input-bg px-2 text-sm font-normal text-text focus:outline-none focus:ring-2 focus:ring-brand/30'
// The classic page's own choices and names.
const MODES: [PopularityMode, string][] = [
  ['propal', 'Proposals'],
  ['commande', 'Orders'],
  ['facture', 'Facture'],
]
const HEADERS = ['Ref.', 'Type', 'Label', 'Qty']
const cells = (p: ProductPopularityItem) => [p.ref, p.type === 1 ? 'Service' : 'Product', p.label, formatNumber(p.qty)]

// The classic list has no pages, so every ranked row is read (the server gives 200 at most per call).
async function readRanking(mode: PopularityMode) {
  const first = await getProductPopularity({ mode, page: 1, limit: 200 })
  const items = [...first.items]
  for (let page = 2; page <= first.pagination.pages; page++) items.push(...(await getProductPopularity({ mode, page, limit: 200 })).items)
  return items
}

// product/popuprop.php: products and services together, ranked in the chosen kind of document
// (product/fapi/popularity.php). Nothing is listed until a kind is chosen and Refresh is pressed.
export function ProductPopularityPanel() {
  const [choice, setChoice] = useState<PopularityMode | ''>('')
  const [mode, setMode] = useState<PopularityMode | ''>('')
  const { data, isFetching, isError, error, refetch } = useQuery({
    queryKey: ['products', 'popularity', 'ranking', mode],
    queryFn: () => readRanking(mode as PopularityMode),
    enabled: mode !== '',
  })

  function refresh() {
    if (choice === mode && mode !== '') void refetch()
    else setMode(choice)
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex flex-wrap items-center gap-2 text-sm font-semibold text-text!">
          List of products/services by popularity
          <select value={choice} onChange={(e) => setChoice(e.target.value as PopularityMode | '')} className={selectCls}>
            <option value="">{' '}</option>
            {MODES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={refresh} disabled={isFetching} className="h-8 rounded-md border border-brand bg-brand px-4 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60">
          Refresh
        </button>
        <div className="ml-auto">
          <TableExportButtons title="Products/Services by popularity" formats={['print', 'excel']} getExportData={() => ({ headers: HEADERS, rows: (data ?? []).map(cells) })} />
        </div>
      </div>

      {isError && <LegacyErrorCard title="Couldn't load the ranking" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />}

      <Card className="!h-auto !p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface text-left text-xs uppercase tracking-wide text-text-faint">
                {HEADERS.map((h) => (
                  <th key={h} className={`px-4 py-2.5 font-medium ${h === 'Qty' ? 'text-right' : ''}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {!data?.length ? (
                <tr>
                  <td colSpan={HEADERS.length} className="px-4 py-6 text-center text-text-faint">
                    {mode === '' ? 'Select the type of object to analyze...' : isFetching ? 'Loading…' : isError ? '—' : 'No record found'}
                  </td>
                </tr>
              ) : (
                data.map((p) => (
                  <tr key={p.product_id} className="border-b border-border last:border-0">
                    {cells(p).map((v, i) => (
                      <td key={HEADERS[i]} className={`px-4 py-2 ${i === 3 ? 'text-right tabular-nums' : i === 2 ? 'text-text!' : 'text-text-muted'}`}>
                        {v}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
