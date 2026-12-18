import { useState } from 'react'
import { inputClasses } from '../../../shared/components/forms/FormField'
import { TICKET_COLUMN_CHOICES, useTicketPrefs, type TicketPrefs } from '../ticketPrefs'
import { useTicketConfig } from '../ticketOverview.data'
import { Box, Empty } from './TicketCharts'
import { TicketTabs } from './TicketTabs'

const Badge = ({ on, text }: { on: boolean; text?: string }) => (
  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${on ? 'bg-success-bg text-success-fg' : 'bg-surface-alt text-text-muted'}`}>{text ?? (on ? 'On' : 'Off')}</span>
)

const SHORTCUTS = ['Ticket module setup', 'Public interface', 'Extra fields', 'Ticket types', 'Severities', 'Categories']

// The live #settings tab: the personal preferences it keeps in the browser, and the module's settings (core/fapi/constants.php).
export function TicketSettings() {
  const { prefs, save, reset } = useTicketPrefs()
  const [draft, setDraft] = useState<TicketPrefs>(prefs)
  const [saved, setSaved] = useState('')
  const config = useTicketConfig()
  const set = <K extends keyof TicketPrefs>(key: K, value: TicketPrefs[K]) => {
    setSaved('')
    setDraft((d) => ({ ...d, [key]: value }))
  }

  const select = (label: string, value: string, onChange: (v: string) => void, options: Array<[string, string]>) => (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-text-muted">{label}</span>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={inputClasses}>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
  )

  const c = config.data
  const rows: Array<[string, React.ReactNode]> = c
    ? [
        ['Auto mark as read when created from back office', <Badge key="a" on={c.autoRead} />],
        ['Auto-assign the creator', <Badge key="b" on={c.autoAssign > 0} text={c.autoAssign === 2 ? 'Always' : c.autoAssign ? 'When nobody is assigned' : 'Off'} />],
        ['Show "On hold" status', <Badge key="c" on={c.onHold} />],
        ['Users only see tickets assigned to them', <Badge key="d" on={c.assignedOnly} />],
        ['Link contract with hard link', <Badge key="e" on={c.contractHardLink} />],
        ['Public interface', <Badge key="f" on={c.publicInterface} />],
        ['Document upload', <Badge key="g" on={c.uploadKb > 0} text={c.uploadKb ? `${c.uploadKb.toLocaleString('en-US')} KB` : 'Off'} />],
        ['SLA threshold (TICKET_APP_SLA_HOURS)', <b key="h">{c.sla.hours} h</b>],
        ['Unread alert (TICKET_APP_SLA_READ_HOURS)', <b key="i">{c.sla.readHours} h</b>],
      ]
    : []

  return (
    <div className="space-y-4">
      <TicketTabs view="settings" />
      {/* Both columns are as tall as the taller one, so their last cards end level. */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Box title="My preferences (saved in this browser)">
          <form
            className="flex flex-1 flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              save({ ...draft, cols: draft.cols.length ? draft.cols : prefs.cols })
              setSaved('Preferences saved')
            }}
          >
            {select('Open on', draft.landing, (v) => set('landing', v as TicketPrefs['landing']), [
              ['dashboard', 'Dashboard'],
              ['list', 'Open tickets'],
              ['mine', 'My tickets'],
              ['all', 'All tickets'],
            ])}
            {select('Rows per page', String(draft.limit), (v) => set('limit', Number(v)), [10, 25, 50, 100, 200].map((n): [string, string] => [String(n), String(n)]))}
            {select('Auto-refresh lists and dashboard', String(draft.refresh), (v) => set('refresh', Number(v)), [
              ['0', 'Off'],
              ['30', 'Every 30 s'],
              ['60', 'Every minute'],
              ['300', 'Every 5 minutes'],
            ])}
            <label className="flex items-center gap-2 text-sm text-text">
              <input type="checkbox" checked={draft.compact} onChange={(e) => set('compact', e.target.checked)} /> Compact density
            </label>
            <fieldset>
              <legend className="mb-1 text-xs font-medium text-text-muted">List columns</legend>
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {TICKET_COLUMN_CHOICES.map((col) => (
                  <label key={col.key} title={col.ready ? undefined : 'Not available yet: the ticket list does not send it'} className={`flex items-center gap-1.5 text-sm text-text ${col.ready ? '' : 'cursor-not-allowed opacity-50'}`}>
                    <input
                      type="checkbox"
                      disabled={!col.ready}
                      checked={col.ready && draft.cols.includes(col.key)}
                      onChange={(e) => set('cols', e.target.checked ? [...draft.cols, col.key] : draft.cols.filter((k) => k !== col.key))}
                    />
                    {col.label}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="mt-auto flex items-center justify-end gap-2">
              {saved && (
                <span role="status" className="mr-auto text-sm text-success-fg">
                  {saved}
                </span>
              )}
              <button
                type="button"
                className="rounded-md border border-border px-4 py-1.5 text-sm font-medium text-text hover:bg-surface-hover"
                onClick={() => {
                  reset()
                  setDraft({ ...prefs, landing: 'dashboard', limit: 25, refresh: 0, compact: false, cols: ['ref', 'subject', 'type', 'thirdparty', 'assigned', 'datec', 'age', 'status'] })
                  setSaved('Preferences reset')
                }}
              >
                Reset
              </button>
              <button type="submit" className="rounded-md bg-brand px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-hover">
                Save preferences
              </button>
            </div>
          </form>
        </Box>
        <div className="flex flex-col gap-4">
          <Box title="Module configuration">
            {config.isLoading && <Empty>Loading…</Empty>}
            {config.isError && <Empty>{config.error instanceof Error ? config.error.message : 'Could not load the module configuration.'}</Empty>}
            {rows.length > 0 && (
              <table className="w-full text-sm">
                <tbody>
                  {rows.map(([label, value]) => (
                    <tr key={label} className="border-b border-border last:border-b-0">
                      <td className="py-1.5 pr-3 text-text">{label}</td>
                      <td className="py-1.5 text-right">{value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Box>
          <Box title="Setup shortcuts" className="flex-1">
            <div className="flex flex-wrap gap-2">
              {SHORTCUTS.map((label) => (
                <button key={label} type="button" disabled title="This page is not available in the new interface yet" className="cursor-not-allowed rounded-md border border-border px-3 py-1.5 text-sm text-text opacity-50">
                  {label}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-text-muted">SLA thresholds are global constants (Setup › Other setup): TICKET_APP_SLA_HOURS (default 72) and TICKET_APP_SLA_READ_HOURS (default 24).</p>
          </Box>
        </div>
      </div>
    </div>
  )
}
