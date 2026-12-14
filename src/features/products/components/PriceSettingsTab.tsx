import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { formatNumber } from '../../../utils/format'
import { usePriceMeta, type PriceMeta, type PriceSettings } from '../productPrices.data'

const fieldCls = 'h-9 w-full rounded-md border border-input-border bg-input-bg px-2 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30 disabled:opacity-60'
const labelCls = 'flex flex-col gap-1 text-xs font-medium text-text-muted'

const SELECTS: [keyof PriceSettings, string, [string, string][]][] = [
  ['round_step', 'Default rounding', [['0', 'None (2 decimals)'], ['0.05', '0.05'], ['0.1', '0.10'], ['1', '1'], ['5', '5'], ['10', '10']]],
  ['round_mode', 'Round', [['nearest', 'To nearest'], ['up', 'Up'], ['down', 'Down']]],
  ['base', 'Prices are entered', [['own', "Each product's own base"], ['HT', 'Excl. tax (HT)'], ['TTC', 'Incl. tax (TTC)']]],
]
const SWITCHES: [keyof PriceSettings, string, string][] = [
  ['block_below_min', 'Block prices below the min price', 'Rows are skipped at apply time instead of only warned in the preview.'],
  ['block_below_cost', 'Block prices below cost', 'Price excl. tax lower than the cost price (or PMP).'],
  ['sync_update', 'Save the product after each price change', 'As the old page did: runs the product update (ZRA item sync, triggers). Turn off only if ZRA is not used.'],
  ['log_history', 'Keep the price list log', 'Writes each change to the Price lists tab (llx_product_price_list), as the old page did.'],
]

// The "Settings" tab: wizard defaults and safety switches, read-only (the server takes a change only from its own web page).
export function PriceSettingsTab() {
  const meta = usePriceMeta()
  if (meta.isLoading) return <p className="text-sm text-text-faint">Loading…</p>
  if (!meta.data) return <p className="text-sm text-danger">{meta.error instanceof Error ? meta.error.message : 'Could not load the settings.'}</p>
  return <SettingsForm meta={meta.data} />
}

function SettingsForm({ meta }: { meta: PriceMeta }) {
  const form = meta.settings

  const entity: [string, string][] = [
    ['Price levels (multiprices)', meta.multiprices ? `On — ${meta.levels.length} level(s)` : 'Off — one selling price'],
    ['Customer prices', meta.customer_prices ? 'On (not changed by bulk update)' : 'Off'],
    ['Dynamic prices', meta.dynamic_prices ? 'On' : 'Off'],
    ['ZRA', meta.zra ? 'On' : 'Off'],
    ['Currency', meta.currency],
    ['Default VAT', `${meta.default_vat}%`],
    ['VAT rates', formatNumber(meta.vat_rates.length)],
  ]

  return (
    <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-2">
      <Card className="!h-auto space-y-3">
        <h3 className="font-semibold text-text!">Wizard defaults</h3>
        <p className="rounded-md border border-brand/30 bg-brand/10 px-3 py-2 text-sm text-text">Shown as saved on the server. Saving them is not available yet: the server refuses the save from this app, and its own save call currently fails with a server error.</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {SELECTS.map(([key, label, options]) => (
            <label key={key} className={labelCls}>
              {label}
              <select value={String(form[key])} disabled className={fieldCls}>
                {options.map(([value, name]) => (
                  <option key={value} value={value}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <label className={labelCls}>
            Rows per apply call
            <input type="number" value={form.batch_size} disabled readOnly className={fieldCls} />
          </label>
        </div>
        <h3 className="pt-2 font-semibold text-text!">Safety</h3>
        {SWITCHES.map(([key, label, note]) => (
          <label key={key} className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={!!Number(form[key])} disabled readOnly className="mt-1" />
            <span>
              <b className="text-text!">{label}</b>
              <span className="block text-xs text-text-muted">{note}</span>
            </span>
          </label>
        ))}
        <div className="flex justify-end">
          <button type="button" disabled className="rounded-md bg-brand px-4 py-1.5 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50">
            Save settings
          </button>
        </div>
      </Card>
      <Card className="!h-auto">
        <h3 className="mb-2 font-semibold text-text!">This entity</h3>
        <table className="w-full text-sm">
          <tbody>
            {entity.map(([label, value]) => (
              <tr key={label} className="border-b border-border last:border-0">
                <td className="py-1.5 pr-3 text-text-muted">{label}</td>
                <td className="py-1.5 text-text!">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  )
}
