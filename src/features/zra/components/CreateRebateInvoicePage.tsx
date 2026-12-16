import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Loader2, Plus, ReceiptText, RefreshCw, Save, Search, X } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { StickyFormShell } from '../../../shared/components/layout/StickyFormShell'
import { SearchableSelect } from '../../../shared/components/forms/SearchableSelect'
import { ListPagination } from '../../../shared/components/ListPagination'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { LegacyLoadingCard, LegacyErrorCard } from '../../products/components/LegacyReportStates'
import { ROUTES } from '../../../routes'
import { useCreateRebate, useRebatesEnabled } from '../rebate.queries'
import { useRebateCreateForm } from '../rebateCreateForm.data'
import { REBATE_STATES, summarizeRebates, useCustomerRebates, type RebateState } from '../rebateHistory.data'
import { useRebateWorkspace } from '../rebateWorkspace.data'
import { formatMoney } from '../../../utils/format'

const inputCls = 'h-9 w-full px-3 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30'
const areaCls = 'w-full px-3 py-2 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30'
const money = (n: number) => `${formatMoney(n)} ZMW`

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <p className={`mb-1 text-xs font-medium ${required ? 'text-danger' : 'text-text-faint'}`}>
        {label}
        {required && '*'}
      </p>
      {children}
    </div>
  )
}

