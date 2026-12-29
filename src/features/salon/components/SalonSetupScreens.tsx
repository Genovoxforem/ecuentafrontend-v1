import { Link } from 'react-router-dom'
import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { salonPost } from '../salon.api'
import { ChevronRight, Clock, Layers, Settings, Store, type LucideIcon } from 'lucide-react'
import { useSalonBoot, useSalonQuery } from '../salon.queries'
import { ClientPick, useSalonAdmin, type PickedClient } from './SalonPickers'
import { Empty, Panel, QueryGate, SalonSkeleton } from './SalonUi'

// The read views of the Salon & Spa Setup and catalogue screens (classic #/staff, #/resources, #/terminals, #/settings, #/stock, #/packages). Each reads the
// action the classic screen reads, with its columns and wording. The forms that add or change records (add team member, add resource, approve terminal,
// switch a flag, set a stock alert, new package and sessions) are not wired yet.
const BADGE = 'inline-block rounded-full px-2 py-0.5 text-xs font-medium'
const ON = `${BADGE} bg-success-bg text-success-fg`
const OFF = `${BADGE} bg-surface-hover text-text-muted`
const GOLD = `${BADGE} bg-warning-bg text-warning-fg`

// ---- Settings ------------------------------------------------------------------------------------------------------------------------------------------
// The classic Settings screen: More setup (cards), App features (boot.flags), Users (action=userSettings), Walk-in sales, and Stock (action=stockSettings).
// Read-only here: every switch and choice of the classic screen is a write and is not wired yet, so each row shows its state as ON / OFF.
const APP_FEATURES: Array<[string, string, string]> = [
  ['WhatsApp booking confirmation', 'wa_confirm', 'After a booking is saved, offer "Send WhatsApp" with the confirmation ready (date, time, services, staff).'],
  ['WhatsApp payment receipt', 'wa_receipt', 'After the bill is fully paid, offer "Send WhatsApp" with the receipt ready.'],
  ['Invoices from Checkout', 'finance_writes', 'Paid bills become invoices (sent to ZRA) and payments go to the bank.'],
  ['Take retail products out of stock at payment', 'stock_consumption', 'Used only when invoices take no stock (see Stock). When invoices take stock, retail products leave with the invoice instead, so they leave once.'],
  ['Online booking page', 'public_booking', 'Clients can book online from the public booking page.'],
]
// Settings > More setup of the classic app: the pages that have no menu entry of their own. `menu` is the boot.rights switch the classic app tests (canMenu).
const MORE_SETUP: Array<{ to: string; icon: LucideIcon; title: string; text: string; menu?: string; superOnly?: boolean }> = [
  { to: '/salon/company', icon: Store, title: 'Company setup', text: 'Name, address, logo, TPIN, VAT and fiscal year.', menu: 'menu.company' },
  { to: '/salon/invoicesetup', icon: Layers, title: 'Invoices and ZRA', text: 'Invoice numbering and options, and the ZRA connection.', menu: 'menu.company' },
  {
    to: '/salon/rosters',
    icon: Clock,
    title: 'Working hours and time off',
    text: 'Opening and closing time for each day (shift end for clock in / out and overtime, lateness, bookings), staff with different shift times, and leave.',
    menu: 'menu.rosters',
  },
  { to: '/salon/adminsetup', icon: Settings, title: 'Admin setup', text: 'Salon switches, bank accounts for payments, payment types, messages and gateways.', superOnly: true },
]

function SwitchRow({ label, help, on }: { label: string; help?: string; on: boolean }) {
  return (
    <div className="flex items-center gap-4 border-b border-border py-3 last:border-0">
      <div className="min-w-0 flex-1">
        <b className="block text-sm text-text!">{label}</b>
        {help && <small className="block text-xs leading-snug text-text-muted">{help}</small>}
      </div>
      <span className={on ? ON : OFF}>{on ? 'ON' : 'OFF'}</span>
    </div>
  )
}
const SubHead = ({ children }: { children: string }) => <h4 className="mt-4 mb-1 text-[0.7rem] font-semibold uppercase tracking-wider text-text-muted first:mt-2">{children}</h4>
const Note = ({ children }: { children: string }) => <p className="mb-1 text-sm text-text-muted">{children}</p>
const Problem = ({ error }: { error: unknown }) => <p className="m-3 rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">{error instanceof Error ? error.message : 'Could not load.'}</p>

