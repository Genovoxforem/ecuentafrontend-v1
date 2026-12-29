import { useEffect, useState } from 'react'
import { RefreshCw, Info, PackagePlus, SplitSquareHorizontal, CircleCheck, XCircle, X, Search as SearchIcon } from 'lucide-react'
import { useAsycudaImportList, useAsycudaImportCount, useSyncAsycudaImports, useZraUpdateImport, type AsycudaImportRow, type AsycudaUpdateItem } from '../asycudaImport.queries'
import { CreateProductModal } from './CreateProductModal'
import { SplitDetailsModal } from './SplitDetailsModal'
import { CancelReasonModal } from './CancelReasonModal'
import { SuggestionsModal } from './SuggestionsModal'
import { AsycudaProductLink } from './AsycudaProductLink'
import { ListPagination } from './ZraListChrome'
import { isLegacySessionExpired } from '../../../shared/components/BackendUnavailable'
import { Th, TheadRow, useSortableRows } from '../../../shared/components/table/SortableTh'
import { TableExportButtons } from '../../../shared/components/TableExportButtons'
import { BannerNote, InBanner } from '../../../shared/components/layout/bannerSlot'

// The approve/cancel/split-approve mutations below all submit to the LIVE
// ZRA gateway through custom/zra/zraupdateimport.php — a real, working
// endpoint on this backend (see asycudaImport.queries.ts). The one
// realistic failure mode for a same-origin, legacy-session-cookie-
// authenticated endpoint like this is a stale/missing session (see
// isLegacySessionExpired) — centralized here so all call sites give the
// same honest message instead of a raw error.
function describeUpdateError(err: unknown): string {
  if (isLegacySessionExpired(err)) return 'Your session has expired — log out and back in, then try again.'
  return err instanceof Error ? err.message : 'Update failed — please try again.'
}

// The **word** markers match the real page's own bolded key terms per
// bullet (Supplier/Product/Approve/Purchase Invoice) — see NoteLine below.
const NOTES = [
  'Create Supplier by Selecting Imported Country (expect ZAMBIA) To Make Purchase as ASYCUDA Import',
  'Create **Product** by the Same Name of Imported Item Name In the ASYCUDA Import List',
  'Click Approve Button To Import Product To Zra Smart Invoice',
  'Once Succeeded You Get An Alert',
  'Create **Purchase Invoice** For the Approved Item To Update The Stock In Smart Invoice and in ECUENTA',
]

function NoteLine({ text }: { text: string }) {
  const parts = text.split('**')
  return (
    <>
      {parts.map((part, i) => (i % 2 === 1 ? <b key={i}>{part}</b> : part))}
    </>
  )
}

// the classic choices (custom/zra/js/zra-import-list.js, newecuenta 11 Dec 2026): 15 a page by default
const PAGE_SIZE_OPTIONS = [15, 25, 50, 100]

type SortKey = 'seq' | 'declRef' | 'supplier' | 'itemSeq' | 'itemName' | 'price' | 'quantity'

// "Actions" is deliberately not part of this list — it's buttons, not a
// real sortable/exportable field (see the standalone <Th> for it below and
// its omission from getExportData). Every other column's sort value comes
// from row.fields — the same real, already-parsed HTML fields the
// cells themselves render (see asycudaImportMapper.ts) — or a raw row field
// for the plainer columns (# / Seq).
const COLUMNS: { label: string; key: SortKey }[] = [
  { label: '#', key: 'seq' },
  { label: 'Ref No & Decl No', key: 'declRef' },
  { label: 'Supplier & Agent', key: 'supplier' },
  { label: 'Seq', key: 'itemSeq' },
  { label: 'Item Details', key: 'itemName' },
  { label: 'Invoice Details', key: 'price' },
  { label: 'Quantity Details', key: 'quantity' },
]
const COLUMN_LABELS = [...COLUMNS.map((c) => c.label), 'Actions']

function sortValue(row: AsycudaImportRow, key: SortKey): string | number {
  switch (key) {
    case 'seq':
      return row.seqNo
    case 'itemSeq':
      return row.itemSeq
    case 'declRef':
      return row.fields.declRef
    case 'supplier':
      return row.fields.supplierName
    case 'itemName':
      return row.fields.itemName
    case 'price':
      return row.fields.price
    case 'quantity':
      return row.fields.qtyOverPkg
  }
}

