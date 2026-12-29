import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Plus, SlidersHorizontal } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { ColumnPicker, useColumnChoice, type PickableColumn } from '../../../shared/components/table/ColumnPicker'
import { StatusTabs, matchesStatus, type StatusTab } from '../../../shared/components/StatusTabs'
import { Tooltip } from '../../../shared/components/Tooltip'
import { ProjectTabs } from './ProjectTabs'
import { useProjectsList, type ProjectListFilter, type ProjectRow } from '../projects.queries'
import { useProjectBoot } from '../projectApp.data'
import { ROUTES } from '../../../routes'

const STATUS_BADGE: Record<string, string> = {
  Draft: 'bg-surface-hover text-text-muted',
  Open: 'bg-success-bg text-success-fg',
  Closed: 'bg-danger-bg text-danger-fg',
  Unknown: 'bg-surface-hover text-text-muted',
}

// The live Projects list (projet/js/app-list.js on newecuenta, read 9 Dec 2026): status tabs All / Not closed / Draft / Open / Closed, the search
// "Search ref, label, third party, description…", a Filters panel, a Columns chooser and CSV. "Not closed" is every status but Closed (search_status=99).
const TABS: StatusTab[] = [
  { key: '', label: 'All' },
  { key: '99', label: 'Not closed', codes: [0, 1] },
  { key: '0', label: 'Draft', codes: [0] },
  { key: '1', label: 'Open', codes: [1] },
  { key: '2', label: 'Closed', codes: [2] },
]

// The live Columns chooser, minus the three the list rows do not carry (Usage, Tasks, Modified). The default set is the live one.
const ALL_COLUMNS: PickableColumn[] = [
  { key: 'third_party', label: 'Third party' },
  { key: 'date_start', label: 'Start' },
  { key: 'date_end', label: 'End' },
  { key: 'public', label: 'Visibility' },
  { key: 'opp_status', label: 'Opp. status' },
  { key: 'opp_amount', label: 'Opp. amount' },
  { key: 'opp_percent', label: 'Probability' },
  { key: 'opp_weighted', label: 'Weighted' },
  { key: 'budget', label: 'Budget' },
  { key: 'date_creation', label: 'Created' },
  { key: 'status', label: 'Status' },
]
const DEFAULT_COLUMNS = ['third_party', 'date_start', 'date_end', 'opp_status', 'opp_amount', 'opp_percent', 'budget', 'status']

interface AdvancedFilters {
  ref: string
  label: string
  thirdParty: string
  oppStatus: string
  oppAmount: string
  oppPercent: string
  budget: string
  visibility: string
  startFrom: string
  startTo: string
  endFrom: string
  endTo: string
  createdFrom: string
  createdTo: string
}
const NO_FILTERS: AdvancedFilters = { ref: '', label: '', thirdParty: '', oppStatus: '', oppAmount: '', oppPercent: '', budget: '', visibility: '', startFrom: '', startTo: '', endFrom: '', endTo: '', createdFrom: '', createdTo: '' }

const parseAmount = (text: string | null): number => {
  if (!text) return 0
  const n = Number(text.replace(/,/g, ''))
  return Number.isFinite(n) ? n : 0
}
const money = (n: number | null | undefined) => (n === null || n === undefined ? '' : n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
// "01/31/2026" or "01/31/2026 10:44 AM" (the list prints dates this way) -> a day number that sorts and compares
const dayOf = (text: string | null): number | null => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(text ?? '')
  return m ? Date.UTC(Number(m[3]), Number(m[1]) - 1, Number(m[2])) : null
}
const dayOfInput = (iso: string): number | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
}
// ">1000", ">=500", "<20", "=5", "<>0" or a plain number (equal), as the live filter takes it
function numberMatches(expr: string, value: number | null): boolean {
  const e = expr.trim()
  if (!e) return true
  const m = /^(>=|<=|<>|>|<|=)?\s*(-?[\d.,]+)$/.exec(e)
  if (!m) return true
  const n = Number(m[2].replace(/,/g, ''))
  if (value === null || Number.isNaN(n)) return false
  switch (m[1]) {
    case '>': return value > n
    case '>=': return value >= n
    case '<': return value < n
    case '<=': return value <= n
    case '<>': return value !== n
    default: return value === n
  }
}
const inRange = (day: number | null, from: string, to: string): boolean => {
  const f = dayOfInput(from), t = dayOfInput(to)
  if (f === null && t === null) return true
  if (day === null) return false
  return (f === null || day >= f) && (t === null || day <= t)
}
const contains = (text: string | null | undefined, needle: string) => !needle.trim() || (text ?? '').toLowerCase().includes(needle.trim().toLowerCase())