interface SwitchSetting {
  key: string
  label: string
  help?: string
  group?: string
  on: boolean
}
const RETAIL_AT: Record<string, [string, string]> = {
  invoice: ['With the invoice', 'With the invoice only - nothing is taken at payment, so each product leaves once.'],
  payment: ['At payment', 'At payment, because invoices take no stock ("Take retail products out of stock at payment" in App features).'],
  none: ['Not taken out', 'Not taken out: invoices take no stock and "Take retail products out of stock at payment" is off.'],
}

function UsersPanel() {
  const q = useSalonQuery<{ settings: SwitchSetting[]; can_edit: boolean }>('userSettings')
  const d = q.data
  return (
    <Panel title="Users">
      {q.isError ? (
        <Problem error={q.error} />
      ) : !d ? (
        <Empty big="Loading…" />
      ) : (
        <div className="px-4 pb-3 pt-3">
          <Note>{`Rules for every user who signs in.${d.can_edit ? '' : ' Only an administrator can change them.'}`}</Note>
          {d.settings.map((x) => (
            <SwitchRow key={x.key} label={x.label} help={x.help} on={x.on} />
          ))}
        </div>
      )}
    </Panel>
  )
}

function WalkinPanel() {
  // The classic screen reads the current customer with a POST (action=walkinCustomer, not called here: it may create the customer); the name is also in the admin setup answer.
  // Choosing a customer saves it (walkinCustomer with soc_id). Only an administrator can choose.
  const qc = useQueryClient()
  const isAdmin = useSalonAdmin()
  const q = useSalonQuery<{ walkin_name?: string }>('adminSetup')
  const [chosen, setChosen] = useState<{ name: string; tpin?: string | null } | null>(null)
  const [err, setErr] = useState('')
  const known = !!q.data
  const now = chosen?.name ?? q.data?.walkin_name
  const pick = async (c: PickedClient | null) => {
    if (!c) return
    setErr('')
    try {
      const d = await salonPost<{ name: string; tpin?: string | null }>('walkinCustomer', { soc_id: c.id })
      setChosen(d)
      void qc.invalidateQueries({ queryKey: ['salon', 'adminSetup'] })
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save.')
    }
  }
  return (
    <Panel flat overflowVisible title="Walk-in sales">
      <div className="space-y-2 px-4 py-3">
        <b className="block text-sm text-text!">Default walk-in customer</b>
        <small className="block text-xs leading-snug text-text-muted">
          Walk-in sales with no client are invoiced to this customer.
          {!known || now ? '' : ' Not set: “Walk-in Customer” / “Cash Customer” is used, or created on the first walk-in invoice.'}
        </small>
        {now && (
          <p className="text-sm">
            Now: <b>{now}</b>
            {chosen?.tpin ? <span className="text-text-muted"> · TPIN {chosen.tpin}</span> : null}
          </p>
        )}
        {isAdmin && <ClientPick value={null} onPick={(c) => void pick(c)} placeholder="Choose the walk-in customer…" />}
        {err && (
          <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
            {err}
          </p>
        )}
      </div>
    </Panel>
  )
}

