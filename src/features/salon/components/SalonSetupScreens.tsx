import { useState } from 'react'
import { Download, Search } from 'lucide-react'
import { useSalonBoot, useSalonQuery, type SalonInventoryItem } from '../salon.queries'
import { Empty, Panel, QueryGate, SALON_BTN, SALON_INPUT, TD, TDR, TH, THR, downloadCsv, money, qtyFmt } from './SalonUi'

// The read views of the Salon & Spa Setup and catalogue screens (classic #/staff, #/resources, #/terminals, #/settings, #/stock, #/packages). Each reads the
// action the classic screen reads, with its columns and wording. The forms that add or change records (add team member, add resource, approve terminal,
// switch a flag, set a stock alert, new package and sessions) are not wired yet.
const BADGE = 'inline-block rounded-full px-2 py-0.5 text-xs font-medium'
const ON = `${BADGE} bg-success-bg text-success-fg`
const OFF = `${BADGE} bg-surface-hover text-text-muted`
const GOLD = `${BADGE} bg-warning-bg text-warning-fg`

function Table({ head, children, empty, isEmpty }: { head: Array<[string, boolean?]>; children: React.ReactNode; empty: string; isEmpty: boolean }) {
  if (isEmpty) return <Empty big={empty} />
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-border bg-surface-alt">
          {head.map(([h, right]) => (
            <th key={h} className={right ? THR : TH}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  )
}

// ---- Team (staffList) -----------------------------------------------------------------------------------------------------------------------------------
interface StaffRow {
  id: number
  name: string
  color: string
  user_id: number
  user_name?: string | null
  user_login?: string | null
  user_active?: boolean
  bookable: boolean
  active: boolean
}
export function SalonTeam() {
  const q = useSalonQuery<{ staff: StaffRow[] }>('staffList')
  const rows = q.data?.staff ?? []
  return (
    <QueryGate q={q} label="Loading…">
      <Panel title="Team">
        <Table head={[['Name'], ['Ecuenta user'], ['Bookable'], ['Status']]} isEmpty={!rows.length} empty="No team members yet.">
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-border last:border-0">
              <td className={TD}>
                <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: r.color }} />
                <b>{r.name}</b>
              </td>
              <td className={TD}>
                {r.user_name || r.user_login || `#${r.user_id}`}
                {r.user_login && (
                  <div className="text-xs text-text-muted">
                    {r.user_login}
                    {r.user_active === false ? ' · user disabled' : ''}
                  </div>
                )}
              </td>
              <td className={TD}>{r.bookable ? 'Yes' : 'No'}</td>
              <td className={TD}>{r.active ? <span className={ON}>Active</span> : <span className={OFF}>Off</span>}</td>
            </tr>
          ))}
        </Table>
      </Panel>
    </QueryGate>
  )
}

// ---- Resources (resourceList) ---------------------------------------------------------------------------------------------------------------------------
export function SalonResources() {
  const q = useSalonQuery<{ resources: Array<{ id: number; label: string; kind: string; cleaning_minutes: number; active: boolean }> }>('resourceList')
  const rows = q.data?.resources ?? []
  return (
    <QueryGate q={q} label="Loading…">
      <Panel title="Resources">
        <Table head={[['Label'], ['Kind'], ['Cleaning'], ['Status']]} isEmpty={!rows.length} empty="No resources yet.">
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-border last:border-0">
              <td className={TD}>
                <b>{r.label}</b>
              </td>
              <td className={TD}>
                <span className={GOLD}>{r.kind}</span>
              </td>
              <td className={`${TD} text-text-muted`}>{r.cleaning_minutes}m</td>
              <td className={TD}>{r.active ? <span className={ON}>Active</span> : <span className={OFF}>Off</span>}</td>
            </tr>
          ))}
        </Table>
      </Panel>
    </QueryGate>
  )
}

