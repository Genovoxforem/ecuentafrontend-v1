import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import type { MemberTable } from '../membersClassic.data'

// The classic Members lists (type.php "Members types", subscription/list.php "List of subscriptions") draw 15 rows a page, 15 / 50 / 100
// (the classic "All" choice has no counterpart in the shared table), and "Nothing here yet / Records will appear here once they are added."
// when empty. The table is the shared DataTable (browser mode) with the footer pager; a cell with a link opens its React page.
const PAGE_SIZES = [15, 50, 100]

interface Row {
  cells: string[]
  links: Array<string | null>
  index: number
}

export function MemberTableList({ table, exportTitle, hiddenColumns = [] }: { table: MemberTable; exportTitle: string; hiddenColumns?: string[] }) {
  const visible = useMemo(() => table.headers.map((h, i) => ({ h, i })).filter(({ h }) => !hiddenColumns.includes(h)), [table.headers, hiddenColumns])
  const rows = useMemo<Row[]>(() => table.rows.map((cells, index) => ({ cells, links: table.links?.[index] ?? [], index })), [table])
  const columns = useMemo<DataColumn<Row>[]>(
    () =>
      visible.map(({ h, i }) => ({
        key: `c${i}`,
        header: h,
        sort: true,
        value: (r) => r.cells[i] ?? '',
        cell: (r) => {
          const text = r.cells[i] ?? ''
          const to = r.links[i]
          return to && text ? (
            <Link to={to} className="text-brand hover:underline">
              {text}
            </Link>
          ) : (
            <span className="whitespace-pre-line">{text}</span>
          )
        },
      })),
    [visible],
  )
  return (
    <DataTable
      mode="client"
      columns={columns}
      rows={rows}
      initialQuery={{ per: PAGE_SIZES[0] }}
      perPageOptions={PAGE_SIZES}
      searchPlaceholder="Search…"
      searchMatch={(r, q) => {
        const needle = q.trim().toLowerCase()
        return !needle || visible.some(({ i }) => (r.cells[i] ?? '').toLowerCase().includes(needle))
      }}
      getRowId={(r) => String(r.index)}
      exportTitle={exportTitle}
      exportData={(matching) => ({ headers: visible.map((v) => v.h), rows: matching.map((r) => visible.map((v) => (r.cells[v.i] ?? '').replace(/\n/g, ', '))) })}
    />
  )
}