const btnCls = {
  primary: 'inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-sky-700 text-white hover:opacity-90 disabled:opacity-60',
  warning: 'inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-amber-700 text-white hover:opacity-90 disabled:opacity-60',
  success: 'inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-green-700 text-white hover:opacity-90 disabled:opacity-60',
  danger: 'inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-danger text-white hover:opacity-90 disabled:opacity-60',
}

function Muted({ children }: { children: React.ReactNode }) {
  return <span className="text-text-faint">{children}</span>
}

// One row's Ref/Decl, Supplier/Agent, Item, Invoice, Quantity cells,
// rendered from the same real fields the old dangerouslySetInnerHTML cells
// carried — see asycudaImportMapper.ts for where each value comes from.
function RowCells({ row }: { row: AsycudaImportRow }) {
  const f = row.fields
  return (
    <>
      <td className="px-3 py-2 whitespace-nowrap text-sm leading-snug">
        <p className="text-text!">
          Decl Ref: <span className="font-semibold">{f.declRef}</span>
        </p>
        <p>
          <Muted>Decl No:</Muted> {f.declNo}
        </p>
        <p>Task Code: {f.taskCode}</p>
        <p>
          <Muted>Decl Date:</Muted> {f.declDate}
        </p>
      </td>
      <td className="px-3 py-2 max-w-[220px] text-sm leading-snug">
        <p className="text-text! font-medium truncate" title={f.supplierName}>
          {f.supplierName}
        </p>
        <p className="truncate" title={f.agentName}>
          <Muted>Agent:</Muted> {f.agentName}
        </p>
      </td>
      <td className="px-3 py-2 text-sm text-text!">{row.itemSeq}</td>
      <td className="px-3 py-2 max-w-[240px] text-sm leading-snug">
        <p className="text-text! font-medium truncate" title={f.itemName}>
          {f.itemName}
        </p>
        <p className="text-xs truncate">
          <Muted>HSN:</Muted> {f.hsn} <Muted>| Origin:</Muted> {f.origin}
        </p>
        <p className="text-xs truncate">
          <Muted>Total Weight:</Muted> {f.totalWeight} <Muted>| Net Weight:</Muted> {f.netWeight}
        </p>
      </td>
      <td className="px-3 py-2 whitespace-nowrap text-sm leading-snug">
        <p>
          <Muted>Price:</Muted> <span className="text-text! font-semibold">{f.price}</span>
        </p>
        <p className="text-xs">
          <Muted>Country:</Muted> {f.currency} <Muted>| Conv Rate:</Muted> {f.convRate}
        </p>
      </td>
      <td className="px-3 py-2 whitespace-nowrap text-sm leading-snug">
        <p className="text-text!">{f.qtyOverPkg}</p>
        <p className="text-xs">
          <Muted>Qty Unit:</Muted> {f.qtyUnit} <Muted>| Pkg Unit:</Muted> {f.pkgUnit}
        </p>
      </td>
    </>
  )
}

