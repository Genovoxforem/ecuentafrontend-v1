import { useState } from 'react'
import { Clock, Globe, Search, X } from 'lucide-react'
import { useSalonQuery } from '../salon.queries'
import { Empty, Panel, SALON_INPUT, ScreenHead, money } from './SalonUi'

// Salon & Spa > Services (classic #/services, "Service menu"): the salon's services grouped by category with a category filter and a search, from action=menu.
// Read-only here: New service, Categories, View, Salon details and Edit are not wired yet.
interface Service {
  id: number
  product_id: number
  label: string
  category_id?: number | null
  active: boolean
  online_bookable: boolean
  duration_minutes: number
  processing_minutes?: number
  price: number
  price_override?: number | null
  catalog_price?: number
  staff_prices: unknown[]
  addons: unknown[]
}
interface Category {
  id: number
  name: string
  color: string
  service_count: number
}
interface Menu {
  categories: Category[]
  services: Service[]
  currency: string
}

const mins = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m}m`)
const TAG = 'inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs text-text-muted'

export function SalonServices() {
  const q = useSalonQuery<Menu>('menu')
  const [filter, setFilter] = useState('')
  const [text, setText] = useState('')
  const d = q.data ?? { categories: [], services: [], currency: '' }
  const needle = text.trim().toLowerCase()
  const shown = d.services.filter((s) => (!needle || (s.label || '').toLowerCase().includes(needle)) && (filter === '' || (filter === 'none' ? !s.category_id : String(s.category_id) === filter)))
  const used = d.categories.filter((c) => d.services.some((s) => s.category_id === c.id))
  const uncategorised = d.services.filter((s) => !s.category_id).length
  const groups = [...used.map((c) => ({ cat: c as Category | null, items: shown.filter((s) => s.category_id === c.id) })), { cat: null, items: shown.filter((s) => !s.category_id) }].filter((g) => g.items.length)
  const active = d.services.filter((s) => s.active).length
  const online = d.services.filter((s) => s.active && s.online_bookable).length
  const chip = (on: boolean) => `inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${on ? 'border-brand bg-brand/10 text-brand' : 'border-border text-text-muted hover:bg-surface-hover'}`

  return (
    <div className="space-y-4">
      <ScreenHead title="Service menu" sub={`${d.services.length} services · ${active} active · ${online} bookable online`} />
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative w-72">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
          <input type="search" placeholder="Search services…" aria-label="Search services" value={text} onChange={(e) => setText(e.target.value)} className={`${SALON_INPUT} w-full pl-9`} />
        </label>
        <div role="group" aria-label="Filter by category" className="flex flex-wrap gap-2">
          <button type="button" className={chip(filter === '')} aria-pressed={filter === ''} onClick={() => setFilter('')}>
            All <span className="text-text-faint">{d.services.length}</span>
          </button>
          {used.map((c) => (
            <button key={c.id} type="button" className={chip(filter === String(c.id))} aria-pressed={filter === String(c.id)} onClick={() => setFilter(String(c.id))}>
              <i className="h-2 w-2 rounded-full" style={{ background: c.color }} aria-hidden="true" />
              {c.name} <span className="text-text-faint">{c.service_count}</span>
            </button>
          ))}
          {uncategorised > 0 && (
            <button type="button" className={chip(filter === 'none')} aria-pressed={filter === 'none'} onClick={() => setFilter('none')}>
              Uncategorised <span className="text-text-faint">{uncategorised}</span>
            </button>
          )}
        </div>
      </div>

      {q.isError ? (
        <Panel>
          <Empty big="Couldn't load the services" text={q.error instanceof Error ? q.error.message : 'Unknown error.'} />
        </Panel>
      ) : q.isLoading ? (
        <Panel>
          <Empty big="Loading services…" />
        </Panel>
      ) : !d.services.length ? (
        <Panel>
          <Empty big="No services yet" text="Services created in Ecuenta appear here automatically." />
        </Panel>
      ) : !groups.length ? (
        <Panel>
          <Empty big={`No services match${text ? ` “${text}”` : ''}.`} />
          <p className="-mt-6 pb-6 text-center">
            <button
              type="button"
              className="text-sm text-brand hover:underline"
              onClick={() => {
                setText('')
                setFilter('')
              }}
            >
              Clear filters
            </button>
          </p>
        </Panel>
      ) : (
        groups.map((g) => (
          <section key={g.cat?.id ?? 'none'} className="overflow-hidden rounded-2xl border border-border bg-surface">
            <header className="flex items-center gap-2 border-b border-border bg-surface-alt px-4 py-3">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: g.cat?.color ?? '#c9c2b6' }} aria-hidden="true" />
              <h3 className="text-sm font-bold text-text!">{g.cat?.name ?? 'Uncategorised'}</h3>
              <span className="ml-auto text-xs text-text-muted">
                {g.items.length} service{g.items.length === 1 ? '' : 's'}
              </span>
            </header>
            <table className="w-full text-sm">
              <thead className="sr-only">
                <tr>
                  <th>Service</th>
                  <th>Duration</th>
                  <th>Price ({d.currency || 'K'})</th>
                </tr>
              </thead>
              <tbody>
                {g.items.map((s) => (
                  <tr key={s.id} className={`border-b border-border last:border-0 ${s.active ? '' : 'opacity-60'}`}>
                    <td className="px-4 py-3 align-top">
                      <b className="text-text!">{s.label}</b>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {!s.active ? (
                          <span className={TAG}>
                            <X size={11} /> Hidden
                          </span>
                        ) : !s.online_bookable ? (
                          <span className={TAG}>
                            <Globe size={11} /> Not online
                          </span>
                        ) : null}
                        {s.staff_prices.length > 0 && (
                          <span className={TAG}>
                            {s.staff_prices.length} stylist price{s.staff_prices.length === 1 ? '' : 's'}
                          </span>
                        )}
                        {s.addons.length > 0 && (
                          <span className={TAG}>
                            +{s.addons.length} add-on{s.addons.length === 1 ? '' : 's'}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="w-32 whitespace-nowrap px-4 py-3 align-top text-text-muted">
                      <Clock size={13} className="mr-1 inline" />
                      {mins(s.duration_minutes)}
                      {s.processing_minutes ? <span> +{mins(s.processing_minutes)}</span> : null}
                    </td>
                    <td className="w-32 whitespace-nowrap px-4 py-3 text-right align-top tabular-nums">
                      {s.price_override != null && <span className="mr-2 text-text-muted line-through">{money(s.catalog_price)}</span>}
                      <b>{money(s.price)}</b>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))
      )}
    </div>
  )
}
