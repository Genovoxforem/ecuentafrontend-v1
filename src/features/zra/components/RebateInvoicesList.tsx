import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, Loader2, Plus, UploadCloud } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import { LegacyErrorCard, LegacyLoadingCard } from '../../products/components/LegacyReportStates'
import { useRebatesEnabled, useSyncRebates, type RebateSyncResult } from '../rebate.queries'
import { REBATE_STATUS_TABS, downloadRebates, useRebateList, type RebateListRow, type RebateSort } from '../rebateList.data'
import { StatusTabs } from '../../../shared/components/StatusTabs'
import { BannerNote, InBanner } from '../../../shared/components/layout/bannerSlot'

// the classic list: 15 a page by default, 15 / 25 / 50 / 100
const PER_PAGE_OPTIONS = [15, 25, 50, 100]

// "Rebate Invoices (Value Credit Notes)": one row per rebate with its own ZRA status and message. The rows come from
// custom/zra/fapi/rebate_list.php (see rebateList.data.ts), paged and searched by the server. Laid out as the classic custom/zra/rebate_list.php (11 Dec 2026):
// the one-line description, the "Rebates" count card, the status segments, a search box with Clear and the "Sync selected to ZRA" / "New Rebate" title
// buttons, the sortable Ref / Date / Customer / Amount TTC columns and the PDF / CSV exports (server files, the status tab is sent as search_status, see rebateList.data.ts).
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
  const [tab, setTab] = useState('')
  const sort = (['ref', 'date', 'customer', 'amount'] as const).find((k) => k === query.sort) ?? ''
  const list = useRebateList(query.page, query.per, tab, query.q, sort as RebateSort, query.dir)
  const [exporting, setExporting] = useState<'pdf' | 'csv' | null>(null)
  const [exportError, setExportError] = useState('')
  const exportFile = async (format: 'pdf' | 'csv') => {
    setExporting(format)
    setExportError('')
    try {
      await downloadRebates(format, query.q, sort as RebateSort, query.dir, tab)
    } catch (e) {
      setExportError(e instanceof Error ? e.message : 'Export failed')
    } finally {
      setExporting(null)
    }
  }
  const totals = list.data?.totals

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
        sort: 'ref',
        cell: (r) => (
          <Link to={ROUTES.invoiceDetail.replace(':id', r.invoiceId)} className="font-medium text-brand hover:underline">
            {r.ref}
          </Link>
        ),
      },
      { key: 'date', header: 'Date', sort: 'date', cell: (r) => <span className="whitespace-nowrap text-text-muted">{r.date}</span> },
      {
        key: 'customerName',
        header: 'Customer',
        sort: 'customer',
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
      { key: 'totalTtc', header: 'Amount TTC', num: true, sort: 'amount' },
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
  // data-no-stat-shrink: the count card is drawn as on the classic page (label above the number)
  return (
    <div data-no-stat-shrink className="flex min-h-0 flex-1 flex-col gap-4">
      <BannerNote>Value credit notes with ZRA sync status — select rows to sync.</BannerNote>
      <InBanner>
        <button
          type="button"
          onClick={send}
          disabled={sync.isPending || selected.size === 0}
          className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
        >
          {sync.isPending ? <Loader2 size={14} className="animate-spin" /> : <UploadCloud size={14} />}
          {sync.isPending ? 'Syncing…' : `Sync selected to ZRA${selected.size ? ` (${selected.size})` : ''}`}
        </button>
        {/* live: "New Rebate" comes after "Sync selected to ZRA" */}
        <Link
          to={ROUTES.rebateInvoiceCreate}
          className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-2 text-sm font-medium text-white hover:opacity-90"
        >
          <Plus size={16} /> New Rebate
        </Link>
      </InBanner>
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
      {/* the wrapper has no background of its own, so the card is not merged into the page banner */}
      <div>
        <section className="rounded-xl border border-border bg-surface-alt px-5 py-3">
          <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <span className="text-xs font-bold uppercase tracking-wide text-text-muted">Rebates</span>
            <span className="text-2xl font-bold leading-none text-text">{totals ? totals.count.toLocaleString('en-US') : '–'}</span>
            <span className="text-xs text-text-muted">{totals ? `${totals.synced.toLocaleString('en-US')} synced · ZMW ${totals.ttc}` : ''}</span>
          </p>
        </section>
      </div>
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
        leading={
          <StatusTabs
            tabs={REBATE_STATUS_TABS}
            value={tab}
            onChange={(v) => {
              setTab(v)
              setSelected(new Set())
              setQuery((q) => ({ ...q, page: 1 }))
            }}
          />
        }
        canClear={tab !== ''}
        onClear={() => setTab('')}
        searchPlaceholder="Search ref, customer, ZRA message"
        actions={
          <div className="flex items-center gap-2">
            {(['pdf', 'csv'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => void exportFile(f)}
                disabled={exporting !== null}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border px-3 text-sm font-medium text-text hover:bg-surface-hover disabled:opacity-50"
              >
                {exporting === f ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />} {f.toUpperCase()}
              </button>
            ))}
          </div>
        }
      />
      {exportError && (
        <p role="alert" className="text-sm text-danger">
          {exportError}
        </p>
      )}
    </div>
  )
}
