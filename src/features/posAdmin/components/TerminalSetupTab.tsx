import { useEffect, useState, useImperativeHandle, forwardRef } from 'react'
import { LoaderCircle } from 'lucide-react'
import { useTerminalSetup, useSaveTerminalSetup, type SaveTerminalSetupInput } from '../terminalSetup.queries'
import type { OptionRow } from '../posAdminShared'
import type { TabHandle } from './tabHandle'

const fieldCls = 'h-9 px-3 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30 w-full'
const YES_NO: [string, string][] = [
  ['1', 'Yes'],
  ['0', 'No'],
]

function Field({ label, required, hint, children }: { label: string; required?: boolean; hint?: string; children: React.ReactNode }) {
  return (
    <div className="col-span-1">
      <label className={`block text-xs mb-1 ${required ? 'text-danger font-medium' : 'text-text-muted'}`}>
        {label}
        {required && ' *'}
      </label>
      {children}
      {hint && <p className="text-[11px] text-text-faint mt-1">{hint}</p>}
    </div>
  )
}

function Choice({ value, onChange, options, blank, label }: { value: string; onChange: (v: string) => void; options: OptionRow[]; blank?: { value: string; label: string }; label: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={fieldCls} aria-label={label}>
      {blank && <option value={blank.value}>{blank.label}</option>}
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

// POS Admin > Terminal N, on takepos/fapi/settings.php?terminal=N (terminalSetup.queries.ts): every value and every list of choices come from that one
// answer, the labels of the bank account rows included (they name the payment mode of each constant, as the classic page does).
export const TerminalSetupTab = forwardRef<TabHandle, { terminal: number }>(function TerminalSetupTab({ terminal }, ref) {
  const { data: setup, isLoading, isError, error, refetch } = useTerminalSetup(terminal)
  const save = useSaveTerminalSetup()
  const [form, setForm] = useState<SaveTerminalSetupInput | null>(null)

  useEffect(() => {
    if (!setup) return
    setForm({
      terminal,
      token: setup.token,
      socid: setup.socid,
      bankAccounts: Object.fromEntries(setup.bankAccounts.map((b) => [b.name, b.value])),
      warehouseId: setup.warehouseId,
      forceDecreaseStock: setup.forceDecreaseStock,
      noDecreaseStock: setup.noDecreaseStock,
      keycodeForEnter: setup.keycodeForEnter,
      enablePasscode: setup.enablePasscode,
      terminalPasscode: '',
      connectorUrl: setup.connectorUrl,
      scaleComPort: setup.scaleComPort,
      scaleBaudRate: setup.scaleBaudRate,
      assignUserId: setup.assignUserId,
      adminUserId: setup.adminUserId,
      header: setup.header,
      footer: setup.footer,
    })
  }, [setup, terminal])

  const set = <K extends keyof SaveTerminalSetupInput>(key: K, value: SaveTerminalSetupInput[K]) => setForm((f) => (f ? { ...f, [key]: value } : f))

  useImperativeHandle(ref, () => ({
    save: async () => {
      if (!form) return
      await save.mutateAsync(form)
      refetch()
    },
    isSaving: save.isPending,
  }))

  if (isLoading || (!form && !isError)) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-center">
        <LoaderCircle size={20} className="animate-spin text-brand" />
        <p className="text-sm text-text-faint">Loading terminal {terminal} settings…</p>
      </div>
    )
  }
  if (isError || !setup || !form) {
    return (
      <div className="rounded-lg border border-danger/40 bg-danger-bg p-4">
        <p className="text-sm font-semibold text-danger-fg">Couldn't load terminal settings</p>
        <p className="text-xs text-danger-fg/80 mt-0.5">{error instanceof Error ? error.message : 'Unknown error.'}</p>
        <button type="button" onClick={() => refetch()} className="text-xs font-medium text-danger-fg underline mt-2">
          Retry
        </button>
      </div>
    )
  }

  const userBlank = { value: '-1', label: 'Select a users' }
  return (
    <div className="space-y-4">
      {save.isError && (
        <p role="alert" className="rounded-md border border-danger/40 bg-danger-bg px-3 py-2 text-sm text-danger-fg">
          {save.error instanceof Error ? save.error.message : 'The settings were not saved.'}
        </p>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-x-6 gap-y-4">
        <Field label="Default generic third party to use for sales" required>
          <Choice label="Default generic third party to use for sales" value={form.socid} onChange={(v) => set('socid', v)} options={setup.customerOptions} blank={{ value: '-1', label: '' }} />
        </Field>
        {setup.bankAccounts.map((b) => (
          <Field key={b.name} label={b.label}>
            <Choice label={b.label} value={form.bankAccounts[b.name] ?? '-1'} onChange={(v) => set('bankAccounts', { ...form.bankAccounts, [b.name]: v })} options={b.options} blank={{ value: '-1', label: 'Select a bank account' }} />
          </Field>
        ))}

        <Field label='Stock decrease for batch products was forced. Allow POS stock decrease even when Lot/Serial module is active (uses FEFO)'>
          <select value={form.forceDecreaseStock} onChange={(e) => set('forceDecreaseStock', e.target.value as '0' | '1')} className={fieldCls}>
            {YES_NO.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field label='Disable stock decrease when a sale is done from Point of Sale (if "no", stock decrease is done for each sale done from POS, irrespective of the option set in module Stock).'>
          <select value={form.noDecreaseStock} onChange={(e) => set('noDecreaseStock', e.target.value as '0' | '1')} className={fieldCls}>
            {YES_NO.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <div />

        <Field label="Force and restrict warehouse to use for stock decrease">
          <Choice label="Force and restrict warehouse to use for stock decrease" value={form.warehouseId} onChange={(v) => set('warehouseId', v)} options={setup.warehouseOptions} blank={{ value: '-1', label: 'Select a warehouse' }} />
        </Field>
        <div className="col-span-1 flex items-end pb-2">
          <p className="text-xs text-text-faint">Stock decrease for batch products was forced. Decrease first by the oldest eatby and sellby dates.</p>
        </div>
        <Field label='Key code for "Enter" defined in barcode reader (Example: 13)'>
          <input value={form.keycodeForEnter} onChange={(e) => set('keycodeForEnter', e.target.value)} className={fieldCls} />
        </Field>

        <Field label="Enable Admin Passcode">
          <select value={form.enablePasscode} onChange={(e) => set('enablePasscode', e.target.value as '0' | '1')} className={fieldCls}>
            {YES_NO.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field label="Terminal Passcode Value" hint="Use this passcode or the selected admin user password to authorize price changes.">
          <input type="password" value={form.terminalPasscode} onChange={(e) => set('terminalPasscode', e.target.value)} placeholder="Saved - enter new passcode to change" className={fieldCls} />
        </Field>
        <Field label="TakePOS Connector URL / IP address">
          <input value={form.connectorUrl} onChange={(e) => set('connectorUrl', e.target.value)} className={fieldCls} />
        </Field>

        <Field label="Weighing Scale COM Port">
          <Choice label="Weighing Scale COM Port" value={form.scaleComPort} onChange={(v) => set('scaleComPort', v)} options={setup.comPortOptions} blank={{ value: '', label: '-- Select COM Port --' }} />
        </Field>
        <Field label="Weighing Scale Baud Rate">
          <Choice label="Weighing Scale Baud Rate" value={form.scaleBaudRate} onChange={(v) => set('scaleBaudRate', v)} options={setup.baudRateOptions} />
        </Field>
        <Field label="Assign User Login">
          <Choice label="Assign User Login" value={form.assignUserId} onChange={(v) => set('assignUserId', v)} options={setup.userOptions} blank={userBlank} />
        </Field>

        <Field label="Admin/supervisor User Login">
          <Choice label="Admin/supervisor User Login" value={form.adminUserId} onChange={(v) => set('adminUserId', v)} options={setup.userOptions} blank={userBlank} />
        </Field>
      </div>

      <div className="flex items-center gap-3 pt-2">
        <div className="flex-1 border-t border-border" />
        <h3 className="text-sm font-semibold text-text!">Free text on invoices</h3>
        <div className="flex-1 border-t border-border" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Field label="Header">
          <textarea value={form.header} onChange={(e) => set('header', e.target.value)} rows={5} className={`${fieldCls} h-auto resize-y`} />
        </Field>
        <Field label="Footer">
          <textarea value={form.footer} onChange={(e) => set('footer', e.target.value)} rows={5} className={`${fieldCls} h-auto resize-y`} />
        </Field>
      </div>
    </div>
  )
})