function StockPanel() {
  const q = useSalonQuery<{ settings: SwitchSetting[]; warehouse: string; can_edit: boolean; ecuenta_differs: boolean; bill_other: string; retail_at: string }>('stockSettings')
  const d = q.data
  if (q.isError) return <Panel title="Stock"><Problem error={q.error} /></Panel>
  if (!d) return null
  const rows = (g: string) => d.settings.filter((x) => x.group === g).map((x) => <SwitchRow key={x.key} label={x.label} help={x.help} on={x.on} />)
  const retail = RETAIL_AT[d.retail_at] ?? RETAIL_AT.none
  return (
    <Panel title="Stock">
      <div className="px-4 pb-3 pt-3">
        <Note>{`How products leave stock when they are sold, and what happens when there is not enough.${d.can_edit ? '' : ' Only an administrator can change them.'}`}</Note>
        <SubHead>How the salon takes stock</SubHead>
        {rows('how')}
        <div className="flex items-center gap-4 border-b border-border py-3">
          <div className="min-w-0 flex-1">
            <b className="block text-sm text-text!">Retail products leave stock</b>
            <small className="block text-xs leading-snug text-text-muted">{retail[1]}</small>
          </div>
          <span className={d.retail_at === 'none' ? GOLD : ON}>{retail[0]}</span>
        </div>
        <div className="flex items-center gap-4 border-b border-border py-3">
          <div className="min-w-0 flex-1">
            <b className="block text-sm text-text!">Salon warehouse</b>
            <small className="block text-xs leading-snug text-text-muted">Where the salon sells from and takes stock. Change it in Admin setup.</small>
          </div>
          <span className={OFF}>{d.warehouse || 'Not set'}</span>
        </div>
        <SubHead>When stock is short</SubHead>
        {rows('short')}
        {d.ecuenta_differs && (
          <p className="mt-2 rounded-lg bg-warning-bg px-3 py-2 text-sm text-warning-fg">
            The stock setup shows "allow negative stock" the other way round from what is used. Switch "Stock can go below zero" here once to put both right.
          </p>
        )}
      </div>
    </Panel>
  )
}

export function SalonSettings() {
  const boot = useSalonBoot()
  const flags = (boot.data?.flags ?? {}) as Record<string, unknown>
  const rights = (boot.data?.rights ?? {}) as Record<string, unknown>
  // Administrator = boot.user.admin (the key API's boot carries it since the backend fix of 22 Dec 2026).
  const isSuper = !!(boot.data?.user.admin)
  const links = MORE_SETUP.filter((l) => (l.superOnly ? isSuper : isSuper || !l.menu || !!rights[l.menu]))
  return (
    <div className="space-y-4">
      {/* Only More setup and App features need boot (rights, switches). Users, Walk-in and Stock read their own answers, so they load together with boot instead of after it. */}
      {boot.isError && (
        <QueryGate q={boot} label="Loading…">
          <span />
        </QueryGate>
      )}
      {boot.isLoading && <SalonSkeleton label="Loading…" />}
      {boot.data && links.length > 0 && (
          <Panel title="More setup">
            <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
              {links.map((l) => (
                <Link key={l.to} to={l.to} className="flex items-center gap-3 rounded-xl border border-border bg-surface p-3.5 hover:border-brand hover:bg-surface-hover">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-surface-alt text-text-muted" aria-hidden="true">
                    <l.icon size={18} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <b className="block text-sm text-text!">{l.title}</b>
                    <small className="block text-xs leading-snug text-text-muted">{l.text}</small>
                  </span>
                  <ChevronRight size={16} className="shrink-0 text-text-muted" />
                </Link>
              ))}
            </div>
          </Panel>
      )}
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <div className="space-y-4">
            {boot.data && (
              <Panel title="App features">
                <div className="px-4 pb-3 pt-3">
                  {!isSuper && <Note>Only the main administrator can change these.</Note>}
                  {APP_FEATURES.map(([label, key, text]) => (
                    <SwitchRow key={key} label={label} help={text} on={!!flags[key]} />
                  ))}
                </div>
              </Panel>
            )}
            <UsersPanel />
            <WalkinPanel />
          </div>
          <div className="space-y-4">
            <StockPanel />
          </div>
        </div>
    </div>
  )
}


