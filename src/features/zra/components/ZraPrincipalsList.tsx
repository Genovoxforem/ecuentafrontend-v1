import { useState } from 'react'
import { useZraPrincipals, type ZraPrincipal } from '../zra.queries'
import { BackendUnavailableInline, isBackendUnavailable } from '../../../shared/components/BackendUnavailable'
import { TableExportButtons } from '../../../shared/components/TableExportButtons'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'

const dash = (v: string | number | null | undefined) => (v === '' || v === null || v === undefined ? '-' : v)

const PAGE_SIZE_OPTIONS = [10, 15, 25, 50, 100]

type Field = 'id' | 'tpin' | 'tin' | 'name' | 'address' | 'email' | 'telephone' | 'registerDate' | 'modifyDate' | 'accountNo'

const FIELDS: { label: string; key: Field }[] = [
  { label: 'Id', key: 'id' },
  { label: 'Tpin', key: 'tpin' },
  { label: 'Tin', key: 'tin' },
  { label: 'Name', key: 'name' },
  { label: 'Address', key: 'address' },
  { label: 'Email', key: 'email' },
  { label: 'Telephone No', key: 'telephone' },
  { label: 'Register Date', key: 'registerDate' },
  { label: 'Modify Date', key: 'modifyDate' },
  { label: 'AccountNo', key: 'accountNo' },
]

const COLUMNS: DataColumn<ZraPrincipal>[] = FIELDS.map((f) => ({
  key: f.key,
  header: f.label,
  sort: true,
  value: (p) => dash(p[f.key]),
  ...(f.key === 'name' ? { cell: (p: ZraPrincipal) => <span className="font-medium">{dash(p.name)}</span> } : {}),
}))

const CONTROL = 'h-9 rounded-md border border-input-border bg-input-bg px-3 text-sm text-text outline-none focus:ring-2 focus:ring-brand/30'

// Real "RVAT transactions" / Principals page (custom/zra/rvat_agent.php): a live call to the ZRA gateway's /trnsSales/selectPrincipals
// endpoint on every "Fetch Details" click (see zra.queries.ts's useZraPrincipals). An empty search (the real page's own default) commonly
// comes back as a real "001-There is no search result" answer from ZRA itself. The gateway returns every matching principal in one answer
// (no paging of its own), so the shared DataTable runs in browser mode over that array.
export function ZraPrincipalsList() {
  const [lastReqDtInput, setLastReqDtInput] = useState('')
  const [lastReqDt, setLastReqDt] = useState<string | undefined>(undefined)
  const { data, isLoading, error, refetch, isFetching } = useZraPrincipals(lastReqDt)
  const fetchDetails = () => setLastReqDt(lastReqDtInput.trim() || undefined)

  const getExportData = () => ({
    headers: FIELDS.map((f) => f.label),
    rows: (data?.items ?? []).map((p) => FIELDS.map((f) => String(dash(p[f.key])))),
  })

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
      {data?.resultMessage && (
        <p className={`text-sm ${data.resultCode === '000' ? 'text-text-faint' : 'text-warning-fg'}`}>
          {data.resultCode}-{data.resultMessage}
        </p>
      )}
      <DataTable
        mode="client"
        columns={COLUMNS}
        rows={data?.items}
        initialQuery={{ per: 25 }}
        perPageOptions={PAGE_SIZE_OPTIONS}
        loading={isLoading}
        fetching={isFetching}
        error={error}
        onRetry={() => void refetch()}
        renderError={(e) => (isBackendUnavailable(e) ? <BackendUnavailableInline feature="RVAT transactions" /> : undefined)}
        searchPlaceholder="Search the fetched principals…"
        emptyTitle="No data available."
        getRowId={(p, i) => `${p.id}-${i}`}
        filters={
          <>
            <label className="flex items-center gap-2">
              <span className="whitespace-nowrap text-sm text-text-muted">Last Request Date</span>
              <input type="text" value={lastReqDtInput} onChange={(e) => setLastReqDtInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && fetchDetails()} className={`${CONTROL} w-56`} />
            </label>
            <button type="button" onClick={fetchDetails} className="h-9 rounded-md bg-brand px-4 text-sm font-medium text-white hover:opacity-90">
              Fetch Details
            </button>
          </>
        }
        actions={<TableExportButtons title="RVAT Transactions" getExportData={getExportData} />}
      />
    </div>
  )
}
