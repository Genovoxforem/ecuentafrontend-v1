import { useDeferredValue, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Search } from 'lucide-react'
import { Card } from '../dashboard/DashboardKit'
import { TableExportButtons } from '../TableExportButtons'
import { ListPagination } from '../ListPagination'
import type { ReportTable } from '../../legacyReportTableParser'

const PAGE_SIZE_OPTIONS = [15, 25, 50, 100]

// Result table shared by the legacy "plain report" pages (Payroll, Fixed Asset) (Allowance/Deduction,
// NAPSA, NHIMA, Employer Contribution, Shift Timeline, Special/Holiday Shift
// Salary): export buttons, page-size select and search box like the legacy
// DataTable, with client-side filtering/pagination over the parsed rows.
// heading: a title on the left of the toolbar with the number of entries (live Activity Log, 14 Dec 2026); search: a search box the page draws itself
// (in its filter bar), which then replaces the toolbar one. select: a first "Select" column of checkboxes, by row position (live Sales Invoices);
// toolbar: extra buttons drawn before the export icons.
export interface ReportRowSelect {
  isSelected: (row: number) => boolean
  toggle: (row: number) => void
  // the rows the header box ticks or clears (the filtered rows of the current page)
  setMany: (rows: number[], on: boolean) => void
  canSelect?: (row: number) => boolean
}

export function LegacyReportTable({
  title,
  table,
  hiddenColumns = [],
  heading,
  search: outerSearch,
  emptyText = 'No data available in table',
  select,
  toolbar,
}: {
  title: string
  table: ReportTable
  hiddenColumns?: string[]
  heading?: string
  search?: string
  emptyText?: string
  select?: ReportRowSelect
  toolbar?: ReactNode
}) {
  const [innerSearch, setSearch] = useState('')
  const search = outerSearch ?? innerSearch
  const [pageSize, setPageSize] = useState(15)
  const [page, setPage] = useState(1)
  const deferred = useDeferredValue(search)

  const visible = useMemo(() => table.headers.map((h, i) => ({ h, i })).filter(({ h }) => !hiddenColumns.includes(h)), [table.headers, hiddenColumns])

  // each row keeps its position in the table so the links stay with it when the search narrows the rows
  const filtered = useMemo(() => {
    const q = deferred.trim().toLowerCase()
    const all = table.rows.map((r, idx) => ({ r, idx }))
    if (!q) return all
    return all.filter(({ r }) => r.some((c) => c.toLowerCase().includes(q)))
  }, [table.rows, deferred])
  // a new outer search starts again on page 1
  const [lastOuter, setLastOuter] = useState(outerSearch)
  if (lastOuter !== outerSearch) {
    setLastOuter(outerSearch)
    setPage(1)
  }

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage = Math.min(page, pageCount)
  const pageRows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  function getExportData() {
    return {
      headers: visible.map((v) => v.h),
      rows: filtered.map(({ r }) => visible.map((v) => (r[v.i] ?? '').replace(/\n/g, ', '))),
    }
  }

  return (
    <>
    <Card className="!p-0 overflow-hidden">
      {/* The table standard (shared DataTable): rows per page, the search box, then the export icons at the right end of the toolbar. */}
      <div className="flex flex-wrap items-center justify-end gap-3 p-3 border-b border-border">
        {heading && (
          <h3 className="mr-auto flex items-baseline gap-3 text-sm font-semibold text-text!">
            {heading} <span className="text-xs font-normal text-text-muted">{filtered.length.toLocaleString()} entries</span>
          </h3>
        )}
        <select
          value={pageSize}
          onChange={(e) => {
            setPageSize(Number(e.target.value))
            setPage(1)
          }}
          className="h-9 px-2 rounded-md border border-input-border bg-input-bg text-text text-sm"
          aria-label="Rows per page"
        >
          {PAGE_SIZE_OPTIONS.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
        {outerSearch === undefined && (
        <div className="relative w-full sm:w-72">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            placeholder="Search"
            aria-label="Search"
            style={{ paddingLeft: '2.25rem' }}
            className="h-9 w-full pr-3 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30"
          />
        </div>
        )}
        {toolbar}
        <TableExportButtons title={title} getExportData={getExportData} />
      </div>

      {/* The rows scroll inside this box (its height leaves room for the navbar, banner, filters, this toolbar and the pager), so the filters, the toolbar
          and the column header stay in view; the header row also sticks to the top of the box. */}
      <div className="soft-scrollbar overflow-auto min-h-48 max-h-[calc(100dvh-23rem)]">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10 bg-surface-alt shadow-[0_1px_0_var(--color-border)]">
            <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border">
              {select && (
                <th className="w-10 px-3 py-2">
                  <input
                    type="checkbox"
                    aria-label="Select all rows of this page"
                    checked={pageRows.length > 0 && pageRows.filter(({ idx }) => select.canSelect?.(idx) ?? true).every(({ idx }) => select.isSelected(idx))}
                    onChange={(e) => select.setMany(pageRows.map(({ idx }) => idx).filter((idx) => select.canSelect?.(idx) ?? true), e.target.checked)}
                  />
                </th>
              )}
              {visible.map(({ h, i }) => (
                <th key={i} className="font-medium px-3 py-2 whitespace-nowrap">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 ? (
              <tr>
                <td colSpan={Math.max(visible.length + (select ? 1 : 0), 1)} className="px-3 py-8 text-center italic text-text-faint">
                  {emptyText}
                </td>
              </tr>
            ) : (
              pageRows.map(({ r, idx }, ri) => {
                const isTotal = r.some((c) => /^Total\s*:/i.test(c))
                return (
                  <tr key={ri} className={`border-b border-border last:border-0 ${isTotal ? 'font-semibold' : ''}`}>
                    {select && (
                      <td className="w-10 px-3 py-2">
                        {!isTotal && (select.canSelect?.(idx) ?? true) && <input type="checkbox" aria-label={`Select ${r[0] ?? 'row'}`} checked={select.isSelected(idx)} onChange={() => select.toggle(idx)} />}
                      </td>
                    )}
                    {visible.map(({ i }) => {
                      const to = table.links?.[idx]?.[i]
                      return (
                        <td key={i} className="px-3 py-2 text-text-muted whitespace-pre-line">
                          {to && r[i] ? (
                            <Link to={to} className="text-brand hover:underline">
                              {r[i]}
                            </Link>
                          ) : (
                            (r[i] ?? '')
                          )}
                        </td>
                      )
                    })}
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

    </Card>
      <ListPagination page={safePage} perPage={pageSize} total={filtered.length} onPageChange={setPage} />
    </>
  )
}
