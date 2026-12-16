import { useState } from 'react'
import { Scissors } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { SetupShell } from '../../settings/components/SetupShell'
import { LegacyErrorCard, LegacyLoadingCard } from '../../products/components/LegacyReportStates'
import { useSalonSetup, type BankSelect, type SalonSetup as SalonSetupData } from '../salonSetup.data'
import { SALON_TEXT } from '../salonSetup.labels'

const inputCls =
  'h-9 w-full rounded-md border border-input-border bg-input-bg px-3 text-sm text-text outline-none focus:ring-2 focus:ring-brand/30 disabled:bg-surface disabled:text-text-faint'
const offButtonCls = 'cursor-not-allowed rounded-lg bg-neutral-bg px-5 py-2 text-sm font-medium text-text-faint'
const codeCls = 'font-mono text-xs text-brand'
const OFF_TITLE = 'Saved on the classic page: no API is connected to this screen yet'

// Setup of the Salon & Spa module (the classic custom/salon/admin/setup.php). The values are read from JSON (salonSetup.data.ts: core/fapi/constants.php and the bank list);
// the texts are the screen's own (salonSetup.labels.ts). Screen only: there is no JSON that saves, so the flag buttons and both Save buttons stay off and what is typed
// stays on this screen, with a note saying so.
export function SalonSetup() {
  const { data, isLoading, isError, error, refetch } = useSalonSetup()

  return (
    <SetupShell icon={Scissors} title={SALON_TEXT.heading} description={SALON_TEXT.intro}>
      {isLoading && <LegacyLoadingCard label="Loading the Salon & Spa setup…" />}
      {isError && <LegacyErrorCard title="Couldn't load the Salon & Spa setup" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => void refetch()} />}
      {data && (
        <>
          <FeatureFlags data={data} />
          <BankAccounts data={data} />
          <ActivationConfig data={data} />
          <p className="px-1 text-sm text-text-muted">
            {SALON_TEXT.note.map((part, i) => (part.code ? <code key={i} className={codeCls}>{part.text}</code> : <span key={i}>{part.text}</span>))}
          </p>
        </>
      )}
    </SetupShell>
  )
}

function SectionTitle({ title, intro }: { title: string; intro?: string }) {
  return (
    <div className="mb-3">
      <h3 className="text-base font-semibold text-text!">{title}</h3>
      {intro && <p className="mt-0.5 text-sm text-text-muted">{intro}</p>}
    </div>
  )
}

// The classic page shows "Turn ON" on an OFF flag. No flag is ON on newecuenta, so its button text for an ON flag has not been seen; "Turn OFF" is assumed.
const actionLabel = (on: boolean) => (on ? 'Turn OFF' : 'Turn ON')

function NotSaved() {
  return <p className="text-xs text-warning-fg">Not saved: this screen only shows the setup, so what you change stays here and the save button stays off.</p>
}

