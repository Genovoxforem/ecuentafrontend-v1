import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Wallet, X } from 'lucide-react'
import { LegacyErrorCard, LegacyLoadingCard } from '../../products/components/LegacyReportStates'
import { accountLabel, useCashflowSettings, type CashflowSection } from '../whatsappCashflow.data'
import { SetupShell } from './SetupShell'

// compta/facture/cashflowsettings.php: one form per section (operating / investing / financing) with Inflow and Outflow lists and a submit. The accounts are read
// from admin/fapi/cashflow.php (12 Nov 2026, AN-182 read side). The save has no key-authenticated writer yet (the classic page posts to cashflow_action.php on the
// PHP session, which this app does not use any more: BUG-95), so the selects can be changed on screen (chips + drop-down of the chart of accounts, as on the classic page) but "Create statements" stays disabled until the backend adds a save.
// The "How to get token and instance id?" link and the PHP warning card are what the reference page prints (dead leftovers from the WhatsApp page), kept to match it.
const TABS: { label: string; key: CashflowSection }[] = [
  { label: 'Cash flows from operating activities', key: 'operating' },
  { label: 'Cash flows from investing activities', key: 'investing' },
  { label: 'Cash flows from financing activities', key: 'financing' },
]

// The search input carries the ! utilities because the app-wide input rules (border, height, padding, focus ring) are more specific than plain classes; without them
// it drew a second box inside the field. A multi-select like the classic page's: the chosen accounts as chips (x removes one) and a drop-down of the other accounts of the chart, filtered by what is typed.
function AccountGroup({ title, codes, labels, onChange }: { title: string; codes: string[]; labels: ReadonlyMap<string, string>; onChange: (codes: string[]) => void }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  const options = useMemo(() => {
    const q = query.trim().toLowerCase()
    return [...labels.keys()]
      .filter((c) => !codes.includes(c))
      .map((c) => ({ code: c, text: accountLabel(c, labels) }))
      .filter((o) => !q || o.text.toLowerCase().includes(q))
  }, [labels, codes, query])

  return (
    <div className="relative min-w-0" ref={wrapRef}>
      <p className="mb-1 text-sm font-medium text-text!">{title}</p>
      <div
        className="relative flex min-h-9 flex-wrap items-center gap-1 rounded-md border border-input-border bg-input-bg py-1 pl-1.5 pr-8 cursor-text"
        onClick={() => setOpen(true)}
      >
        {codes.map((c) => (
          <span key={c} className="inline-flex items-center gap-1 rounded-sm bg-brand px-2 py-0.5 text-xs text-white">
            <button
              type="button"
              aria-label={`Remove ${accountLabel(c, labels)}`}
              onClick={(e) => {
                e.stopPropagation()
                onChange(codes.filter((x) => x !== c))
              }}
            >
              <X size={10} className="text-red-200" />
            </button>
            {accountLabel(c, labels)}
          </span>
        ))}
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          placeholder={codes.length === 0 ? 'Select an account' : ''}
          aria-label={title}
          className="!h-6 !min-h-0 min-w-24 flex-1 !border-0 !bg-transparent !p-0 !px-1 text-sm text-text !shadow-none !outline-none !ring-0"
        />
        <button
          type="button"
          aria-label={open ? `Close ${title} list` : `Open ${title} list`}
          aria-expanded={open}
          onClick={(e) => {
            e.stopPropagation()
            setOpen((o) => !o)
          }}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 !min-h-0 !border-0 !bg-transparent !p-0.5 text-text-muted hover:text-text"
        >
          <ChevronDown size={16} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>
      {open && (
        <ul role="listbox" aria-label={`${title} accounts`} className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-md border border-input-border bg-surface shadow-lg">
          {options.length === 0 ? (
            <li className="px-3 py-2 text-sm text-text-faint italic">No account found.</li>
          ) : (
            options.map((o) => (
              <li key={o.code} role="option" aria-selected={false}>
                <button
                  type="button"
                  className="block w-full px-3 py-1.5 text-left text-sm text-text hover:bg-surface-hover"
                  onClick={() => {
                    onChange([...codes, o.code])
                    setQuery('')
                  }}
                >
                  {o.text}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  )
}

export function CashflowSettings() {
  const [tab, setTab] = useState<CashflowSection>('operating')
  const { data, isLoading, isError, error, refetch } = useCashflowSettings()
  const stored = data?.sections[tab]
  // The selection being edited: nothing is sent anywhere (see the button), so it starts again from the stored accounts on a reload.
  const [edits, setEdits] = useState<Partial<Record<string, string[]>>>({})
  const section = stored && { inflow: edits[`${tab}.inflow`] ?? stored.inflow, outflow: edits[`${tab}.outflow`] ?? stored.outflow }
  const changed = Object.keys(edits).length > 0

  return (
    <SetupShell
      icon={Wallet}
      title="Cash Flow Settings"
      description={
        <a href="#" className="text-brand hover:underline">
          How to get token and instance id?
        </a>
      }
      tabs={
        <div role="tablist" className="flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              role="tab"
              aria-selected={tab === t.key}
              className={`px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wide border-b-2 ${tab === t.key ? 'border-brand text-brand' : 'border-transparent text-text-muted hover:text-text'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      }
    >
      {isLoading && <LegacyLoadingCard label="Loading the cash flow accounts…" />}
      {isError && <LegacyErrorCard title="Couldn't load the cash flow settings" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />}
      {data && section && (
        <div className="flex flex-1 flex-col">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <AccountGroup title="Select Inflow statement" codes={section.inflow} labels={data.labels} onChange={(c) => setEdits((e) => ({ ...e, [`${tab}.inflow`]: c }))} />
            <AccountGroup title="Select Outflow statement" codes={section.outflow} labels={data.labels} onChange={(c) => setEdits((e) => ({ ...e, [`${tab}.outflow`]: c }))} />
          </div>
          <div className="mt-auto flex items-center justify-end gap-3 pt-4">
            {changed && <span className="text-xs text-text-faint">Not saved: the API has no save for these accounts yet, so a reload shows the stored ones.</span>}
            <button type="button" disabled title="The API only reads these accounts: there is no key-authenticated save yet (master AN-182)" className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white opacity-60 cursor-not-allowed">
              Create statements
            </button>
          </div>
        </div>
      )}
    </SetupShell>
  )
}
