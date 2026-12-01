import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, Download, Loader2, UploadCloud, X } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { BannerNote, InBanner } from '../../../shared/components/layout/bannerSlot'
import {
  downloadUnuploaded,
  UNUPLOADED_PER_PAGE,
  useUnuploaded,
  useUploadUnuploaded,
  type UnuploadedQuery,
  type UnuploadedSort,
  type UnuploadedUploadResult,
} from '../unuploadedCustomers.data'

const CONTROL = 'rounded-md border border-input-border bg-input-bg px-3 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'

const COLUMNS: { label: string; sort?: UnuploadedSort }[] = [
  { label: 'Third-party', sort: 'cust_name' },
  { label: 'Country' },
  { label: 'TPIN', sort: 'tpin' },
  { label: 'Phone' },
  { label: 'Nature', sort: 'cust_type' },
  { label: 'Created', sort: 'date' },
  { label: 'ZRA Status' },
]

// "Un-uploaded Customers/Vendors" (societe/unuploadedcustomer.php, read through its own data call, see unuploadedCustomers.data.ts), laid out as the classic page is: the
// description, four count cards (Not uploaded, Customers, Vendors, Selected), rows per page, PDF and CSV, a search box with the Created from / Created to dates and Clear,
// sortable columns and a pager. Tick third parties and press "Upload Customer/vendor": that sends the ticked ids to the live ZRA gateway.
export function UnuploadedCustomersList() {
  const [query, setQuery] = useState<UnuploadedQuery>({ page: 1, per: 15, q: '', from: '', to: '', sort: 'date', dir: 'desc' })
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [outcome, setOutcome] = useState<UnuploadedUploadResult | null>(null)
  const [exporting, setExporting] = useState<'pdf' | 'csv' | null>(null)
  const [exportError, setExportError] = useState('')
  const { data, isLoading, isError, error, refetch, isFetching } = useUnuploaded(query)
  const upload = useUploadUnuploaded()
  const confirm = useConfirm()
  const rangeError = query.from && query.to && query.from > query.to ? 'Created from cannot be later than Created to.' : ''

  useEffect(() => {
    const t = setTimeout(() => setQuery((c) => (c.q === search ? c : { ...c, q: search, page: 1 })), 350)
    return () => clearTimeout(t)
  }, [search])

  const change = (patch: Partial<UnuploadedQuery>) => {
    setSelected(new Set())
    setQuery((c) => ({ ...c, ...patch, page: patch.page ?? 1 }))
  }
  const sortBy = (sort: UnuploadedSort) => change({ sort, dir: query.sort === sort && query.dir === 'desc' ? 'asc' : 'desc' })
  const clear = () => {
    setSearch('')
    setSelected(new Set())
    setQuery((c) => ({ ...c, q: '', from: '', to: '', page: 1 }))
  }

  const rows = data?.rows ?? []
  const ids = rows.map((r) => r.id)
  const allTicked = ids.length > 0 && ids.every((id) => selected.has(id))
  const toggle = (id: string) =>
    setSelected((cur) => {
      const next = new Set(cur)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const send = async () => {
    if (selected.size === 0) return
    const ok = await confirm({
      title: 'Upload to ZRA?',
      message: `Send ${selected.size} customer${selected.size === 1 ? '' : 's'}/vendor${selected.size === 1 ? '' : 's'} to the ZRA gateway now?`,
      warningTitle: 'This submits to the live ZRA gateway.',
      warningMessage: 'The gateway records what it accepts; it cannot be undone from here.',
      variant: 'default',
      confirmLabel: 'Upload Customer/vendor',
    })
    if (!ok) return
    setOutcome(null)
    upload.mutate([...selected], {
      onSuccess: (result) => {
        setOutcome(result)
        setSelected(new Set())
      },
    })
  }

  const exportFile = async (format: 'pdf' | 'csv') => {
    setExporting(format)
    setExportError('')
    try {
      await downloadUnuploaded(format, query)
    } catch (e) {
      setExportError(e instanceof Error ? e.message : 'Export failed')
    } finally {
      setExporting(null)
    }
  }

  const first = data && data.filtered > 0 ? (data.page - 1) * query.per + 1 : 0
  const last = data ? Math.min(data.filtered, (data.page - 1) * query.per + rows.length) : 0
  const stat = (label: string, value: string, note: string) => (
    <p className="rounded-xl border border-border bg-surface-alt px-4 py-3">
      <span className="block text-xs font-bold uppercase tracking-wide text-text-muted">{label}</span>
      <span className="mt-1 block text-2xl font-bold text-text">{value}</span>
      <span className="mt-0.5 block text-xs text-text-muted">{note}</span>
    </p>
  )

  return (
    <div data-no-stat-shrink className="flex min-h-0 flex-1 flex-col gap-4">
      <BannerNote>Third parties not yet submitted to the ZRA server.</BannerNote>
      <InBanner>
        <button
          type="button"
          onClick={send}
          disabled={upload.isPending || selected.size === 0}
          className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
        >
          {upload.isPending ? <Loader2 size={14} className="animate-spin" /> : <UploadCloud size={14} />}
          {upload.isPending ? 'Uploading…' : `Upload Customer/vendor${selected.size ? ` (${selected.size})` : ''}`}
        </button>
      </InBanner>

      {outcome && (
        <div className={`rounded-lg border px-4 py-3 text-sm ${outcome.synced === outcome.total ? 'border-success/40 bg-success-bg/50 text-success-fg' : 'border-warning/40 bg-warning-bg/50 text-text'}`}>
          <p className="font-medium">
            Uploaded {outcome.synced} of {outcome.total} customer(s)/vendor(s) to the ZRA server
          </p>
          {outcome.failures.slice(0, 5).map((m, i) => (
            <p key={i} className="mt-1">
              {m}
            </p>
          ))}
        </div>
      )}
      {upload.isError && <div className="whitespace-pre-line rounded-lg border border-danger/40 bg-danger-bg/50 px-4 py-3 text-sm text-danger">{upload.error instanceof Error ? upload.error.message : 'The upload request failed.'}</div>}

      {/* plain wrapper: a coloured first block would be merged into the page banner */}
      <div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stat('Not uploaded', data ? String(data.totals.count) : '–', 'pending ZRA submission')}
          {stat('Customers', data ? String(data.totals.customers) : '–', 'in this view')}
          {stat('Vendors', data ? String(data.totals.vendors) : '–', 'in this view')}
          {stat('Selected', String(selected.size), 'ticked for upload')}
        </div>
      </div>

      <section className="rounded-xl border border-border bg-surface-alt">
        <div className="flex flex-wrap items-center justify-end gap-2 border-b border-border px-4 py-3">
          <select aria-label="Rows per page" value={query.per} onChange={(e) => change({ per: Number(e.target.value) })} className={CONTROL}>
            {UNUPLOADED_PER_PAGE.map((n) => (
              <option key={n} value={n}>
                {n} / page
              </option>
            ))}
          </select>
          {(['pdf', 'csv'] as const).map((f) => (
            <button key={f} type="button" onClick={() => void exportFile(f)} disabled={exporting !== null} className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover disabled:opacity-60">
              {exporting === f ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />} {f.toUpperCase()}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-2 border-b border-border px-4 py-3">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, TPIN, email, phone…" aria-label="Search" className={`${CONTROL} min-w-0 flex-1`} />
          <label className="text-xs text-text-muted">
            <span className="mb-1 block">Created from</span>
            <input type="date" aria-label="Created from" value={query.from} onChange={(e) => change({ from: e.target.value })} className={CONTROL} />
          </label>
          <label className="text-xs text-text-muted">
            <span className="mb-1 block">Created to</span>
            <input type="date" aria-label="Created to" value={query.to} onChange={(e) => change({ to: e.target.value })} className={CONTROL} />
          </label>
          <button type="button" onClick={clear} title="Clear all filters" className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover">
            <X size={13} /> Clear
          </button>
        </div>
        {rangeError && <p className="px-4 pt-3 text-sm text-danger">{rangeError}</p>}
        {exportError && <p className="px-4 pt-3 text-sm text-danger">{exportError}</p>}

        {isLoading && <p className="px-4 py-6 text-sm text-text-muted">Loading un-uploaded customers/vendors…</p>}
        {isError && (
          <div className="px-4 py-6 text-sm text-danger">
            {error instanceof Error ? error.message : 'Could not load the un-uploaded customers/vendors.'}{' '}
            <button type="button" onClick={() => void refetch()} className="font-medium underline">
              Retry
            </button>
          </div>
        )}
        {data && rows.length === 0 && (
          <div className="px-4 py-10 text-center">
            <p className="font-semibold text-text">All uploaded</p>
            <p className="mt-1 text-sm text-text-muted">Every customer/vendor is already on the ZRA server.</p>
          </div>
        )}
        {data && rows.length > 0 && (
          <div className={`overflow-x-auto transition-opacity ${isFetching ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-xs font-bold uppercase tracking-wide text-text-muted">
                  <th className="w-8 px-4 py-3 text-left">
                    <input type="checkbox" aria-label="Select all" checked={allTicked} onChange={() => setSelected(allTicked ? new Set() : new Set(ids))} />
                  </th>
                  {COLUMNS.map((c) => (
                    <th key={c.label} className="px-3 py-3 text-left" aria-sort={c.sort && query.sort === c.sort ? (query.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                      {c.sort ? (
                        <button type="button" onClick={() => sortBy(c.sort!)} className="inline-flex items-center gap-1 font-bold uppercase tracking-wide hover:text-text">
                          {c.label}
                          {query.sort === c.sort && (query.dir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                        </button>
                      ) : (
                        c.label
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-border last:border-b-0">
                    <td className="px-4 py-3">
                      <input type="checkbox" aria-label={`Select ${r.name}`} checked={selected.has(r.id)} onChange={() => toggle(r.id)} />
                    </td>
                    <td className="px-3 py-3">
                      <Link to={ROUTES.customerDetail.replace(':id', r.id)} className="font-medium text-brand hover:underline">
                        {r.name}
                      </Link>
                      {r.code && <span className="block text-xs text-text-muted">Code: {r.code}</span>}
                    </td>
                    <td className="px-3 py-3 text-text">
                      {r.country && <span className="block">{r.country}</span>}
                      {r.currency && <span className="mt-0.5 inline-flex rounded bg-surface-hover px-1.5 py-0.5 text-[10px] font-medium text-text-muted">{r.currency}</span>}
                    </td>
                    <td className="px-3 py-3 text-text">{r.tpin}</td>
                    <td className="px-3 py-3 text-text">{r.phone}</td>
                    <td className="px-3 py-3 text-brand">{r.nature.join(' ')}</td>
                    <td className="px-3 py-3 text-text">
                      {r.createdById ? (
                        <Link to={ROUTES.userDetail.replace(':id', r.createdById)} className="text-brand hover:underline">
                          {r.createdBy}
                        </Link>
                      ) : (
                        r.createdBy
                      )}
                      <span className="block text-xs text-text-muted">On : {r.createdOn}</span>
                    </td>
                    <td className="px-3 py-3">
                      <span title={r.zraNote || undefined} className="inline-flex rounded-full bg-warning-bg px-2.5 py-0.5 text-xs font-semibold text-warning-fg">
                        {r.zra || 'Not uploaded'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {data && (
        <div className="blue-density-pagination sticky -bottom-6 z-10 mt-auto -mx-6 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-white px-6 py-2 text-sm text-text-muted dark:bg-gray-950">
          <span>{data.filtered === 0 ? '0 of 0' : `${first}–${last} of ${data.filtered}`}</span>
          <div className="flex items-center gap-2">
            <button type="button" disabled={data.page <= 1} onClick={() => change({ page: data.page - 1 })} className="rounded-md border border-border px-3 py-1 hover:bg-surface-hover disabled:opacity-50">
              ‹ Prev
            </button>
            <span>
              Page {data.page} / {data.pages}
            </span>
            <button type="button" disabled={data.page >= data.pages} onClick={() => change({ page: data.page + 1 })} className="rounded-md border border-border px-3 py-1 hover:bg-surface-hover disabled:opacity-50">
              Next ›
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