function FeatureFlags({ data }: { data: SalonSetupData }) {
  return (
    <Card className="!h-auto !p-0 overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-text-faint">
            <th className="px-4 py-2.5 font-medium">Feature flag</th>
            <th className="px-4 py-2.5 font-medium">Description</th>
            <th className="px-4 py-2.5 text-center font-medium">State</th>
            <th className="px-4 py-2.5 text-center font-medium">Action</th>
          </tr>
        </thead>
        <tbody>
          {data.flags.map((flag) => (
            <tr key={flag.code} className="border-b border-border last:border-0">
              <td className="px-4 py-2.5"><code className={codeCls}>{flag.code}</code></td>
              <td className="px-4 py-2.5 text-text!">{flag.description}</td>
              <td className="px-4 py-2.5 text-center">
                <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${flag.on ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg'}`}>{flag.on ? 'ON' : 'OFF'}</span>
              </td>
              <td className="px-4 py-2.5 text-center">
                <button type="button" disabled title={OFF_TITLE} aria-label={`${actionLabel(flag.on)} ${flag.code}`} className="min-w-20 cursor-not-allowed rounded-md bg-neutral-bg px-3 py-1 text-xs font-semibold text-text-faint">
                  {actionLabel(flag.on)}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}

function BankField({ field, value, onChange }: { field: BankSelect; value: string; onChange: (v: string) => void }) {
  return (
    <div className="grid gap-1.5 border-b border-border py-3 last:border-0 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:items-center sm:gap-4">
      <div>
        <label htmlFor={field.name} className="text-sm font-semibold text-text!">{field.label}</label>
        {field.hint && <p className="mt-0.5 text-xs text-text-muted">{field.hint}</p>}
      </div>
      <select id={field.name} value={value} onChange={(e) => onChange(e.target.value)} className={inputCls}>
        {field.options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </div>
  )
}

function BankAccounts({ data }: { data: SalonSetupData }) {
  // What the user changed on this screen; everything else shows the value the page holds.
  const [draft, setDraft] = useState<Record<string, string>>({})
  const valueOf = (name: string, fallback: string) => draft[name] ?? fallback
  const mode = valueOf('SALON_BANK_MODE', data.bankMode)

  return (
    <Card className="!h-auto">
      <SectionTitle title={SALON_TEXT.banksTitle} intro={SALON_TEXT.banksIntro} />
      <fieldset className="grid gap-1.5 border-b border-border pb-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:gap-4">
        <legend className="sr-only">{SALON_TEXT.howToRecord}</legend>
        <span className="text-sm font-semibold text-text!">{SALON_TEXT.howToRecord}</span>
        <div className="space-y-1.5">
          {SALON_TEXT.bankModes.map((m) => (
            <label key={m.value} className="flex cursor-pointer items-center gap-2 text-sm text-text!">
              <input type="radio" name="SALON_BANK_MODE" value={m.value} checked={mode === m.value} onChange={() => setDraft((d) => ({ ...d, SALON_BANK_MODE: m.value }))} className="accent-brand" />
              {m.label}
            </label>
          ))}
        </div>
      </fieldset>
      <BankField field={data.mainBank} value={valueOf(data.mainBank.name, data.mainBank.value)} onChange={(v) => setDraft((d) => ({ ...d, [data.mainBank.name]: v }))} />
      {/* The classic page shows the per-method accounts only in "a different bank account per payment method" mode. */}
      {mode === 'per_method' && data.methodBanks.map((f) => <BankField key={f.name} field={f} value={valueOf(f.name, f.value)} onChange={(v) => setDraft((d) => ({ ...d, [f.name]: v }))} />)}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" disabled title={OFF_TITLE} className={offButtonCls}>Save bank accounts</button>
        {Object.keys(draft).length > 0 && <NotSaved />}
      </div>
    </Card>
  )
}

function ActivationConfig({ data }: { data: SalonSetupData }) {
  const [draft, setDraft] = useState<Record<string, string>>({})

  return (
    <Card className="!h-auto !p-0 overflow-hidden">
      <div className="px-4 pt-4">
        <SectionTitle title={SALON_TEXT.configTitle} intro={SALON_TEXT.configIntro} />
      </div>
      <div>
        {data.config.map((row) => (
          <div key={row.name} className="grid gap-1.5 border-t border-border px-4 py-2.5 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_minmax(0,18rem)] md:items-center md:gap-4">
            <label htmlFor={row.name}><code className={codeCls}>{row.name}</code></label>
            <span className="text-sm text-text!">{row.description}</span>
            <input
              id={row.name}
              type={row.secret ? 'password' : 'text'}
              autoComplete="off"
              value={draft[row.name] ?? row.value}
              placeholder={row.secret ? '(unchanged)' : undefined}
              onChange={(e) => setDraft((d) => ({ ...d, [row.name]: e.target.value }))}
              className={inputCls}
            />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-border px-4 py-3">
        <button type="button" disabled title={OFF_TITLE} className={offButtonCls}>Save configuration</button>
        {Object.keys(draft).length > 0 && <NotSaved />}
      </div>
    </Card>
  )
}