// "Create Rebate Invoice (Value Credit Note)". The customer list comes from societe/fapi/list.php and each customer's invoices (with their
// ZRA status) from custom/zra/fapi/rebate_create.php?socid= (see rebateCreateForm.data.ts); Create posts to the same route.
export function CreateRebateInvoicePage() {
  const navigate = useNavigate()
  const confirm = useConfirm()
  const [socid, setSocid] = useState('')
  const [percentage, setPercentage] = useState('')
  const [reason, setReason] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [newSearch, setNewSearch] = useState('')
  const [newPage, setNewPage] = useState(1)
  const [newPerPage, setNewPerPage] = useState(10)
  const [availableOnly, setAvailableOnly] = useState(false)
  const [created, setCreated] = useState<string | null>(null)
  const [tab, setTab] = useState<'history' | 'new'>('history')
  const [stateFilter, setStateFilter] = useState<'' | RebateState>('')
  const [histPerPage, setHistPerPage] = useState(10)
  const [histSearch, setHistSearch] = useState('')
  const [histPage, setHistPage] = useState(1)
  const { data, isLoading, isFetching, isPlaceholderData, isError, error, refetch } = useRebateCreateForm(socid)
  const create = useCreateRebate()
  const gate = useRebatesEnabled()
  const history = useCustomerRebates(socid)
  const historyRows = useMemo(() => {
    const q = histSearch.trim().toLowerCase()
    return (history.data ?? []).filter((r) => (!stateFilter || r.state === stateFilter) && (!q || `${r.ref} ${r.date} ${r.againstInvoice} ${r.percentage} ${r.amount} ${r.state} ${r.zraResponse}`.toLowerCase().includes(q)))
  }, [history.data, stateFilter, histSearch])
  const summary = useMemo(() => summarizeRebates(history.data ?? []), [history.data])

  // The table of the New tab: the customer's invoices with their previous credits (JSON only, see rebateWorkspace.data.ts).
  const valueCreditIds = useMemo(() => new Set((history.data ?? []).map((r) => r.id)), [history.data])
  const offeredIds = useMemo(() => new Set((data?.invoices ?? []).map((i) => i.id)), [data?.invoices])
  const workspace = useRebateWorkspace(socid, valueCreditIds, offeredIds, history.isSuccess && !!data && !isPlaceholderData)
  const newRows = useMemo(() => {
    const q = newSearch.trim().toLowerCase()
    return (workspace.data?.rows ?? []).filter(
      (r) => (!availableOnly || r.eligibility === 'Available') && (!q || `${r.ref} ${r.date} ${r.eligibility} ${r.credits.map((c) => `${c.ref} ${c.kind} ${c.state}`).join(' ')}`.toLowerCase().includes(q)),
    )
  }, [workspace.data?.rows, newSearch, availableOnly])

  if (gate.data && !gate.data.enabled) return <LegacyErrorCard title="Couldn't load the rebate form" message={gate.data.message} onRetry={() => gate.refetch()} />
  if (isLoading) return <LegacyLoadingCard label="Loading rebate form…" />
  if (isError || !data) return <LegacyErrorCard title="Couldn't load the rebate form" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />

  const loadingCustomer = isPlaceholderData
  const pageRows = newRows.slice((newPage - 1) * newPerPage, newPage * newPerPage)
  const pageIds = pageRows.filter((r) => r.selectable).map((r) => r.id)
  const allTicked = pageIds.length > 0 && pageIds.every((id) => selected.has(id))
  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const chooseCustomer = (value: string) => {
    setSocid(value)
    setSelected(new Set())
    setNewSearch('')
    setNewPage(1)
    setAvailableOnly(false)
    setCreated(null)
    setHistPage(1)
    setHistSearch('')
    setStateFilter('')
  }

  const save = async () => {
    setCreated(null)
    const ok = await confirm({
      title: 'Create rebate invoice?',
      message: `Create a ${percentage || '0'}% rebate (value credit note) against ${selected.size} invoice${selected.size === 1 ? '' : 's'}?`,
      variant: 'default',
      confirmLabel: 'Create Rebate Invoice',
    })
    if (!ok) return
    create.mutate(
      { socid: data.socid, percentage, reason: reason.trim(), invoiceIds: [...selected] },
      {
        onSuccess: (message) => {
          setCreated(message || 'The backend accepted the rebate request.')
          setSelected(new Set())
          setPercentage('')
          setReason('')
        },
      },
    )
  }

  const pct = Number(percentage)
  const canSave = !!data.socid && !loadingCustomer && percentage !== '' && pct >= 0 && pct <= 100 && reason.trim() !== '' && selected.size > 0 && !create.isPending

  return (
    <StickyFormShell
      scrollsInternally={false}
      header={
        <div className="flex w-full items-center justify-between gap-3">
          {/* the classic custom/zra/rebate_create.php heading, line and title buttons (newecuenta, 11 Dec 2026) */}
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
              <ReceiptText size={20} className="text-brand" /> Value credit notes
            </h2>
            <p className="text-sm text-text-muted">Review customer adjustments and create amount-only credits without returning stock.</p>
          </div>
          <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              refetch()
              if (socid) void history.refetch()
            }}
            className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-surface"
          >
            <RefreshCw size={14} className={isFetching || history.isFetching ? 'animate-spin' : ''} /> Refresh
          </button>
          {/* the classic button opens the create view (and puts the focus on the customer when none is chosen) */}
          <button type="button" onClick={() => setTab('new')} className="flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-hover">
            <Plus size={14} /> New value credit note
          </button>
          </div>
        </div>
      }
      footerLeft={null}
      footerRight={
        <>
          {tab === 'new' && (
            <button
              type="button"
              onClick={save}
              disabled={!canSave}
              className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60"
            >
              {create.isPending ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Create Rebate Invoice
            </button>
          )}
          <button type="button" onClick={() => navigate(ROUTES.rebateInvoiceList)} className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover">
            <X size={14} /> Cancel
          </button>
        </>
      }
    >
      {created && (
        <div className="whitespace-pre-line rounded-lg border border-success/40 bg-success-bg/50 px-3.5 py-3 text-sm text-success-fg">
          {created}{' '}
          <Link to={ROUTES.rebateInvoiceList} className="font-medium underline">
            View rebate invoices
          </Link>
        </div>
      )}
      {create.isError && (
        <div className="whitespace-pre-line rounded-lg border border-danger/40 bg-danger-bg/50 px-3.5 py-3 text-sm text-danger">
          {create.error instanceof Error ? create.error.message : 'Creating the rebate failed.'}
        </div>
      )}

      <Card className="!h-auto">
        <div className="grid grid-cols-1 items-end gap-x-4 gap-y-3 md:grid-cols-[minmax(0,420px)_1fr]">
          <Field label="Customer" required>
            <SearchableSelect value={socid} onChange={chooseCustomer} options={data.customers} placeholder="Select a third party" />
          </Field>
          <p className="pb-2 text-sm text-text-muted">
            {socid ? `${data.customers.find((c) => c.value === socid)?.label ?? 'Customer'} — standard invoices and their linked credit history` : 'Choose a customer to load their invoices and credit history.'}
          </p>
        </div>
      </Card>

      {!socid && <div className="rounded-lg border border-border bg-surface-alt px-4 py-3 text-sm text-text">Choose a customer to view credit notes and available invoices.</div>}

      {socid && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {[
            ['Available invoices', workspace.data ? String(workspace.data.availableCount) : '…'],
            ['Applied value credits', String(summary.applied)],
            ['Value credited', money(summary.valueCredited)],
            ['Draft value notes', String(summary.drafts)],
            ['Applied goods-return credits', workspace.data ? String(workspace.data.appliedGoodsReturn) : '…'],
          ].map(([label, value]) => (
            <Card key={label} className="!h-auto">
              <p className="text-xs font-medium text-text-muted">{label}</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-text!">{value}</p>
            </Card>
          ))}
        </div>
      )}

      {socid && (
        <div role="tablist" className="flex gap-6 border-b border-border">
          {([['history', `Value credit history ${history.data?.length ?? 0}`], ['new', 'New value credit note']] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`-mb-px border-b-2 px-1 pb-2 text-sm font-semibold ${tab === key ? 'border-brand text-brand' : 'border-transparent text-text-muted hover:text-text'}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {socid && tab === 'history' && (
        <Card className={`!h-auto !p-0 overflow-hidden transition-opacity ${history.isFetching ? 'opacity-60' : ''}`}>
          <div className="border-b border-border px-4 py-3">
            <h3 className="text-sm font-bold text-text!">Value credit history</h3>
            <p className="text-xs text-text-muted">Applied notes are accepted by ZRA. Drafts and unsuccessful submissions are shown separately.</p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
            <label className="flex items-center gap-2 text-xs text-text-muted">
              <select
                value={histPerPage}
                onChange={(e) => {
                  setHistPerPage(Number(e.target.value))
                  setHistPage(1)
                }}
                className={inputCls + ' !w-20'}
                aria-label="Entries per page"
              >
                {[10, 25, 50, 100].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
              entries per page
            </label>
            <div className="flex items-center gap-3">
              <select
                value={stateFilter}
                onChange={(e) => {
                  setStateFilter(e.target.value as '' | RebateState)
                  setHistPage(1)
                }}
                className={inputCls + ' !w-48'}
                aria-label="Status"
              >
                <option value="">All statuses</option>
                {REBATE_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              <div className="relative">
                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-faint" />
                <input
                  value={histSearch}
                  onChange={(e) => {
                    setHistSearch(e.target.value)
                    setHistPage(1)
                  }}
                  placeholder="Search…"
                  className={inputCls + ' pl-8'}
                />
              </div>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-surface">
                  {['Value Credit Note', 'Date', 'Against Invoice', 'Adjustment', 'Status', 'ZRA Response'].map((h) => (
                    <th key={h} className="px-3 py-2.5 text-left text-xs font-semibold text-text whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {history.isLoading && (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-text-faint">
                      <Loader2 size={14} className="mr-2 inline animate-spin" /> Loading value credit notes…
                    </td>
                  </tr>
                )}
                {history.isError && (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-danger">
                      {history.error instanceof Error ? history.error.message : 'Could not load the value credit notes.'}
                    </td>
                  </tr>
                )}
                {!history.isLoading && !history.isError && historyRows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center italic text-text-faint">
                      {(history.data?.length ?? 0) === 0 ? 'No Value Credit Notes For This Customer.' : 'No value credit notes match the filter.'}
                    </td>
                  </tr>
                )}
                {historyRows.slice((histPage - 1) * histPerPage, histPage * histPerPage).map((r) => (
                  <tr key={r.id} className="border-b border-border">
                    <td className="px-3 py-2.5 font-medium">{r.ref}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{r.date}</td>
                    <td className="px-3 py-2.5">{r.againstInvoice}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap tabular-nums" title={r.reason}>
                      {r.percentage} · {r.amount}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{r.state}</td>
                    <td className="px-3 py-2.5">{r.zraResponse}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ListPagination page={histPage} perPage={histPerPage} total={historyRows.length} onPageChange={setHistPage} edgeToEdge />
        </Card>
      )}

      {socid && tab === 'new' && (
        <Card className="!h-auto">
          <div className="grid grid-cols-1 gap-x-4 gap-y-4 md:grid-cols-2">
            <Field label="Rebate Percentage" required>
              <div className="flex items-center gap-2">
                <input type="number" min={0} max={100} step={0.01} value={percentage} onChange={(e) => setPercentage(e.target.value)} className={inputCls} />
                <span className="text-sm text-text-muted">%</span>
              </div>
            </Field>
            <Field label="Rebate Reason" required>
              <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} className={areaCls} />
            </Field>
          </div>
        </Card>
      )}

      {data.socid && tab === 'new' && (
        <Card className={`!h-auto !p-0 overflow-hidden transition-opacity ${workspace.isFetching ? 'opacity-60' : ''}`}>
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3">
            <div>
              <h3 className="text-sm font-bold text-text!">Select invoices for a new value credit</h3>
              <p className="max-w-2xl text-xs text-text-muted">Previously credited invoices stay visible. An existing value note blocks another rebate; other credits reduce the remaining credit capacity.</p>
            </div>
            <label className="flex items-center gap-2 text-sm text-text">
              <input
                type="checkbox"
                checked={availableOnly}
                onChange={(e) => {
                  setAvailableOnly(e.target.checked)
                  setNewPage(1)
                }}
              />
              Available only
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
            <label className="flex items-center gap-2 text-xs text-text-muted">
              <select
                value={newPerPage}
                onChange={(e) => {
                  setNewPerPage(Number(e.target.value))
                  setNewPage(1)
                }}
                className={inputCls + ' !w-20'}
                aria-label="Entries per page"
              >
                {[10, 25, 50, 100].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
              entries per page
            </label>
            <div className="flex items-center gap-3">
              <span className="text-xs text-text-muted">{selected.size} selected</span>
              <div className="relative">
                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-faint" />
                <input
                  value={newSearch}
                  onChange={(e) => {
                    setNewSearch(e.target.value)
                    setNewPage(1)
                  }}
                  placeholder="Search invoices…"
                  className={inputCls + ' pl-8'}
                />
              </div>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-surface">
                  <th className="w-10 px-3 py-2.5 text-left">
                    <input
                      type="checkbox"
                      checked={allTicked}
                      disabled={pageIds.length === 0}
                      onChange={() =>
                        setSelected((s) => {
                          const next = new Set(s)
                          for (const id of pageIds) {
                            if (allTicked) next.delete(id)
                            else next.add(id)
                          }
                          return next
                        })
                      }
                      aria-label="Select available invoices on this page"
                    />
                  </th>
                  {['Invoice', 'Date', 'Invoice Total', 'Previous Credits', 'Available To Credit', 'Eligibility'].map((h, i) => (
                    <th key={h} className={`px-3 py-2.5 text-xs font-semibold text-text whitespace-nowrap ${i === 2 || i === 4 ? 'text-right' : 'text-left'}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {workspace.isLoading && (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center text-text-faint">
                      <Loader2 size={14} className="mr-2 inline animate-spin" /> Loading invoices…
                    </td>
                  </tr>
                )}
                {workspace.isError && (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center text-danger">
                      {workspace.error instanceof Error ? workspace.error.message : 'Could not load the invoices.'}
                    </td>
                  </tr>
                )}
                {workspace.data && pageRows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center italic text-text-faint">
                      {workspace.data.rows.length === 0 ? 'This customer has no invoices.' : 'No invoices match the filter.'}
                    </td>
                  </tr>
                )}
                {pageRows.map((r) => (
                  <tr key={r.id} className="border-b border-border align-top">
                    <td className="px-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={selected.has(r.id)}
                        disabled={!r.selectable}
                        onChange={() => toggle(r.id)}
                        aria-label={`Select ${r.ref}`}
                        title={r.selectable ? undefined : r.eligibility === 'Available' ? 'The create call does not list this invoice.' : r.eligibility}
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <Link to={ROUTES.invoiceDetail.replace(':id', r.id)} className="text-brand hover:underline">
                        {r.ref}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{r.date}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums whitespace-nowrap">{money(r.total)}</td>
                    <td className="px-3 py-2.5">
                      {r.credits.length === 0 ? (
                        <span className="text-text-muted">No Previous Credits</span>
                      ) : (
                        r.credits.map((c) => (
                          <p key={c.ref} className="text-xs">
                            <span className="font-medium text-text">{c.ref}</span> <span className="text-text-muted">{c.kind} · {c.state} · {money(c.amount)}</span>
                          </p>
                        ))
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums whitespace-nowrap">{money(r.available)}</td>
                    <td className="px-3 py-2.5">
                      {r.eligibility === 'Available' ? <span className="rounded-full bg-success-bg px-2 py-0.5 text-xs font-semibold text-success-fg">Available</span> : <span className="text-xs text-text-muted">{r.eligibility}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ListPagination page={newPage} perPage={newPerPage} total={newRows.length} onPageChange={setNewPage} edgeToEdge />
        </Card>
      )}
    </StickyFormShell>
  )
}