export function AsycudaImportList() {
  const [page, setPage] = useState(1)
  const [perPage, setPerPage] = useState(PAGE_SIZE_OPTIONS[0])
  const [declRefInput, setDeclRefInput] = useState('')
  const [declRefFilter, setDeclRefFilter] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [syncing, setSyncing] = useState(false)
  const [createProductTaskCode, setCreateProductTaskCode] = useState<string | null>(null)
  const [splitRow, setSplitRow] = useState<AsycudaImportRow | null>(null)
  const [cancelItem, setCancelItem] = useState<AsycudaUpdateItem | null>(null)
  const [suggestionsRow, setSuggestionsRow] = useState<AsycudaImportRow | null>(null)
  // the classic (i) button opens a "How ASYCUDA import works" dialog, closed until asked for
  const [notesOpen, setNotesOpen] = useState(false)

  // the classic search runs as you type (after a short pause)
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch((cur) => {
        const next = searchInput.trim()
        if (cur !== next) setPage(1)
        return next
      })
    }, 400)
    return () => clearTimeout(t)
  }, [searchInput])

  const { data, isLoading, isError, error, refetch } = useAsycudaImportList({ page, perPage, declRefNum: declRefFilter, search })
  const { data: totalCount } = useAsycudaImportCount(declRefFilter)
  const updateImport = useZraUpdateImport()

  const rows = data?.items ?? []
  const total = data?.total ?? 0
  const { sorted: sortedRows, sort, toggleSort } = useSortableRows<AsycudaImportRow, SortKey>(rows, sortValue)

  function getExportData() {
    return {
      headers: COLUMN_LABELS,
      rows: sortedRows.map((row) => {
        const f = row.fields
        return [
          String(row.seqNo),
          `Decl Ref: ${f.declRef} | Decl No: ${f.declNo} | Task Code: ${f.taskCode} | Decl Date: ${f.declDate}`,
          `${f.supplierName} | Agent: ${f.agentName}`,
          String(row.itemSeq),
          `${f.itemName} | HSN: ${f.hsn} | Origin: ${f.origin}`,
          `Price: ${f.price} | Country: ${f.currency} | Conv Rate: ${f.convRate}`,
          `${f.qtyOverPkg} | Qty Unit: ${f.qtyUnit} | Pkg Unit: ${f.pkgUnit}`,
          '',
        ]
      }),
    }
  }

  function handleApprove(item: AsycudaUpdateItem) {
    if (updateImport.isPending) return
    updateImport.mutate(
      { action: 'approve', item },
      {
        onSuccess: (res) => {
          window.alert(res.status)
          refetch()
        },
        onError: (err) => window.alert(describeUpdateError(err)),
      },
    )
  }

  // "Sync Imports": fetches the import lines from ZRA and stores the new ones (custom/zra/fapi/zra_import.php action=sync), then reads the list
  // again. The backend's message (or its refusal, e.g. ZRA not reachable) is shown.
  const syncImports = useSyncAsycudaImports()
  async function handleSync() {
    setSyncing(true)
    try {
      const r = await syncImports.mutateAsync(declRefFilter || undefined)
      window.alert([r?.result_code && r?.result_message ? `${r.result_code}-${r.result_message}` : '', r?.inserted != null ? `${r.inserted} new import(s) synced` : ''].filter(Boolean).join(' | ') || 'Sync finished.')
      await refetch()
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'The sync failed.')
    } finally {
      setSyncing(false)
    }
  }

  return (
    // Full available height — see PendingPurchaseInvoicesList.tsx for the write-up on why
    // the sticky header block and ListPagination are flex-column siblings around the one
    // scrolling middle region, instead of a short fixed-height box.
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      {/* plain wrapper (no background): the blocks are not merged into the page banner */}
      <div className="space-y-4">
        <BannerNote>ASYCUDA customs items fetched from ZRA, pending product assignment.</BannerNote>
        <InBanner>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setNotesOpen(true)} title="How ASYCUDA import works" aria-label="How ASYCUDA import works" className="grid h-9 w-9 place-items-center rounded-md border border-border bg-surface text-text-muted hover:bg-surface-hover">
              <Info size={15} />
            </button>
            <button type="button" onClick={handleSync} disabled={syncing} className="flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium bg-brand text-white hover:opacity-90 disabled:opacity-60">
              <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
              Sync Imports
            </button>
          </div>
        </InBanner>
        {notesOpen && (
          <div role="dialog" aria-modal="true" aria-labelledby="zraImportInfoLabel" className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-24" onClick={() => setNotesOpen(false)}>
            <div className="w-full max-w-lg rounded-xl border border-border bg-surface shadow-xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <h3 id="zraImportInfoLabel" className="flex items-center gap-2 font-semibold text-text">
                  <Info size={16} /> How ASYCUDA import works
                </h3>
                <button type="button" onClick={() => setNotesOpen(false)} aria-label="Close" className="rounded p-1 text-text-faint hover:bg-surface-hover hover:text-text">
                  <X size={16} />
                </button>
              </div>
              <ul className="list-disc space-y-1 py-4 pl-9 pr-4 text-sm text-text">
                {NOTES.map((note) => (
                  <li key={note}>
                    <NoteLine text={note} />
                  </li>
                ))}
              </ul>
              <div className="flex justify-end border-t border-border px-4 py-3">
                <button type="button" onClick={() => setNotesOpen(false)} className="rounded-md border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover">
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* one toolbar row: rows per page, the classic declaration reference filter, search, Clear and the export icons; the count card beside it */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_minmax(180px,190px)]">
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface-alt px-4 py-3">
          <select
            aria-label="Rows per page"
            value={perPage}
            onChange={(e) => {
              setPerPage(Number(e.target.value))
              setPage(1)
            }}
            className="h-9 px-2 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30"
          >
            {PAGE_SIZE_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n} / page
              </option>
            ))}
          </select>
            <input
              type="text"
              value={declRefInput}
              onChange={(e) => setDeclRefInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  setPage(1)
                  setDeclRefFilter(declRefInput.trim())
                }
              }}
              placeholder="Declaration reference number"
              aria-label="Declaration reference number"
              title="Declaration reference number"
              className="h-9 w-56 px-3 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30"
            />
          <button
            type="button"
            onClick={() => {
              setPage(1)
              setDeclRefFilter(declRefInput.trim())
            }}
            className="px-4 h-9 rounded-md text-sm font-medium bg-brand text-white hover:opacity-90"
          >
            Filter
          </button>
          <input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search supplier, agent, product, HS code…"
            aria-label="Search"
            className="h-9 min-w-[220px] flex-1 px-3 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30"
          />
          <button
            type="button"
            onClick={() => {
              setSearchInput('')
              setSearch('')
              setDeclRefInput('')
              setDeclRefFilter('')
              setPage(1)
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border px-3 text-sm font-medium text-text hover:bg-surface-hover"
          >
            <X size={13} /> Clear
          </button>
          {/* the export icons at the right end of the toolbar, as on every table */}
          <TableExportButtons title="ZRA ASYCUDA Import Items" getExportData={getExportData} formats={['csv', 'pdf']} />
        </div>
        <div className="rounded-xl border border-border bg-surface-alt px-4 py-3">
          <p className="text-xs font-bold uppercase tracking-wide text-text-muted">Import items</p>
          <p className="mt-1 text-2xl font-bold text-text">{totalCount ?? '–'}</p>
          <p className="mt-0.5 text-xs text-text-muted">pending ZRA import</p>
        </div>
        </div>
      </div>

      <div className="min-h-0 min-w-0 flex-1 overflow-auto my-4 rounded-xl border border-border bg-surface-alt soft-scrollbar">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10">
            <TheadRow>
              {COLUMNS.map((col) => (
                <Th key={col.key} sortKey={col.key} sort={sort} onSort={toggleSort}>
                  {col.label}
                </Th>
              ))}
              <Th>Actions</Th>
            </TheadRow>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td colSpan={COLUMN_LABELS.length} className="px-3 py-8 text-center text-text-faint">
                  Loading…
                </td>
              </tr>
            )}
            {isError && (
              <tr>
                <td colSpan={COLUMN_LABELS.length} className="p-0">
                  {isLegacySessionExpired(error) ? (
                    <p className="px-3 py-8 text-center text-danger">Your session has expired — log out and back in, then retry.</p>
                  ) : (
                    <p className="px-3 py-8 text-center text-danger">Could not load ASYCUDA import items.</p>
                  )}
                </td>
              </tr>
            )}
            {!isLoading && !isError && rows.length === 0 && (
              <tr>
                <td colSpan={COLUMN_LABELS.length} className="px-3 py-8 text-center normal-case text-text-faint">
                  <p className="font-semibold text-text">No import items</p>
                  <p className="mt-1">Click Sync Imports to fetch the latest ASYCUDA items from ZRA.</p>
                </td>
              </tr>
            )}
            {sortedRows.map((row, i) => {
              const actions = row.actions
              return (
                <tr key={`${row.id}-${i}`} className="border-t border-border align-top hover:bg-surface-hover text-text-muted">
                  <td className="px-3 py-2 text-sm">{row.seqNo}</td>
                  <RowCells row={row} />
                  <td className="px-3 py-2">
                    {/* five fixed slots (product box, Create product, Split, Approve, Cancel) so each button sits in the same place on every row */}
                    <div className="grid grid-cols-[10rem_7.5rem_4.5rem_5.25rem_5rem] items-center gap-1.5">
                      {actions.kind === 'exact-match' && (
                        <span className="col-span-2 inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium bg-warning-bg text-warning-fg whitespace-nowrap">
                          Product Already Exists
                        </span>
                      )}
                      {actions.kind === 'similar-matches' && row.buttons.suggestions && (
                        <button type="button" onClick={() => setSuggestionsRow(row)} className={`${btnCls.primary} col-span-2 justify-center`}>
                          <SearchIcon size={12} /> View Suggestions
                        </button>
                      )}
                      {actions.kind === 'needs-create' && (
                        <>
                          <AsycudaProductLink
                            key={`${actions.updateItem.taskCd}-${actions.updateItem.itemSeq}`}
                            taskCd={actions.updateItem.taskCd}
                            itemSeq={actions.updateItem.itemSeq}
                            initial={actions.linkedProduct}
                          />
                          {row.buttons.createProduct && (
                          <button
                            type="button"
                            // The backend's own row button passes "<task code>_<item seq>" (fnaddnewproducts).
                            onClick={() => setCreateProductTaskCode(`${actions.updateItem.taskCd}_${actions.updateItem.itemSeq}`)}
                            className={`${btnCls.primary} col-start-2 justify-center whitespace-nowrap`}
                          >
                            <PackagePlus size={12} /> Create product
                          </button>
                          )}
                        </>
                      )}
                      {row.buttons.split && (
                        <button type="button" onClick={() => setSplitRow(row)} className={`${btnCls.warning} col-start-3 justify-center`}>
                          <SplitSquareHorizontal size={12} /> Split
                        </button>
                      )}
                      {row.buttons.approve && (
                        <button type="button" onClick={() => handleApprove(actions.updateItem)} disabled={updateImport.isPending} className={`${btnCls.success} col-start-4 justify-center`}>
                          <CircleCheck size={12} /> Approve
                        </button>
                      )}
                      {row.buttons.cancel && (
                        <button type="button" onClick={() => setCancelItem(actions.updateItem)} className={`${btnCls.danger} col-start-5 justify-center`}>
                          <XCircle size={12} /> Cancel
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="-mx-6 -mb-6">
        <ListPagination page={page} perPage={perPage} total={total} onPageChange={setPage} />
      </div>

      {createProductTaskCode && (
        <CreateProductModal
          taskCode={createProductTaskCode}
          onClose={() => setCreateProductTaskCode(null)}
          onCreated={() => {
            setCreateProductTaskCode(null)
            refetch()
          }}
        />
      )}

      {splitRow && (
        <SplitDetailsModal
          row={splitRow}
          onClose={() => setSplitRow(null)}
          onApproved={() => {
            setSplitRow(null)
            refetch()
          }}
        />
      )}

      {suggestionsRow &&
        (() => {
          const actions = suggestionsRow.actions
          return actions.kind === 'similar-matches' ? (
            <SuggestionsModal
              itemName={suggestionsRow.fields.itemName}
              products={actions.similarProducts}
              baseItem={actions.updateItem}
              onClose={() => setSuggestionsRow(null)}
              onApproved={() => {
                setSuggestionsRow(null)
                refetch()
              }}
            />
          ) : null
        })()}

      {cancelItem && (
        <CancelReasonModal
          itemName={cancelItem.itemNm}
          isSubmitting={updateImport.isPending}
          onClose={() => setCancelItem(null)}
          onConfirm={(reason) => {
            updateImport.mutate(
              { action: 'cancel', item: cancelItem, reason },
              {
                onSuccess: (res) => {
                  window.alert(res.status)
                  setCancelItem(null)
                  refetch()
                },
                onError: (err) => window.alert(describeUpdateError(err)),
              },
            )
          }}
        />
      )}

      {updateImport.isPending && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40">
          <div className="px-5 py-3 rounded-lg bg-surface border border-border shadow-xl text-sm font-medium text-text!">
            Wait till updating to ZRA server…
          </div>
        </div>
      )}
    </div>
  )
}