// The classic opportunity-status choices: Open opportunity (not Won / Lost), Not an open opportunity, No opportunity status, then each status by name.
function oppMatches(p: ProjectRow, choice: string): boolean {
  if (!choice) return true
  const code = p.opportunity?.code
  if (choice === 'openedopp') return !!code && code !== 'WON' && code !== 'LOST'
  if (choice === 'notopenedopp') return !code || code === 'WON'
  if (choice === 'none') return !code
  return p.opportunity?.label === choice
}

function matchesAdvanced(p: ProjectRow, f: AdvancedFilters): boolean {
  return (
    contains(p.ref, f.ref) &&
    contains(p.title, f.label) &&
    contains(p.thirdPartyName, f.thirdParty) &&
    oppMatches(p, f.oppStatus) &&
    numberMatches(f.oppAmount, p.opportunity?.amount ?? null) &&
    numberMatches(f.oppPercent, p.opportunity?.percent ?? null) &&
    numberMatches(f.budget, p.budgetAmount ? parseAmount(p.budgetAmount) : null) &&
    (!f.visibility || (f.visibility === '1' ? p.visibility === 'Everybody' : p.visibility === 'Project contacts')) &&
    inRange(dayOf(p.startDate), f.startFrom, f.startTo) &&
    inRange(dayOf(p.endDate), f.endFrom, f.endTo) &&
    inRange(dayOf(p.creationDate), f.createdFrom, f.createdTo)
  )
}

function searchMatches(p: ProjectRow, query: string): boolean {
  const q = query.trim().toLowerCase()
  return !q || [p.ref, p.title, p.thirdPartyName ?? '', p.description ?? '', p.statusLabel].some((f) => f.toLowerCase().includes(q))
}

const FIELD = 'w-full rounded-md border border-input-border bg-input-bg px-2 py-1.5 text-sm text-text'
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-xs font-medium text-text-muted">
      {label}
      {children}
    </label>
  )
}

// A lead row: the project follows an opportunity (is_lead; an older answer without it: it has an opportunity status).
const isLeadRow = (p: ProjectRow) => p.isLead ?? !!p.opportunity

