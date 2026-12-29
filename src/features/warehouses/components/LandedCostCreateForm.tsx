import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Check, Coins, FileText, List, LoaderCircle, PackageOpen, Pencil, Receipt, Trash2, X } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { shortDay } from '../inventoryList.data'
import {
  LC_METHODS,
  allocateBody,
  groupCosts,
  lcMoney,
  lcPct,
  methodName,
  useLcCurrency,
  useLcInvoice,
  useLcPreview,
  useLcSources,
  useLcTargets,
  useLcWrite,
  type LcCostDraft,
  type LcMethod,
  type LcSource,
  type LcTarget,
} from '../landedCost.data'
import { Kpi, LcInvoiceLink, LcProductCell, LcSourceText } from './LandedCostParts'

const inputCls = 'w-full h-9 px-3 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30'
const BTN = 'inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 text-sm text-text hover:bg-surface-hover disabled:opacity-60'
const TH = 'px-3 py-2 font-medium'

function Card({ title, actions, children }: { title: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h2 className="text-base font-semibold text-text!">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  )
}

function Empty({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-8 text-center text-text-muted">
      {icon}
      <p className="text-sm">{text}</p>
    </div>
  )
}

// The search box with a result list of live picker(): typing searches, arrow keys + Enter or a click chooses.
function Picker<T>({ label, placeholder, none, items, loading, onSearch, render, onPick, autoFocus }: {
  label: string
  placeholder: string
  none: string
  items: T[]
  loading: boolean
  onSearch: (s: string, open: boolean) => void
  render: (t: T) => React.ReactNode
  onPick: (t: T) => void
  autoFocus?: boolean
}) {
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(-1)
  const timer = useRef(0)
  const choose = (t: T | undefined) => {
    if (!t) return
    setOpen(false)
    setText('')
    onPick(t)
  }
  return (
    <div className="relative">
      <input
        type="search"
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-autocomplete="list"
        autoComplete="off"
        autoFocus={autoFocus}
        placeholder={placeholder}
        value={text}
        onFocus={() => {
          setOpen(true)
          onSearch(text.trim(), true)
        }}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        onChange={(e) => {
          setText(e.target.value)
          setAt(-1)
          window.clearTimeout(timer.current)
          const v = e.target.value.trim()
          timer.current = window.setTimeout(() => onSearch(v, true), 250)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setAt((i) => Math.min(items.length - 1, i + 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setAt((i) => Math.max(0, i - 1))
          } else if (e.key === 'Enter') {
            e.preventDefault()
            choose(at < 0 && items.length === 1 ? items[0] : items[at])
          } else if (e.key === 'Escape') setOpen(false)
        }}
        className={inputCls}
      />
      {open && (
        <div role="listbox" aria-label={`${label} results`} className="absolute left-0 right-0 top-full z-30 mt-1 max-h-80 overflow-auto rounded-md border border-border bg-surface shadow-lg">
          {items.length === 0 ? (
            <div className="px-3 py-2 text-sm text-text-muted">{loading ? 'Loading…' : none}</div>
          ) : (
            items.map((t, n) => (
              <div
                key={n}
                role="option"
                aria-selected={n === at}
                onMouseDown={(e) => {
                  e.preventDefault()
                  choose(t)
                }}
                className={`cursor-pointer border-b border-border px-3 py-2 text-sm last:border-0 hover:bg-surface-hover ${n === at ? 'bg-surface-hover' : ''}`}
              >
                {render(t)}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}

interface Cost extends Omit<LcCostDraft, 'amount'> {
  id: number
  amount: string
  ref?: string
  max?: number
}

function SourceDialog({ kind, taken, onPick, onClose }: { kind: 'invoice' | 'expense'; taken: Cost[]; onPick: (s: LcSource) => void; onClose: () => void }) {
  const [search, setSearch] = useState<string | null>(null)
  const { data = [], isFetching } = useLcSources(kind, search ?? '', search !== null)
  const isBill = kind === 'invoice'
  const items = data.filter((x) => !taken.some((c) => c.kind === kind && c.source === x.id))
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="lc-src-t" className="w-full max-w-[620px] rounded-lg border border-border bg-surface shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-border p-4">
          <h2 id="lc-src-t" className="text-base font-semibold text-text!">{isBill ? 'Add vendor bill' : 'Add expense'}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1.5 text-text-faint hover:bg-surface-hover"><X size={16} /></button>
        </div>
        <div className="min-h-[400px] p-4">
          <p className="mb-2 text-xs text-text-muted">
            {isBill ? 'Bills with freight, duty, clearing or other non-goods lines that still have something to allocate.' : 'Lines of validated expense reports that still have something to allocate.'}
          </p>
          <Picker<LcSource>
            label={isBill ? 'Vendor bill' : 'Expense'}
            placeholder="Search ref, vendor, text…"
            none="Nothing left to allocate here"
            items={items}
            loading={isFetching}
            autoFocus
            onSearch={(s) => setSearch(s)}
            render={(s) => (
              <>
                <div className="flex justify-between gap-2">
                  <strong className="text-text">{s.ref}</strong>
                  <span className="text-text">
                    {lcMoney(s.remaining)}
                    {s.used > 0 && <span className="text-xs text-text-muted"> of {lcMoney(s.amount)}</span>}
                  </span>
                </div>
                <div className="text-xs text-text-muted">{`${[s.supplier, s.label].filter(Boolean).join(' · ')} · ${shortDay(s.date)}`}</div>
              </>
            )}
            onPick={(s) => {
              onPick(s)
              onClose()
            }}
          />
        </div>
        <div className="flex justify-end border-t border-border p-4"><button type="button" onClick={onClose} className={BTN}>Close</button></div>
      </div>
    </div>
  )
}

// The live Landed Cost page (expensereport/landedcostbilled.php, fourn/facture/js/landed-cost.js allocatePage, newecuenta
// 29 Dec 2026): 1. Goods invoice (a search among validated vendor invoices with goods), the invoice tiles, Already
// allocated, 2. Costs (Add vendor bill / Add expense / Add amount, each spread by Quantity / Value / Weight) and
// 3. Result per product, worked out by the server (dry run) before "Save landed cost". Reads and the dry run come from
// fourn/facture/fapi/landed_costs.php and landed_cost_options.php; Save and Remove were not run on the live server.
export function LandedCostCreateForm() {
  const confirm = useConfirm()
  const [params, setParams] = useSearchParams()
  const targetId = Number(params.get('purchase_id')) || null
  const [targetSearch, setTargetSearch] = useState<string | null>(null)
  const { data: targets = [], isFetching: targetsLoading } = useLcTargets(targetSearch ?? '', targetSearch !== null)
  const { data: t, error: targetError, isLoading: targetLoading } = useLcInvoice(targetId)
  const write = useLcWrite()
  const [costs, setCosts] = useState<Cost[]>([])
  const nextId = useRef(1)
  const [replace, setReplace] = useState(false)
  const [dialog, setDialog] = useState<'invoice' | 'expense' | null>(null)
  const [notice, setNotice] = useState('')
  const { data: currency = '' } = useLcCurrency()

  // a new invoice starts with no costs
  const [shownTarget, setShownTarget] = useState(targetId)
  if (shownTarget !== targetId) {
    setShownTarget(targetId)
    setCosts([])
    setReplace(false)
  }

  // the dry run follows the typing (0.35 s)
  const ready = !!t && costs.length > 0 && costs.every((c) => Number(c.amount) > 0)
  const bodyNow = useMemo(
    () => (ready && t ? allocateBody(t.invoice.id, costs.map((c) => ({ ...c, amount: Number(c.amount) })), replace) : null),
    [ready, t, costs, replace],
  )
  const [body, setBody] = useState<typeof bodyNow>(null)
  useEffect(() => {
    const id = window.setTimeout(() => setBody(bodyNow), 350)
    return () => window.clearTimeout(id)
  }, [bodyNow])
  const preview = useLcPreview(body)
  const plan = body && bodyNow === body ? preview.data : undefined

  const add = (c: Omit<Cost, 'id' | 'method'>) => setCosts((list) => [...list, { ...c, id: nextId.current++, method: list.length ? list[list.length - 1].method : 'value' }])
  const patch = (id: number, p: Partial<Cost>) => setCosts((list) => list.map((c) => (c.id === id ? { ...c, ...p } : c)))

  const save = async () => {
    if (!t || !bodyNow) return
    if (replace && !(await confirm({ title: 'Replace landed costs', message: `Remove the ${lcMoney(t.landedTotal)} already allocated and save the new costs instead?`, confirmLabel: 'Replace' }))) return
    setNotice('')
    write.mutate(bodyNow, {
      onSuccess: () => {
        setNotice('Landed cost saved')
        setCosts([])
        setReplace(false)
      },
      onError: (e) => setNotice(e instanceof Error ? e.message : 'Could not save.'),
    })
  }
  const drop = async (g: ReturnType<typeof groupCosts>[number]) => {
    if (!t) return
    if (!(await confirm({ title: 'Remove landed cost', message: `Remove "${g.description}" (${lcMoney(g.amount)}) from ${t.invoice.ref}?`, confirmLabel: 'Remove' }))) return
    write.mutate({ action: 'delete', ids: g.ids }, { onSuccess: () => setNotice('Landed cost removed'), onError: (e) => setNotice(e instanceof Error ? e.message : 'Could not remove.') })
  }

  const saved = t ? groupCosts(t.allocations) : []
  // what stays allocated per invoice line, unless it is being replaced
  const before: Record<number, number> = {}
  if (t && !replace) for (const a of t.allocations) before[a.invoiceLineId] = (before[a.invoiceLineId] ?? 0) + a.allottedAmount
  const sums = { goods: 0, before: 0, add: 0 }
  const rows = (t?.goods ?? []).map((l) => {
    const b = before[l.lineId] ?? 0
    const a = plan?.[l.lineId] ?? 0
    const unit = l.totalHt / l.qty
    const real = (l.totalHt + a + b) / l.qty
    sums.goods += l.totalHt
    sums.before += b
    sums.add += a
    return { l, b, a, unit, real }
  })

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-text-muted">Add freight, duty and clearing to the goods they belong to, and see the real unit cost.</p>
        <Link to={ROUTES.landedCostList} className={BTN}><List size={14} /> Landed cost list</Link>
      </div>

      <Card title="1. Goods invoice">
        <div className="space-y-3 p-4">
          <div className="max-w-sm">
            <Picker<LcTarget>
              label="Purchase invoice"
              placeholder="Invoice ref, vendor…"
              none="No validated invoice with goods found"
              items={targets}
              loading={targetsLoading}
              onSearch={(s) => setTargetSearch(s)}
              render={(x) => (
                <>
                  <div className="flex justify-between gap-2"><strong className="text-text">{x.ref}</strong><span className="text-text">{lcMoney(x.goodsTotalHt)}</span></div>
                  <div className="text-xs text-text-muted">{`${x.supplier} · ${shortDay(x.date)}${x.landedTotal ? ` · landed ${lcMoney(x.landedTotal)}` : ''}`}</div>
                </>
              )}
              onPick={(x) => {
                setParams({ purchase_id: String(x.id) }, { replace: true })
              }}
            />
          </div>
          {t && (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <Kpi label="Invoice" value={<LcInvoiceLink i={t.invoice} />} note={[t.invoice.supplier, shortDay(t.invoice.date)].filter(Boolean).join(' · ')} />
              <Kpi label="Goods" value={lcMoney(t.goods.reduce((s, l) => s + l.totalHt, 0))} note={`${t.goods.length} product line(s)${currency ? `, ${currency}` : ''}`} />
              <Kpi label="Landed so far" value={lcMoney(t.landedTotal)} note={`${saved.length} cost(s)`} />
            </div>
          )}
        </div>
      </Card>

      {targetId && targetLoading && <p className="text-sm text-text-muted">Loading…</p>}
      {targetError && <p role="alert" className="text-sm text-danger">{targetError instanceof Error ? targetError.message : 'Could not load the invoice.'}</p>}
      {notice && <p role="status" className="text-sm text-text">{notice}</p>}

      {t && !t.goods.length && (
        <Card title="2. Costs">
          <Empty icon={<PackageOpen size={28} />} text="This invoice has no goods to carry a cost." />
        </Card>
      )}

      {t && t.goods.length > 0 && (
        <>
          {saved.length > 0 && (
            <Card title="Already allocated">
              <table className="w-full text-sm" aria-label="Saved costs">
                <thead className="bg-surface-alt text-left text-text-muted"><tr><th className={TH}>Cost</th><th className={TH}>Source</th><th className={TH}>Method</th><th className={TH}>Date</th><th className={`${TH} text-right`}>Amount</th><th className={TH}><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>
                  {saved.map((g) => (
                    <tr key={g.ids.join('-')} className="border-t border-border">
                      <td className="px-3 py-2">{g.description}</td>
                      <td className="px-3 py-2"><LcSourceText s={g.source} /></td>
                      <td className="px-3 py-2">{methodName(g.method)}</td>
                      <td className="whitespace-nowrap px-3 py-2">{shortDay(g.date)}{g.by && <div className="text-xs text-text-muted">{g.by}</div>}</td>
                      <td className="px-3 py-2 text-right">{lcMoney(g.amount)}</td>
                      <td className="px-3 py-2 text-right">
                        {t.canWrite && (
                          <button type="button" aria-label={`Remove ${g.description}`} onClick={() => void drop(g)} className="inline-flex h-8 items-center rounded-md border border-danger/40 px-3 text-danger hover:bg-danger/10"><Trash2 size={14} /></button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}

          {!t.canWrite ? (
            <p className="text-sm text-text-muted">You can look at landed costs but not change them.</p>
          ) : (
            <>
              <Card
                title="2. Costs"
                actions={
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => setDialog('invoice')} className={BTN}><FileText size={14} /> Add vendor bill</button>
                    <button type="button" onClick={() => setDialog('expense')} className={BTN}><Receipt size={14} /> Add expense</button>
                    <button type="button" onClick={() => add({ kind: 'manual', description: '', amount: '' })} className={BTN}><Pencil size={14} /> Add amount</button>
                  </div>
                }
              >
                {costs.length === 0 ? (
                  <Empty icon={<Coins size={28} />} text="Add the bills, expenses or amounts to spread over these goods." />
                ) : (
                  <table className="w-full text-sm" aria-label="Costs to add">
                    <thead className="bg-surface-alt text-left text-text-muted"><tr><th className={TH}>Cost</th><th className={TH}>Source</th><th className={TH}>Spread by</th><th className={`${TH} text-right`}>{`Amount${currency ? ` (${currency})` : ''}`}</th><th className={TH}><span className="sr-only">Remove</span></th></tr></thead>
                    <tbody>
                      {costs.map((c, n) => (
                        <tr key={c.id} className="border-t border-border">
                          <td className="px-3 py-2"><input value={c.description} onChange={(e) => patch(c.id, { description: e.target.value })} maxLength={200} aria-label={`Description of cost ${n + 1}`} placeholder="e.g. Sea freight" className={inputCls} autoFocus={c.kind === 'manual'} /></td>
                          <td className="whitespace-nowrap px-3 py-2">{c.kind === 'manual' ? <span className="text-text-muted">Typed amount</span> : c.ref}</td>
                          <td className="px-3 py-2">
                            <select value={c.method} onChange={(e) => patch(c.id, { method: e.target.value as LcMethod })} aria-label={`Spread cost ${n + 1} by`} className={inputCls}>
                              {(Object.keys(LC_METHODS) as LcMethod[]).map((m) => <option key={m} value={m}>{LC_METHODS[m]}</option>)}
                            </select>
                          </td>
                          <td className="px-3 py-2 text-right">
                            <input type="number" min={0.01} step={0.01} max={c.max} value={c.amount} onChange={(e) => patch(c.id, { amount: e.target.value })} aria-label={`Amount of cost ${n + 1}`} className={`${inputCls} text-right`} autoFocus={c.kind !== 'manual'} />
                            {c.max ? <div className="text-xs text-text-muted">{`${lcMoney(c.max)} left`}</div> : null}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <button type="button" aria-label={`Remove cost ${n + 1}`} onClick={() => setCosts((list) => list.filter((x) => x.id !== c.id))} className="inline-flex h-8 items-center rounded-md border border-danger/40 px-3 text-danger hover:bg-danger/10"><X size={14} /></button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Card>

              <Card title="3. Result per product">
                <div aria-live="polite">
                  {preview.error && body && <p role="alert" className="px-4 pt-3 text-sm text-danger">{preview.error instanceof Error ? preview.error.message : 'The result could not be worked out.'}</p>}
                  <table className="w-full text-sm" aria-label="Cost per product">
                    <thead className="bg-surface-alt text-left text-text-muted">
                      <tr><th className={TH}>Product</th><th className={`${TH} text-right`}>Qty</th><th className={`${TH} text-right`}>Purchase unit cost</th><th className={`${TH} text-right`}>Landed already</th><th className={`${TH} text-right`}>Added now</th><th className={`${TH} text-right`}>Real unit cost</th><th className={`${TH} text-right`}>Uplift</th></tr>
                    </thead>
                    <tbody>
                      {rows.map(({ l, b, a, unit, real }) => (
                        <tr key={l.lineId} className="border-t border-border">
                          <td className="px-3 py-2"><LcProductCell p={l.product} /></td>
                          <td className="px-3 py-2 text-right">{l.qty.toLocaleString('en-US')}</td>
                          <td className="px-3 py-2 text-right">{lcMoney(unit, 4)}</td>
                          <td className="px-3 py-2 text-right">{lcMoney(b)}</td>
                          <td className="px-3 py-2 text-right">{lcMoney(a)}</td>
                          <td className="px-3 py-2 text-right font-semibold">{lcMoney(real, 4)}</td>
                          <td className="px-3 py-2 text-right">{lcPct(unit > 0 ? Math.round((real / unit - 1) * 10000) / 100 : null)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-border font-medium">
                        <th scope="row" colSpan={3} className="px-3 py-2 text-left">{`Total (goods ${lcMoney(sums.goods)})`}</th>
                        <td className="px-3 py-2 text-right">{lcMoney(sums.before)}</td>
                        <td className="px-3 py-2 text-right font-semibold">{lcMoney(sums.add)}</td>
                        <td />
                        <td className="px-3 py-2 text-right">{lcPct(sums.goods > 0 ? Math.round(((sums.before + sums.add) / sums.goods) * 10000) / 100 : null)}</td>
                      </tr>
                    </tfoot>
                  </table>
                  <div className="flex flex-wrap items-center justify-between gap-2 p-4">
                    <div className="text-xs text-text-muted">
                      {t.allocations.length > 0 && (
                        <label className="block">
                          <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} /> Replace the costs already allocated
                        </label>
                      )}
                      Stock value and average cost are not changed by a landed cost.
                    </div>
                    <button type="button" disabled={!plan || write.isPending} onClick={() => void save()} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand px-4 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60">
                      {write.isPending ? <LoaderCircle size={14} className="animate-spin" /> : <Check size={14} />} Save landed cost
                    </button>
                  </div>
                </div>
              </Card>
            </>
          )}
        </>
      )}

      {dialog && (
        <SourceDialog
          kind={dialog}
          taken={costs}
          onClose={() => setDialog(null)}
          onPick={(s) => add({ kind: s.kind, source: s.id, ref: s.ref, max: s.remaining, amount: String(s.remaining), description: [s.label || (s.kind === 'invoice' ? 'Vendor bill' : 'Expense'), s.ref].join(' — ') })}
        />
      )}
    </div>
  )
}
