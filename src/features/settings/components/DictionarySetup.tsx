import { useMemo, useState } from 'react'
import { BookOpen, Database, CheckCircle2, Clock, Activity, Search, List, LayoutGrid, Eye, Pencil, Info, HelpCircle, Zap, Lightbulb, RefreshCw, ShieldCheck, Plus, X } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { TableExportButtons } from '../../../shared/components/TableExportButtons'
import { useDictionaries, useDictionaryRows, type DictionaryEntry } from '../dictionaries.data'
import { useAuth } from '../../auth/AuthContext'

// Setup > Dictionaries: the dictionaries of the classic admin/dict.php, read from admin/fapi/dict.php (dictionaries.data.ts, 3 Dec 2026): the list
// (label, table, number of entries) and, when one is opened, its rows as the classic table prints them. Editing the rows is not built yet.
type DictEntry = DictionaryEntry

const KPI_ICON_STYLES: Record<string, string> = {
  blue: 'bg-blue-50 text-blue-500 dark:bg-blue-500/10 dark:text-blue-400',
  green: 'bg-success-bg text-success-fg',
  violet: 'bg-violet-50 text-violet-500 dark:bg-violet-500/10 dark:text-violet-400',
  rose: 'bg-danger-bg text-danger-fg',
}

function KpiTile({ icon: Icon, color, label, value, sub }: { icon: React.ComponentType<{ size?: number }>; color: keyof typeof KPI_ICON_STYLES; label: string; value: string; sub: string }) {
  return (
    <Card className="!flex-row items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-text-muted">{label}</p>
        <p className="text-xl font-bold text-text! mt-1">{value}</p>
        <p className="text-xs text-text-faint mt-1">{sub}</p>
      </div>
      <span className={`shrink-0 w-10 h-10 rounded-lg grid place-items-center ${KPI_ICON_STYLES[color]}`}>
        <Icon size={18} />
      </span>
    </Card>
  )
}

