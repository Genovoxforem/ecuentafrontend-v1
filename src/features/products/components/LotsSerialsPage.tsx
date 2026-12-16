import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Hash, Plus } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { ListPagination } from '../../../shared/components/ListPagination'
import { ROUTES } from '../../../routes'
import { InBanner } from '../../../shared/components/layout/bannerSlot'
import { useLotList } from '../productTools.queries'
import { LegacyLoadingCard, LegacyErrorCard } from './LegacyReportStates'

const COLUMNS = ['Lot/Serial', 'Product', 'Sell-By Date', 'Eat-By Date', 'Creation Date']
// The live list's page sizes and its default of 250 (product/stock/fapi/lots.php serves them all since fapi round 14: limit=250 and
// limit=10000 answer as asked, checked 12 Dec 2026).
const PER_PAGE = [10, 15, 20, 25, 50, 100, 250, 500, 1000, 5000, 10000]

// The live "List of lot/serials" (product/stock/productlot_list.php): the count, the page size and New in the title row, then Lot/Serial, Product,
// Sell-By Date, Eat-By Date, Creation Date. No search box or other filter. Lots and serial numbers — product/stock/fapi/lots.php (server-side filters and
// paging, with the create / update / delete the classic card never wired up; see
// LotSerialDetailPage). An older backend falls back to scraping
// product/stock/productlot_list.php, read-only.
export function LotsSerialsPage() {
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(250)
  const { data, isLoading, isError, error, refetch, isFetching } = useLotList({ batch: '', expired: false, page, limit })

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
          <Hash size={20} className="text-brand" /> List of lot/serials
        </h2>
        <InBanner>
          <span className="text-lg font-semibold text-text!">{data ? data.total : ''}</span>
          <select
            value={limit}
            onChange={(e) => {
              setLimit(Number(e.target.value))
              setPage(1)
            }}
            className="rounded-md border border-input-border bg-input-bg px-2 py-2 text-sm text-text"
            aria-label="Rows per page"
          >
            {PER_PAGE.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          {data?.canCreate && (
            <Link to={ROUTES.productLotSerialDetail.replace(':id', 'new')} aria-label="New lot/serial" title="New lot/serial" className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md bg-brand px-4 text-sm font-medium text-white hover:bg-brand-hover">
              <Plus size={16} /> New
            </Link>
          )}
        </InBanner>
      </div>

      {isError && <LegacyErrorCard title="Couldn't load lots/serials" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />}
      {isLoading && <LegacyLoadingCard label="Loading lot/serial records…" />}

      {data && (
        <>
          <Card className="!p-0 !h-auto overflow-hidden">
            {isFetching && <p className="px-3 pt-2 text-xs text-text-faint">Refreshing…</p>}
            <div className="overflow-auto max-h-[70vh]">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10">
                  <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border bg-surface">
                    {COLUMNS.map((col, i) => (
                      <th key={col || i} className="font-medium px-3 py-2.5 whitespace-nowrap">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.rows.length === 0 ? (
                    <tr>
                      <td className="px-3 py-4 text-text-faint italic" colSpan={COLUMNS.length}>
                        No Record Found
                      </td>
                    </tr>
                  ) : (
                    data.rows.map((row, i) => (
                      <tr key={row.id ?? `${row.batch}-${i}`} className="border-b border-border hover:bg-surface-hover">
                        <td className="px-3 py-2.5">
                          {row.id ? (
                            <Link to={ROUTES.productLotSerialDetail.replace(':id', row.id)} className="text-brand hover:underline font-medium">
                              {row.batch}
                            </Link>
                          ) : (
                            row.batch
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {row.productId ? (
                            <Link to={ROUTES.productDetail.replace(':id', row.productId)} className="text-brand hover:underline">
                              {row.productLabel || row.productRef || `#${row.productId}`}
                            </Link>
                          ) : (
                            <span className="text-text!">{row.productLabel}</span>
                          )}
                          {row.productRef && <span className="block text-xs text-text-faint">Ref: {row.productRef}</span>}
                        </td>
                        <td className="px-3 py-2.5 text-text-muted whitespace-nowrap">{row.sellBy || '-'}</td>
                        <td className="px-3 py-2.5 text-text-muted whitespace-nowrap">{row.eatBy || '-'}</td>
                        <td className="px-3 py-2.5 text-text-muted whitespace-nowrap">{row.created || '-'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
          <ListPagination page={page} perPage={limit} total={data.total} onPageChange={setPage} />
        </>
      )}
    </div>
  )
}
