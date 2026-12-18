import { useState } from 'react'
import { ListKpiCard, ListKpiRow } from '../../../shared/components/ListKpiCard'
import { Box, Empty } from '../../../shared/components/dashboard/PanelKit'
import { useCreateAccessory, useJobCardAccessories } from '../jobCard.queries'
import { JobCardTabs } from './JobCardTabs'

// The live #recurring tab. Its templates come from fichinter/app/api/app_recurring.php, which takes the browser session only.
export function JobCardRecurring() {
  return (
    <div className="space-y-4">
      <JobCardTabs view="recurring" />
      <ListKpiRow count={4}>
        <ListKpiCard label="Templates" value="—" caption="not available" />
        <ListKpiCard label="Schedules" value="—" caption="with a frequency" />
        <ListKpiCard label="Due now" value="—" caption="not available" />
        <ListKpiCard label="Job cards generated" value="—" caption="not available" />
      </ListKpiRow>
      <Box title="Recurring templates">
        <Empty>Not available: the server has no JSON API for recurring job card templates that the app can call.</Empty>
      </Box>
    </div>
  )
}

// The rows of the live "Module options" box; no JSON API sends them.
const OPTIONS = ['Numbering module', 'Default PDF model', 'Lines without duration', 'Validation without lines', 'Header extra fields', 'Line extra fields', 'Technicians (employees)']

// The live #settings tab: the accessories catalogue (fichinter/fapi/accessories.php) and the module options.
export function JobCardSettings() {
  const { data: accessories = [], isLoading, isError } = useJobCardAccessories()
  const create = useCreateAccessory()
  const [label, setLabel] = useState('')
  const [message, setMessage] = useState('')

  function add(e: React.FormEvent) {
    e.preventDefault()
    if (!label.trim()) return setMessage('Enter a name.')
    setMessage('')
    create.mutate(label.trim(), {
      onSuccess: () => {
        setLabel('')
        setMessage('Accessory added')
      },
      onError: (err) => setMessage(err instanceof Error ? err.message : 'Failed to add accessory.'),
    })
  }

  return (
    <div className="space-y-4">
      <JobCardTabs view="settings" />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Box title="Accessories catalogue">
          <p className="mb-3 text-sm text-text-muted">Items ticked on a job card when the machine / vehicle is received.</p>
          {isError ? (
            <p className="text-sm text-danger">Couldn't load the accessories list.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {accessories.map((a) => (
                <span key={a.id} className="rounded-full bg-info-bg px-2.5 py-0.5 text-xs font-medium text-info-fg">
                  {a.label}
                </span>
              ))}
              {!accessories.length && <Empty>{isLoading ? 'Loading…' : 'None yet.'}</Empty>}
            </div>
          )}
          <form onSubmit={add} className="mt-3 flex flex-wrap items-center gap-2">
            <input aria-label="New accessory" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={200} placeholder="New accessory / gadget name" className="w-72 rounded-md border border-input-border bg-input-bg px-3 py-1.5 text-sm text-text" />
            <button type="submit" disabled={create.isPending} className="rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60">
              + Add
            </button>
            {message && <span className="text-sm text-text-muted">{message}</span>}
          </form>
        </Box>
        <Box title="Module options">
          <table className="w-full text-sm">
            <tbody>
              {OPTIONS.map((o) => (
                <tr key={o} className="border-b border-border last:border-0">
                  <td className="py-1.5 text-text-muted">{o}</td>
                  <td className="py-1.5 text-text-faint">Not available</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Box>
      </div>
    </div>
  )
}