// Same overlay pattern as BankEntryDetail.tsx's VoucherModal: the rows of one dictionary, with its own columns and the status of each row.
function DictionaryDetailModal({ entry, onClose }: { entry: DictEntry; onClose: () => void }) {
  const q = useDictionaryRows(entry.id)
  const d = q.data
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div className="w-full max-w-4xl rounded-lg bg-surface border border-border shadow-xl max-h-[85vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b border-border">
          <div>
            <h3 className="text-sm font-semibold text-text!">{entry.label}</h3>
            <p className="text-xs text-text-faint font-mono">
              {entry.table}
              {d ? ` · ${d.total} entries` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {d && <TableExportButtons title={entry.label} getExportData={() => ({ headers: [...d.columns.map((c) => c.label), 'Status'], rows: d.rows.map((r) => [...r.cells, r.active ? 'Enabled' : 'Disabled']) })} />}
            <button type="button" onClick={onClose} className="p-1 rounded-md text-text-faint hover:bg-surface-hover hover:text-text" aria-label="Close">
              <X size={16} />
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-auto soft-scrollbar p-4">
          {q.isLoading ? (
            <p className="py-6 text-center text-sm text-text-faint italic">Loading…</p>
          ) : q.isError || !d ? (
            <p className="py-6 text-center text-sm text-danger-fg">{q.error instanceof Error ? q.error.message : 'Could not load this dictionary.'}</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-surface">
                <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border">
                  {d.columns.map((c) => (
                    <th key={c.key} className="font-medium py-2 pr-3">
                      {c.label}
                    </th>
                  ))}
                  <th className="font-medium py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {d.rows.length === 0 ? (
                  <tr>
                    <td colSpan={d.columns.length + 1} className="py-6 text-center text-text-faint italic">
                      No entries
                    </td>
                  </tr>
                ) : (
                  d.rows.map((r) => (
                    <tr key={r.id} className="border-b border-border last:border-0">
                      {r.cells.map((c, i) => (
                        <td key={i} className="py-1.5 pr-3 text-text!">
                          {c}
                        </td>
                      ))}
                      <td className="py-1.5 text-xs">{r.active ? <span className="text-success-fg">Enabled</span> : <span className="text-text-faint">Disabled</span>}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}

function formatKpiDate(d: Date) {
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export function DictionarySetup() {
  const { user } = useAuth()
  const { data: dictionaries = [], isError, isLoading, dataUpdatedAt, refetch } = useDictionaries()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'enabled' | 'disabled'>('all')
  const [view, setView] = useState<'list' | 'card'>('list')
  const [selected, setSelected] = useState<DictEntry | null>(null)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return dictionaries.filter((d) => {
      if (statusFilter === 'disabled') return false
      if (!q) return true
      return `${d.label} ${d.table}`.toLowerCase().includes(q)
    })
  }, [dictionaries, search, statusFilter])

  const userName = user ? `${user.firstname} ${user.lastname}`.trim() || user.login : '—'
  const lastUpdated = dataUpdatedAt ? new Date(dataUpdatedAt) : new Date()

  function getExportData() {
    return {
      headers: ['#', 'Dictionary Name', 'Entries', 'Table', 'Status'],
      rows: filtered.map((d, i) => [String(i + 1), d.label, String(d.count), d.table, 'Enabled']),
    }
  }

  return (
    <div className="-m-6 flex-1 flex flex-col min-h-0 overflow-x-hidden">
      <div className="sticky -top-6 z-10 -mx-6 border-b border-border bg-white px-6 py-3 dark:bg-gray-950">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="shrink-0 w-11 h-11 rounded-xl grid place-items-center bg-brand/10 text-brand">
              <BookOpen size={22} />
            </span>
            <div>
              <h2 className="text-lg font-bold text-text!">Dictionary Setup</h2>
              <p className="text-sm text-text-muted mt-0.5">Manage reference data used across the system. Add, edit, and configure default values for each dictionary.</p>
            </div>
          </div>
          <TableExportButtons title="Dictionaries" getExportData={getExportData} />
        </div>
      </div>

      <div className="flex-1 flex flex-col min-h-0 -mx-6 px-6 py-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <KpiTile icon={Database} color="blue" label="Total Dictionaries" value={String(dictionaries.length)} sub="Reference data categories" />
          <KpiTile icon={CheckCircle2} color="green" label="Enabled" value={String(dictionaries.length)} sub="Active dictionaries" />
          <KpiTile icon={Clock} color="violet" label="Last Updated" value={formatKpiDate(lastUpdated)} sub={`By ${userName}`} />
          <KpiTile
            icon={Activity}
            color={isError ? 'rose' : 'green'}
            label="System Status"
            value={isError ? 'Degraded' : 'Healthy'}
            sub={isError ? 'The dictionaries could not be loaded' : isLoading ? 'Loading…' : 'All dictionaries loaded'}
          />
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-4 flex-1 min-h-0">
          <div className="flex flex-col min-h-0 space-y-4">
            <Card className="!flex-row flex-wrap items-center gap-3 !h-auto">
              <div className="relative flex-1 min-w-[200px]">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search dictionaries…"
                  className="w-full h-9 pl-8 pr-3 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                className="h-9 px-3 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none"
              >
                <option value="all">All Status</option>
                <option value="enabled">Enabled</option>
                <option value="disabled">Disabled</option>
              </select>
              <div className="flex items-center rounded-md border border-border overflow-hidden">
                <button
                  type="button"
                  onClick={() => setView('list')}
                  className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium ${view === 'list' ? 'bg-brand text-white' : 'bg-surface text-text-muted hover:bg-surface-hover'}`}
                >
                  <List size={14} /> List View
                </button>
                <button
                  type="button"
                  onClick={() => setView('card')}
                  className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium ${view === 'card' ? 'bg-brand text-white' : 'bg-surface text-text-muted hover:bg-surface-hover'}`}
                >
                  <LayoutGrid size={14} /> Card View
                </button>
              </div>
            </Card>

            {view === 'list' ? (
              <Card className="!p-0 overflow-hidden flex-1 min-h-0">
                <div className="flex-1 min-h-0 overflow-auto soft-scrollbar">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 z-10">
                      <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border bg-surface">
                        <th className="font-medium px-4 py-2.5 w-10">#</th>
                        <th className="font-medium px-4 py-2.5">Dictionary Name</th>
                        <th className="font-medium px-4 py-2.5">Entries</th>
                        <th className="font-medium px-4 py-2.5">Table</th>
                        <th className="font-medium px-4 py-2.5">Status</th>
                        <th className="font-medium px-4 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-6 text-text-faint italic text-center">
                            No dictionaries match this search.
                          </td>
                        </tr>
                      ) : (
                        filtered.map((d, i) => (
                          <tr key={d.id} className="border-b border-border last:border-0">
                            <td className="px-4 py-2.5 text-text-muted">{i + 1}</td>
                            <td className="px-4 py-2.5">
                              <button type="button" onClick={() => setSelected(d)} className="text-brand hover:underline font-medium text-left">
                                {d.label}
                              </button>
                            </td>
                            <td className="px-4 py-2.5 text-text-muted">{d.count}</td>
                            <td className="px-4 py-2.5 text-text-faint font-mono text-xs">{d.table}</td>
                            <td className="px-4 py-2.5">
                              <span className="inline-flex items-center gap-1 rounded-full bg-success-bg text-success-fg px-2 py-0.5 text-xs font-medium">
                                <span className="w-1.5 h-1.5 rounded-full bg-success-fg" /> Enabled
                              </span>
                            </td>
                            <td className="px-4 py-2.5">
                              <div className="flex items-center justify-end gap-1">
                                <button type="button" onClick={() => setSelected(d)} title="View" className="p-1.5 rounded-md text-text-muted hover:bg-surface-hover hover:text-brand">
                                  <Eye size={14} />
                                </button>
                                <button
                                  type="button"
                                  disabled
                                  title="Editing isn't available for dictionaries in this app yet"
                                  className="p-1.5 rounded-md text-text-faint opacity-40 cursor-not-allowed"
                                >
                                  <Pencil size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            ) : (
              <div className="flex-1 min-h-0 overflow-auto soft-scrollbar">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-1">
                  {filtered.length === 0 ? (
                    <p className="text-sm text-text-faint italic py-6 text-center col-span-full">No dictionaries match this search.</p>
                  ) : (
                    filtered.map((d) => (
                      <Card key={d.id} className="!h-auto">
                        <div className="flex items-start justify-between gap-2">
                          <button type="button" onClick={() => setSelected(d)} className="text-brand hover:underline font-semibold text-sm text-left">
                            {d.label}
                          </button>
                          <span className="inline-flex items-center gap-1 rounded-full bg-success-bg text-success-fg px-2 py-0.5 text-xs font-medium shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-success-fg" /> Enabled
                          </span>
                        </div>
                        <p className="text-xs text-text-muted mt-1.5">{d.count} entries</p>
                        <p className="text-xs text-text-faint font-mono mt-2">{d.table}</p>
                        <div className="flex items-center gap-1 mt-3">
                          <button type="button" onClick={() => setSelected(d)} title="View" className="p-1.5 rounded-md text-text-muted hover:bg-surface-hover hover:text-brand">
                            <Eye size={14} />
                          </button>
                          <button type="button" disabled title="Editing isn't available for dictionaries in this app yet" className="p-1.5 rounded-md text-text-faint opacity-40 cursor-not-allowed">
                            <Pencil size={14} />
                          </button>
                        </div>
                      </Card>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="min-h-0 overflow-y-auto soft-scrollbar space-y-4">
            <Card className="!h-auto">
              <h3 className="flex items-center gap-2 font-semibold text-text! mb-2">
                <Info size={16} className="text-brand" /> About Dictionaries
              </h3>
              <p className="text-xs text-text-muted">
                Dictionaries contain reference data used across the system. You can add, edit and configure default values. Only elements from enabled modules are shown.
              </p>
            </Card>

            <Card className="!h-auto">
              <h3 className="flex items-center gap-2 font-semibold text-text! mb-2">
                <HelpCircle size={16} className="text-brand" /> Need Help
              </h3>
              <ul className="space-y-1.5 text-xs text-text-muted">
                <li>View documentation</li>
                <li>Learn about dictionaries</li>
                <li>Contact support</li>
              </ul>
            </Card>

            <Card className="!h-auto">
              <h3 className="flex items-center gap-2 font-semibold text-text! mb-3">
                <Zap size={16} className="text-brand" /> Quick Actions
              </h3>
              <div className="space-y-2">
                <button
                  type="button"
                  disabled
                  title="Adding custom dictionaries isn't available in this app yet"
                  className="w-full flex items-center justify-center gap-1.5 rounded-md bg-brand/50 px-3 py-2 text-xs font-medium text-white cursor-not-allowed"
                >
                  <Plus size={13} /> Add Custom Dictionary
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => refetch()}
                    className="flex-1 flex items-center justify-center gap-1.5 rounded-md border border-border px-3 py-2 text-xs font-medium text-text hover:bg-surface-hover"
                  >
                    <RefreshCw size={13} /> Refresh All
                  </button>
                  <button
                    type="button"
                    disabled
                    title="No integrity-check endpoint exists on this backend"
                    className="flex-1 flex items-center justify-center gap-1.5 rounded-md border border-border px-3 py-2 text-xs font-medium text-text-faint opacity-50 cursor-not-allowed"
                  >
                    <ShieldCheck size={13} /> Check Integrity
                  </button>
                </div>
              </div>
            </Card>

            <Card className="!h-auto">
              <h3 className="flex items-center gap-2 font-semibold text-text! mb-2">
                <Lightbulb size={16} className="text-brand" /> Tips
              </h3>
              <ul className="space-y-1.5 text-xs text-text-muted">
                <li>✓ Only modify dictionaries if you understand the impact.</li>
                <li>✓ Disabled dictionaries are hidden from users.</li>
                <li>✓ You can export dictionary data for backup.</li>
              </ul>
            </Card>
          </div>
        </div>
      </div>

      {selected && <DictionaryDetailModal entry={selected} onClose={() => setSelected(null)} />}
    </div>
  )
}