// Data from projet/fapi/projects.php (see projects.queries.ts); the table is the shared DataTable (browser mode). As the live list
// (projet/js/app-list.js): List open projects (#list/open) is the same list opened on "Not closed"; Leads (#leads) is the lead projects, opened
// on "Not closed" with the Opportunity status filter set to "Open opportunity (not won/lost)"; "Only projects I am contact of" asks the server
// again with mine=1. The live filters Follow opportunity / Follow tasks / Bill time / Project contact / Sales representative / Tag and the
// columns Usage / Tasks / Modified are not drawn: the list rows from the API carry none of those.
export function ProjectsListPage({ filter, title }: { filter: ProjectListFilter; title: string }) {
  const [mine, setMine] = useState(false)
  const { data, isLoading, isError, error } = useProjectsList('all', mine)
  const [tab, setTab] = useState(filter === 'all' ? '' : '99')
  const [panelOpen, setPanelOpen] = useState(false)
  const [adv, setAdv] = useState<AdvancedFilters>(filter === 'openLeads' ? { ...NO_FILTERS, oppStatus: 'openedopp' } : NO_FILTERS)
  const [shown, setShown] = useColumnChoice('ecuenta.projects.list.columns', ALL_COLUMNS, DEFAULT_COLUMNS)

  const items = useMemo(() => (data?.items ?? []).filter((p) => filter !== 'openLeads' || isLeadRow(p)), [data, filter])
  // the live Opportunity status filter lists every status of the module (boot opp_statuses), not only the ones in the rows
  const boot = useProjectBoot().data
  const oppLabels = useMemo(() => boot?.opp_statuses.map((o) => o.label) ?? [...new Set(items.map((p) => p.opportunity?.label).filter((l): l is string => !!l))], [boot, items])
  const rows = useMemo(() => items.filter((p) => matchesStatus(TABS, tab, p.statusCode) && matchesAdvanced(p, adv)), [items, tab, adv])
  const advancedCount = Object.values(adv).filter(Boolean).length
  const has = (key: string) => shown.includes(key)

  const columns = useMemo<DataColumn<ProjectRow>[]>(
    () => [
      { key: 'ref', header: 'Ref.', sort: true, value: (p) => p.ref, cell: (p) => <Link to={ROUTES.projectDetail.replace(':id', String(p.id))} className="whitespace-nowrap font-medium text-brand hover:underline">{p.ref}</Link> },
      { key: 'title', header: 'Label', sort: true, value: (p) => p.title },
      ...(has('third_party') ? [{ key: 'thirdParty', header: 'Third party', sort: true, value: (p: ProjectRow) => p.thirdPartyName ?? '', cell: (p: ProjectRow) => p.thirdPartyName ?? '—' }] : []),
      ...(has('date_start') ? [{ key: 'start', header: 'Start', sort: true, value: (p: ProjectRow) => dayOf(p.startDate) ?? 0, cell: (p: ProjectRow) => <span className="whitespace-nowrap">{p.startDate ?? '—'}</span> }] : []),
      ...(has('date_end') ? [{ key: 'end', header: 'End', sort: true, value: (p: ProjectRow) => dayOf(p.endDate) ?? 0, cell: (p: ProjectRow) => <span className="whitespace-nowrap">{p.endDate ?? '—'}</span> }] : []),
      ...(has('public') ? [{ key: 'visibility', header: 'Visibility', sort: true, value: (p: ProjectRow) => p.visibility ?? '', cell: (p: ProjectRow) => <span className="whitespace-nowrap">{p.visibility ?? '—'}</span> }] : []),
      ...(has('opp_status') ? [{ key: 'oppStatus', header: 'Opp. status', sort: true, value: (p: ProjectRow) => p.opportunity?.label ?? '', cell: (p: ProjectRow) => (p.opportunity ? <span className="rounded bg-info-bg px-2 py-0.5 text-xs font-medium text-info-fg">{p.opportunity.label}</span> : <span className="text-text-faint">—</span>) }] : []),
      ...(has('opp_amount') ? [{ key: 'oppAmount', header: 'Opp. amount', num: true, sort: true, value: (p: ProjectRow) => p.opportunity?.amount ?? 0, cell: (p: ProjectRow) => money(p.opportunity?.amount) }] : []),
      ...(has('opp_percent') ? [{ key: 'oppPercent', header: 'Prob.', num: true, sort: true, value: (p: ProjectRow) => p.opportunity?.percent ?? 0, cell: (p: ProjectRow) => (p.opportunity?.percent == null ? <span className="text-text-faint">—</span> : `${Math.round(p.opportunity.percent)}%`) }] : []),
      ...(has('opp_weighted') ? [{ key: 'oppWeighted', header: 'Weighted', num: true, value: (p: ProjectRow) => ((p.opportunity?.amount ?? 0) * (p.opportunity?.percent ?? 0)) / 100, cell: (p: ProjectRow) => (p.opportunity?.amount == null || p.opportunity.percent == null ? '' : money((p.opportunity.amount * p.opportunity.percent) / 100)) }] : []),
      ...(has('budget') ? [{ key: 'budget', header: 'Budget', num: true, sort: true, value: (p: ProjectRow) => parseAmount(p.budgetAmount), cell: (p: ProjectRow) => p.budgetAmount ?? '—' }] : []),
      ...(has('date_creation') ? [{ key: 'created', header: 'Created', sort: true, value: (p: ProjectRow) => dayOf(p.creationDate) ?? 0, cell: (p: ProjectRow) => <span className="whitespace-nowrap">{p.creationDate ?? '—'}</span> }] : []),
      ...(has('status') ? [{ key: 'status', header: 'Status', sort: true, fit: true, value: (p: ProjectRow) => p.statusLabel, cell: (p: ProjectRow) => <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${STATUS_BADGE[p.statusLabel]}`}>{p.statusLabel}</span> }] : []),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shown],
  )

  const totalOpp = (list: ProjectRow[]) => list.reduce((a, p) => a + (p.opportunity?.amount ?? 0), 0)
  const totalWeighted = (list: ProjectRow[]) => list.reduce((a, p) => a + ((p.opportunity?.amount ?? 0) * (p.opportunity?.percent ?? 0)) / 100, 0)
  const totalBudget = (list: ProjectRow[]) => list.reduce((a, p) => a + parseAmount(p.budgetAmount), 0)
  const set = (patch: Partial<AdvancedFilters>) => setAdv((cur) => ({ ...cur, ...patch }))

  return (
    // -m-6 + flex-1 flex-col: same pattern as ThirdPartyList.tsx.
    <div className="-m-6 flex-1 flex flex-col min-h-0">
      <div className="flex-1 flex flex-col min-h-0 space-y-4 px-6 py-4">
        <ProjectTabs view={filter === 'openLeads' ? 'leads' : 'list'} />
        {isError && <Card className="!h-auto !bg-danger-bg border-danger/40 text-danger-fg text-sm font-medium">{error instanceof Error ? error.message : 'Failed to load projects.'}</Card>}

        {panelOpen && (
          <Card className="!h-auto">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
              <Field label="Ref"><input className={FIELD} value={adv.ref} onChange={(e) => set({ ref: e.target.value })} /></Field>
              <Field label="Label"><input className={FIELD} value={adv.label} onChange={(e) => set({ label: e.target.value })} /></Field>
              <Field label="Third party"><input className={FIELD} value={adv.thirdParty} onChange={(e) => set({ thirdParty: e.target.value })} /></Field>
              <Field label="Opportunity status">
                <select className={FIELD} value={adv.oppStatus} onChange={(e) => set({ oppStatus: e.target.value })}>
                  <option value="">All</option>
                  <option value="openedopp">Open opportunity (not won/lost)</option>
                  <option value="notopenedopp">Not an open opportunity</option>
                  <option value="none">No opportunity status</option>
                  {oppLabels.map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
              </Field>
              <Field label="Opp. amount (e.g. >1000)"><input className={FIELD} value={adv.oppAmount} onChange={(e) => set({ oppAmount: e.target.value })} /></Field>
              <Field label="Probability %"><input className={FIELD} value={adv.oppPercent} onChange={(e) => set({ oppPercent: e.target.value })} /></Field>
              <Field label="Budget"><input className={FIELD} value={adv.budget} onChange={(e) => set({ budget: e.target.value })} /></Field>
              <Field label="Visibility">
                <select className={FIELD} value={adv.visibility} onChange={(e) => set({ visibility: e.target.value })}>
                  <option value="">All</option>
                  <option value="1">Public</option>
                  <option value="0">Private</option>
                </select>
              </Field>
              <Field label="Start from"><input type="date" className={FIELD} value={adv.startFrom} onChange={(e) => set({ startFrom: e.target.value })} /></Field>
              <Field label="Start to"><input type="date" className={FIELD} value={adv.startTo} onChange={(e) => set({ startTo: e.target.value })} /></Field>
              <Field label="End from"><input type="date" className={FIELD} value={adv.endFrom} onChange={(e) => set({ endFrom: e.target.value })} /></Field>
              <Field label="End to"><input type="date" className={FIELD} value={adv.endTo} onChange={(e) => set({ endTo: e.target.value })} /></Field>
              <Field label="Created from"><input type="date" className={FIELD} value={adv.createdFrom} onChange={(e) => set({ createdFrom: e.target.value })} /></Field>
              <Field label="Created to"><input type="date" className={FIELD} value={adv.createdTo} onChange={(e) => set({ createdTo: e.target.value })} /></Field>
            </div>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => setAdv(NO_FILTERS)} className="rounded-md border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover">
                Clear filters
              </button>
            </div>
          </Card>
        )}

        <DataTable
          mode="client"
          columns={columns}
          rows={isLoading ? undefined : rows}
          loading={isLoading}
          initialQuery={{ per: 25 }}
          perPageOptions={[10, 25, 50, 100, 250]}
          searchPlaceholder="Search ref, label, third party, description…"
          searchMatch={searchMatches}
          getRowId={(p) => String(p.id)}
          emptyTitle="No project matches"
          emptyText="Create one with New project."
          canClear={Boolean(tab || advancedCount || mine)}
          onClear={() => {
            setTab('')
            setAdv(NO_FILTERS)
            setMine(false)
          }}
          leading={<StatusTabs tabs={TABS} value={tab} onChange={setTab} />}
          filters={
            <>
              <Tooltip content="Open the advanced filters">
                <button
                  type="button"
                  aria-expanded={panelOpen}
                  onClick={() => setPanelOpen((v) => !v)}
                  className="flex items-center gap-1.5 rounded-md border border-input-border bg-input-bg px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover"
                >
                  <SlidersHorizontal size={14} /> Filters{advancedCount ? ` (${advancedCount})` : ''}
                </button>
              </Tooltip>
              <ColumnPicker all={ALL_COLUMNS} shown={shown} onChange={setShown} />
              <label className="flex items-center gap-2 whitespace-nowrap text-sm text-text">
                <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> Only projects I am contact of
              </label>
            </>
          }
          actions={
            <Link to={ROUTES.projectCreate} className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium !text-white hover:bg-brand-hover">
              <Plus size={14} /> New project
            </Link>
          }
          exportTitle={title}
          exportData={(list) => ({
            headers: ['Ref.', 'Label', 'Third party', 'Start', 'End', 'Visibility', 'Opp. status', 'Opp. amount', 'Probability', 'Budget', 'Created', 'Status'],
            rows: list.map((p) => [p.ref, p.title, p.thirdPartyName ?? '', p.startDate ?? '', p.endDate ?? '', p.visibility ?? '', p.opportunity?.label ?? '', money(p.opportunity?.amount), p.opportunity?.percent == null ? '' : `${Math.round(p.opportunity.percent)}%`, p.budgetAmount ?? '', p.creationDate ?? '', p.statusLabel]),
          })}
          footerRow={(list) => (
            <tr className="border-t border-border font-semibold">
              {columns.map((c, i) => (
                <td key={c.key} className={`px-4 py-2.5 ${c.num ? 'text-right tabular-nums' : ''}`}>
                  {i === 0 ? 'Total' : c.key === 'oppAmount' ? money(totalOpp(list)) : c.key === 'oppWeighted' ? money(totalWeighted(list)) : c.key === 'budget' ? money(totalBudget(list)) : ''}
                </td>
              ))}
            </tr>
          )}
        />
      </div>
    </div>
  )
}
