import { flexRender, getCoreRowModel, useReactTable, type ColumnDef, type OnChangeFn, type SortingState } from '@tanstack/react-table'
import { ArrowDown, ArrowUp } from 'lucide-react'

// Per-column display hints read from `columnDef.meta`: `num` right-aligns a number column, `mono` prints a code in a monospaced font.
declare module '@tanstack/react-table' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData, TValue> {
    num?: boolean
    mono?: boolean
  }
}

// A table whose rows, order and page all come from the server (TanStack Table in manual mode): the component only draws the rows it is given and reports which column
// header was clicked. It never sorts or slices anything itself, so the page (a query with page / per / q / sort / dir) stays the single source of truth.
// Sorting is single-column and toggles ascending <-> descending (a column cannot be un-sorted, the server always has an order).
export function ServerDataTable<T>({
  data,
  columns,
  sorting,
  onSortingChange,
  fetching = false,
  getRowId,
}: {
  data: T[]
  columns: ColumnDef<T>[]
  sorting: SortingState
  onSortingChange: OnChangeFn<SortingState>
  /** a new page is loading: the rows on screen are dimmed until it arrives */
  fetching?: boolean
  getRowId?: (row: T, index: number) => string
}) {
  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange,
    getCoreRowModel: getCoreRowModel(),
    getRowId,
    manualSorting: true,
    enableMultiSort: false,
    enableSortingRemoval: false,
    sortDescFirst: false,
  })

  return (
    <div className={`overflow-x-auto transition-opacity ${fetching ? 'opacity-60' : ''}`}>
      <table className="w-full text-sm">
        <thead>
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id} className="border-b border-border text-xs font-bold uppercase tracking-wide text-text-muted">
              {group.headers.map((h) => {
                const sorted = h.column.getIsSorted()
                return (
                  <th
                    key={h.id}
                    className={`px-3 py-3 ${h.column.columnDef.meta?.num ? 'text-right' : 'text-left'}`}
                    aria-sort={h.column.getCanSort() && sorted ? (sorted === 'asc' ? 'ascending' : 'descending') : undefined}
                  >
                    {h.column.getCanSort() ? (
                      <button type="button" onClick={h.column.getToggleSortingHandler()} className="inline-flex items-center gap-1 font-bold uppercase tracking-wide hover:text-text">
                        {flexRender(h.column.columnDef.header, h.getContext())}
                        {sorted === 'asc' && <ArrowUp size={12} />}
                        {sorted === 'desc' && <ArrowDown size={12} />}
                      </button>
                    ) : (
                      flexRender(h.column.columnDef.header, h.getContext())
                    )}
                  </th>
                )
              })}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => (
            <tr key={row.id} className="border-b border-border last:border-b-0">
              {row.getVisibleCells().map((cell) => {
                const meta = cell.column.columnDef.meta
                return (
                  <td key={cell.id} className={`px-3 py-2.5 text-text ${meta?.num ? 'text-right tabular-nums' : ''} ${meta?.mono ? 'font-mono text-xs' : ''}`}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
