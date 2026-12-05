import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Loader2, Plus, UploadCloud } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import { LegacyErrorCard, LegacyLoadingCard } from '../../products/components/LegacyReportStates'
import { useRebatesEnabled, useSyncRebates, type RebateSyncResult } from '../rebate.queries'
import { useRebateList, type RebateListRow } from '../rebateList.data'

const PER_PAGE_OPTIONS = [25, 50, 100]

// "Rebate Invoices (Value Credit Notes)": one row per rebate with its own ZRA status and message. The rows come from
// custom/zra/fapi/rebate_list.php (see rebateList.data.ts), paged by the server; the endpoint takes no search or sort, so the table shows neither.
//
// Tick rebates and press "Sync selected to ZRA": that sends the ticked ids to the live ZRA gateway and answers per rebate
// (shown below and, after the refresh, in each row's ZRA Status / ZRA Message), exactly like the backend page. Rebates the
// gateway already accepted come back with a disabled box and cannot be ticked.
export function RebateInvoicesList() {
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [outcome, setOutcome] = useState<RebateSyncResult | null>(null)
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: PER_PAGE_OPTIONS[0], q: '', sort: '', dir: 'asc' })
  const sync = useSyncRebates()
  const confirm = useConfirm()
  const gate = useRebatesEnabled()
  const list = useRebateList(query.page, query.per)

  const rows = list.data?.rows
  const selectable = useMemo(() => (rows ?? []).filter((r) => !r.synced), [rows])
  const allTicked = selectable.length > 0 && selectable.every((r) => selected.has(String(r.id)))

  const columns = useMemo<DataColumn<RebateListRow>[]>(() => {
    const toggle = (id: string) =>
      setSelected((s) => {
        const next = new Set(s)
        if (next.has(id)) next.delete(id)
        else next.add(id)
        return next
      })
    return [
      {
        key: 'select',
        header: (
          <input
            type="checkbox"
            aria-label="Select all"
            checked={allTicked}
            disabled={selectable.length === 0}
            onChange={() => setSelected(allTicked ? new Set() : new Set(selectable.map((r) => String(r.id))))}
          />
        ),
        cell: (r) => <input type="checkbox" aria-label={`Select ${r.ref}`} checked={selected.has(String(r.id))} disabled={r.synced} onChange={() => toggle(String(r.id))} />,
      },
      {
        key: 'ref',
        header: 'Ref',
        cell: (r) => (
          <Link to={ROUTES.invoiceDetail.replace(':id', r.invoiceId)} className="font-medium text-brand hover:underline">
            {r.ref}
          </Link>
        ),
      },
      { key: 'date', header: 'Date', cell: (r) => <span className="whitespace-nowrap text-text-muted">{r.date}</span> },
      {
        key: 'customerName',
        header: 'Customer',
        cell: (r) =>
          r.customerId ? (
            <Link to={ROUTES.customerDetail.replace(':id', String(r.customerId))} className="text-brand hover:underline">
              {r.customerName}
            </Link>
          ) : (
            r.customerName
          ),
      },
      {
        key: 'sourceRefs',
        header: 'Against Invoice(s)',
        cell: (r) => (
          <span className="text-text-muted">
            {r.sourceInvoices.length === 0
              ? r.sourceRefs
              : r.sourceInvoices.map((s, i) => (
                  <span key={`${s.ref}-${i}`}>
                    {i > 0 && ', '}
                    {s.id ? (
                      <Link to={ROUTES.invoiceDetail.replace(':id', String(s.id))} className="text-brand hover:underline">
                        {s.ref}
                      </Link>
                    ) : (
                      s.ref
                    )}
                  </span>
                ))}
          </span>
        ),
      },
      { key: 'percent', header: 'Rebate %' },
      { key: 'totalTtc', header: 'Amount TTC', num: true },
      { key: 'status', header: 'Status' },
      { key: 'zraStatus', header: 'ZRA Status', cell: (r) => <span className="whitespace-nowrap">{r.zraStatus}</span> },
      { key: 'zraMessage', header: 'ZRA Message', cell: (r) => <span className="text-text-muted">{r.zraMessage}</span> },
    ]
  }, [allTicked, selectable, selected])

  const send = async () => {
    if (selected.size === 0) return
    const ok = await confirm({
      title: 'Sync rebates to ZRA?',
      message: `Send ${selected.size} rebate invoice${selected.size === 1 ? '' : 's'} to the ZRA gateway now?`,
      warningTitle: 'This submits to the live ZRA gateway.',
      warningMessage: 'The gateway records what it accepts; it cannot be undone from here.',
      variant: 'default',
      confirmLabel: 'Sync to ZRA',
    })
    if (!ok) return
    setOutcome(null)
    sync.mutate([...selected], {
      onSuccess: (result) => {
        setOutcome(result)
        setSelected(new Set())
      },
    })
  }

  if (gate.isLoading) return <LegacyLoadingCard label="Loading rebate invoices (value credit notes)…" />
  if (gate.data && !gate.data.enabled) {
    return <LegacyErrorCard title="Couldn't load rebate invoices (value credit notes)" message={gate.data.message} onRetry={() => gate.refetch()} />
  }

  const total = list.data?.total ?? 0
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      {outcome && (
        <div className={`rounded-lg border px-4 py-3 text-sm ${outcome.synced === outcome.total ? 'border-success/40 bg-success-bg/50 text-success-fg' : 'border-warning/40 bg-warning-bg/50 text-text'}`}>
          <p className="font-medium">
            Synced {outcome.synced} of {outcome.total} rebate(s)
          </p>
          {outcome.results
            .filter((r) => !r.ok)
            .map((r) => (
              <p key={r.id} className="mt-1">
                Rebate #{r.id}: {r.code ? `${r.code} — ` : ''}
                {r.message || 'Failed'}
              </p>
            ))}
        </div>
      )}
      {sync.isError && (
        <div className="whitespace-pre-line rounded-lg border border-danger/40 bg-danger-bg/50 px-4 py-3 text-sm text-danger">
          {sync.error instanceof Error ? sync.error.message : 'Sync request failed'}
        </div>
      )}
      <DataTable
        mode="server"
        columns={columns}
        rows={rows}
        query={query}
        onQueryChange={setQuery}
        pageInfo={list.data ? { page: query.page, pages: Math.ceil(total / query.per), filtered: total } : undefined}
        loading={list.isLoading}
        fetching={list.isFetching}
        error={list.error}
        onRetry={() => void list.refetch()}
        perPageOptions={PER_PAGE_OPTIONS}
        loadingText="Loading rebate invoices (value credit notes)…"
        emptyTitle="No rebate invoices found"
        getRowId={(r) => String(r.id)}
        actions={
          <>
            <button
              type="button"
              onClick={send}
              disabled={sync.isPending || selected.size === 0}
              className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
            >
              {sync.isPending ? <Loader2 size={14} className="animate-spin" /> : <UploadCloud size={14} />}
              {sync.isPending ? 'Syncing…' : `Sync selected to ZRA${selected.size ? ` (${selected.size})` : ''}`}
            </button>
            <Link to={ROUTES.rebateInvoiceCreate} className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover">
              <Plus size={14} /> New Rebate
            </Link>
          </>
        }
      />
    </div>
  )
}