// ---- Terminals (terminals) ------------------------------------------------------------------------------------------------------------------------------
export function SalonTerminals() {
  const q = useSalonQuery<{ terminals: Array<{ id: number; label: string; kind: string; approved: boolean }> }>('terminals')
  const rows = q.data?.terminals ?? []
  return (
    <QueryGate q={q} label="Loading…">
      <Panel title="Terminals">
        <Table head={[['Label'], ['Kind'], ['Approved']]} isEmpty={!rows.length} empty="No terminals registered yet.">
          {rows.map((t) => (
            <tr key={t.id} className="border-b border-border last:border-0">
              <td className={TD}>
                <b>{t.label}</b>
              </td>
              <td className={TD}>
                <span className={GOLD}>{t.kind}</span>
              </td>
              <td className={TD}>{t.approved ? <span className={ON}>Yes</span> : <span className={OFF}>No</span>}</td>
            </tr>
          ))}
        </Table>
      </Panel>
    </QueryGate>
  )
}

// ---- Settings (the switches of boot.flags) --------------------------------------------------------------------------------------------------------------
const FLAG_ROWS: Array<[string, string, string]> = [
  ['Finance writes', 'finance_writes', 'Checkout creates Ecuenta invoices (ZRA) and posts payments to the bank.'],
  ['Stock consumption', 'stock_consumption', 'Retail sales and service recipes reduce stock.'],
  ['Public booking', 'public_booking', 'Clients can book online from the public booking page.'],
]
export function SalonSettings() {
  const boot = useSalonBoot()
  const flags = (boot.data?.flags ?? {}) as Record<string, unknown>
  const isSuper = !!boot.data?.user.admin
  return (
    <QueryGate q={boot} label="Loading…">
      <Panel title="Settings">
        <div className="p-4">
          {!isSuper && <p className="mb-3 rounded-lg bg-surface-alt px-3 py-2 text-sm text-text-muted">Only the superadmin can change these switches.</p>}
          <table className="w-full text-sm">
            <tbody>
              {FLAG_ROWS.map(([label, key, text]) => (
                <tr key={key} className="border-b border-border last:border-0">
                  <td className={TD}>
                    <b>{label}</b>
                    <div className="text-xs text-text-muted">{text}</div>
                  </td>
                  <td className={`${TD} whitespace-nowrap text-right`}>{flags[key] ? <span className={ON}>ON</span> : <span className={OFF}>OFF</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </QueryGate>
  )
}

// ---- Stock (inventory) ----------------------------------------------------------------------------------------------------------------------------------
type StockItem = SalonInventoryItem & { id: number; ref?: string | null; role?: string; price?: number }
const stateOf = (i: StockItem) => (Number(i.stock) <= 0 ? 'out' : i.low ? 'low' : 'ok')
const noAlert = (i: StockItem) => i.type === 'product' && !((i.alert ?? 0) > 0)
export function SalonStock() {
  const q = useSalonQuery<{ items: StockItem[]; low_count: number; total_count: number }>('inventory')
  const [text, setText] = useState('')
  const [show, setShow] = useState('all')
  const items = q.data?.items ?? []
  const counts: Record<string, number> = { all: items.length, low: items.filter((i) => stateOf(i) === 'low').length, out: items.filter((i) => stateOf(i) === 'out').length, noalert: items.filter(noAlert).length }
  const shown = items.filter((i) => (!text || `${i.label} ${i.ref ?? ''}`.toLowerCase().includes(text.toLowerCase())) && (show === 'all' || (show === 'noalert' ? noAlert(i) : stateOf(i) === show)))
  const kpis: Array<[string, number, string]> = [
    ['Items tracked', counts.all, ''],
    ['Low stock', counts.low, counts.low ? 'text-warning-fg' : ''],
    ['Out / below zero', counts.out, counts.out ? 'text-danger-fg' : ''],
    ['No alert level', counts.noalert, counts.noalert ? 'text-warning-fg' : ''],
  ]
  const FILTERS: Array<[string, string]> = [['all', 'All'], ['low', 'Low'], ['out', 'Out / below zero'], ['noalert', 'No alert set']]
  const tag = (i: StockItem) => {
    const s = stateOf(i)
    return s === 'out' ? <span className={`${BADGE} bg-danger-bg text-danger-fg`}>{Number(i.stock) < 0 ? 'Below zero' : 'Out of stock'}</span> : s === 'low' ? <span className={GOLD}>Low</span> : <span className={ON}>OK</span>
  }
  return (
    <QueryGate q={q} label="Loading…">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-3" role="list">
          {kpis.map(([l, v, t]) => (
            <div key={l} role="listitem" className="min-w-36 flex-1 rounded-xl border border-border bg-surface px-4 py-3">
              <div className={`text-2xl font-bold ${t || 'text-text!'}`}>{v}</div>
              <div className="text-xs font-semibold text-text-muted">{l}</div>
            </div>
          ))}
        </div>
        <Panel
          title="Inventory & stock levels"
          action={
            <button
              type="button"
              className={SALON_BTN}
              disabled={!items.length}
              onClick={() => downloadCsv('salon-inventory.csv', ['Ref', 'Product', 'Type', 'Stock', 'Alert', 'Status', 'Price'], items.map((i) => [i.ref, i.label, i.role, qtyFmt(i.stock), i.alert, stateOf(i), i.price]))}
            >
              <Download size={14} /> CSV
            </button>
          }
        >
          <div className="flex flex-wrap items-center gap-3 border-b border-border p-4">
            <label className="relative w-72">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
              <input type="search" placeholder="Search product or code…" aria-label="Search products" value={text} onChange={(e) => setText(e.target.value)} className={`${SALON_INPUT} w-full pl-9`} />
            </label>
            <div className="inline-flex overflow-hidden rounded-lg border border-border" role="group" aria-label="Show">
              {FILTERS.map(([k, l]) => (
                <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)} className={`px-3 py-2 text-sm font-medium ${show === k ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`}>
                  {l}
                  {k !== 'all' && counts[k] ? <span className="ml-1.5 text-xs opacity-75">{counts[k]}</span> : null}
                </button>
              ))}
            </div>
          </div>
          <Table head={[['Product'], ['Type'], ['In stock', true], ['Alert at', true], ['Status']]} isEmpty={!shown.length} empty={items.length ? 'Nothing matches.' : 'No salon retail products or recipe items yet.'}>
            {shown.map((i) => (
              <tr key={i.id} className="border-b border-border last:border-0">
                <td className={TD}>
                  <b>{i.label}</b>
                  {i.ref && <div className="text-xs text-text-muted">{i.ref}</div>}
                </td>
                <td className={`${TD} text-text-muted`}>{i.role === 'retail' ? 'Retail' : i.role === 'component' || i.role === 'consumable' ? 'Used in services' : i.role}</td>
                <td className={TDR}>{qtyFmt(i.stock)}</td>
                <td className={TDR}>{(i.alert ?? 0) > 0 ? qtyFmt(i.alert) : <span className="text-text-faint">not set</span>}</td>
                <td className={TD}>{tag(i)}</td>
              </tr>
            ))}
          </Table>
          <p className="px-4 py-3 text-xs text-text-muted">Levels come live from Ecuenta&apos;s products. An item turns <b>Low</b> at its alert level, and the Dashboard warns you.</p>
        </Panel>
      </div>
    </QueryGate>
  )
}

// ---- Packages (packageList) -----------------------------------------------------------------------------------------------------------------------------
interface Pkg {
  id: number
  name: string
  price: number
  validity_days: number
  product_id?: number | null
  items: Array<{ id: number; label?: string | null; service_id: number; qty: number }>
}
export function SalonPackages() {
  const q = useSalonQuery<{ packages: Pkg[] }>('packageList')
  const pkgs = q.data?.packages ?? []
  return (
    <QueryGate q={q} label="Loading…">
      <div className="space-y-4">
        {pkgs.length === 0 && (
          <Panel title="Packages">
            <Empty big="No packages yet." />
          </Panel>
        )}
        {pkgs.map((p) => (
          <Panel key={p.id} title={`${p.name} · ${money(p.price)} · ${p.validity_days}d`} action={p.product_id ? <span className={ON}>Invoice product set</span> : <span className={GOLD}>No invoice product</span>}>
            <Table head={[['Service'], ['Sessions']]} isEmpty={!p.items.length} empty="No sessions yet.">
              {p.items.map((it) => (
                <tr key={it.id} className="border-b border-border last:border-0">
                  <td className={TD}>{it.label || `#${it.service_id}`}</td>
                  <td className={`${TD} text-text-muted`}>{it.qty}</td>
                </tr>
              ))}
            </Table>
          </Panel>
        ))}
      </div>
    </QueryGate>
  )
}
