import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ROUTES } from '../../../routes'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { ListDateRange, ListKpiCard, ListKpiRow } from '../../../shared/components/ListKpiCard'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { isoInRange, usDateFromIso } from '../../../utils/dates'
import { formatMoney, formatNumber } from '../../../utils/format'
import { useAdvancePayments, type AdvancePaymentRow } from '../advancePayments.queries'
import { BackendFileLink } from '../../../shared/components/BackendFileLink'

// compta/facture/advance_list.php since the Dec 2026 server update, titled "Customer Advance Payments" (compta/facture/js/advance-list.js, an AcwsList
// over advancelist_ajax.php): its search, payment-date range, four cards, columns and "Filtered totals" footer.
// Not repeated here: the page's status tabs (advance-list.js sets no tabs of its own, so the list component's default invoice tabs show; what they
// filter on an advance is not known: newecuenta has one advance, ADV-000001, status 0). The Action column is here since 28 Dec 2026.
function matchesSearch(r: AdvancePaymentRow, query: string) {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return [r.ref, r.thirdParty ?? ''].some((field) => field.toLowerCase().includes(q))
}

export function AdvancePaymentListPage() {
  const { data, isLoading, error, refetch } = useAdvancePayments()
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const rows = useMemo(() => (data ? data.items.filter((r) => isoInRange(r.date, dateFrom, dateTo)) : undefined), [data, dateFrom, dateTo])
  // Like the classic cards, these count what the table holds.
  const shown = (rows ?? []).filter((r) => matchesSearch(r, search))
  const cards = {
    thirdParties: new Set(shown.map((r) => r.socid ?? r.thirdParty).filter(Boolean)).size,
    amount: shown.reduce((sum, r) => sum + r.amount, 0),
    remaining: shown.reduce((sum, r) => sum + r.remaining, 0),
  }

  const columns = useMemo<DataColumn<AdvancePaymentRow>[]>(
    () => [
      { key: 'ref', header: 'Ref', sort: true },
      { key: 'date', header: 'Date', sort: true, fit: true, cell: (r) => usDateFromIso(r.date) },
      {
        key: 'thirdParty',
        header: 'Third-party',
        sort: true,
        value: (r) => r.thirdParty ?? '',
        cell: (r) =>
          r.socid ? (
            <Link to={ROUTES.customerDetail.replace(':id', String(r.socid))} className="text-brand hover:underline">
              {r.thirdParty}
            </Link>
          ) : (
            r.thirdParty
          ),
      },
      { key: 'paymentTypeLabel', header: 'Payment Mode', cell: (r) => r.paymentTypeLabel ?? '' },
      { key: 'amount', header: 'Total Advance', sort: true, num: true, cell: (r) => formatMoney(r.amount) },
      {
        key: 'author',
        header: 'Author',
        sort: true,
        value: (r) => r.author ?? '',
        cell: (r) =>
          r.authorId ? (
            <Link to={ROUTES.userDetail.replace(':id', String(r.authorId))} className="text-brand hover:underline">
              {r.author}
            </Link>
          ) : (
            r.author
          ),
      },
      // live Action cell (advancelist_ajax.php, 28 Dec 2026): View and Download of the advance receipt PDF; the file is fetched the way
      // every other server file is (BackendFileLink: the classic sign-in is asked once while the receipt has no key download, BUG-286)
      {
        key: 'action',
        header: 'Action',
        fit: true,
        cell: (r) => (
          <div className="flex gap-1.5">
            {r.receiptUrl && (
              <BackendFileLink href={r.receiptUrl} className="rounded-md border border-border px-2 py-0.5 text-xs font-medium text-text hover:bg-surface-hover">
                View
              </BackendFileLink>
            )}
            {r.downloadUrl && (
              <BackendFileLink href={r.downloadUrl} download className="rounded-md border border-border px-2 py-0.5 text-xs font-medium text-text hover:bg-surface-hover">
                Download
              </BackendFileLink>
            )}
          </div>
        ),
      },
    ],
    [],
  )

  return (
    <div className="-m-6 flex-1 flex flex-col min-h-0">
      <BannerNote>Advance payments received from customers</BannerNote>
      <div className="flex-1 flex flex-col min-h-0 space-y-4 px-[16px] py-4">
        <ListKpiRow count={4}>
          <ListKpiCard label="Advances" value={formatNumber(shown.length)} caption="in this view" />
          <ListKpiCard label="Third parties" value={formatNumber(cards.thirdParties)} caption="with advance payments" />
          <ListKpiCard label="Total advance" value={`${formatMoney(cards.amount)} ZMW`} caption="received" />
          <ListKpiCard label="Remaining" value={`${formatMoney(cards.remaining)} ZMW`} caption="unused balance" tone="ok" />
        </ListKpiRow>
        <DataTable
          mode="client"
          columns={columns}
          rows={rows}
          loading={isLoading}
          error={error}
          onRetry={() => void refetch()}
          getRowId={(r, i) => `${r.ref}|${i}`}
          initialQuery={{ sort: 'date', dir: 'desc' }}
          searchPlaceholder="Search ref or third-party…"
          searchMatch={matchesSearch}
          onSearch={setSearch}
          resetKey={`${dateFrom}|${dateTo}`}
          emptyTitle="No advance payments"
          emptyText="Adjust the filters or record a new advance payment."
          filters={<ListDateRange fromLabel="Payment date from" toLabel="Payment date to" from={dateFrom} to={dateTo} onFrom={setDateFrom} onTo={setDateTo} />}
          canClear={Boolean(dateFrom || dateTo)}
          onClear={() => {
            setDateFrom('')
            setDateTo('')
          }}
          exportTitle="Customer Advance Payments"
          exportData={(list) => ({
            headers: ['Ref', 'Date', 'Third-party', 'Payment Mode', 'Total Advance', 'Author'],
            rows: list.map((r) => [r.ref, usDateFromIso(r.date), r.thirdParty ?? '', r.paymentTypeLabel ?? '', formatMoney(r.amount), r.author ?? '']),
          })}
          footerRow={(list) => (
            <tr className="border-t border-border bg-surface font-bold text-text!">
              <th colSpan={4} className="px-4 py-3 text-right">
                Filtered totals ({formatNumber(list.length)} advances)
              </th>
              <th className="px-4 py-3 text-right tabular-nums">{formatMoney(list.reduce((sum, r) => sum + r.amount, 0))}</th>
              <th />
            </tr>
          )}
        />
      </div>
    </div>
  )
}
