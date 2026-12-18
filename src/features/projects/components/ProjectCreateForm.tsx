import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../../api/fapiEnvelope'
import { Box } from '../../../shared/components/dashboard/PanelKit'
import { Field, inputClasses } from '../../../shared/components/forms/FormField'
import { SearchableSelect } from '../../../shared/components/forms/SearchableSelect'
import { useGeneralSettings } from '../../settings/settings.queries'
import { ROUTES } from '../../../routes'
import { ProjectTabs } from './ProjectTabs'

interface FormOptions {
  third_parties?: Array<{ id: number; name: string }>
  opportunity_statuses?: Array<{ id: number; label: string }>
  categories?: Array<{ id: number; label: string }>
  visibility?: Array<{ value: number; label: string }>
}

// The live "New project" (#create): one page, on the option lists of projet/fapi/projects.php?action=form_options. No JSON API creates or
// updates a project, so the button stays disabled and says why.
export function ProjectCreateForm({ projectId: projectIdProp }: { projectId?: number } = {}) {
  const { id: idParam } = useParams<{ id: string }>()
  const isEdit = Boolean(projectIdProp ?? (idParam ? Number(idParam) : undefined))
  const [params] = useSearchParams()
  const options = useQuery({ queryKey: ['projects', 'formOptions'], queryFn: () => fapiGet<FormOptions>('/projet/fapi/projects.php', { action: 'form_options' }) })
  const currency = useGeneralSettings().data?.currency ?? ''

  // pre-filled when reached from a customer's own Projects tab (CustomerDetail.tsx)
  const [thirdPartyId, setThirdPartyId] = useState(params.get('customerId') ?? '')
  const [visibility, setVisibility] = useState('0')
  const [oppStatus, setOppStatus] = useState('')
  const [usage, setUsage] = useState({ opportunity: true, task: true, bill: false, event: false })

  const thirdParties = [{ value: '', label: '— None —' }, ...(options.data?.third_parties ?? []).map((t) => ({ value: String(t.id), label: t.name }))]
  const categories = options.data?.categories ?? []
  const money = currency ? ` (${currency})` : ''

  return (
    <div className="space-y-4">
      <ProjectTabs view="create" title={isEdit ? 'Edit project' : undefined} />
      {options.isError && <p className="text-sm text-danger">Couldn't load the choices of this form.</p>}
      <form onSubmit={(e) => e.preventDefault()} className="space-y-4">
        <Box title="Project">
          <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
            <Field label="Ref" required>
              <input className={inputClasses} placeholder="Given by the numbering module" />
            </Field>
            <Field label="Label" required>
              <input className={inputClasses} />
            </Field>
            <Field label="Third party">
              <SearchableSelect ariaLabel="Third party" value={thirdPartyId} onChange={setThirdPartyId} options={thirdParties} placeholder="— None —" />
            </Field>
            <Field label="Visibility">
              <select value={visibility} onChange={(e) => setVisibility(e.target.value)} className={inputClasses}>
                {(options.data?.visibility ?? []).map((v) => (
                  <option key={v.value} value={v.value}>
                    {v.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Start date">
              <input type="date" className={inputClasses} />
            </Field>
            <Field label="End date">
              <input type="date" className={inputClasses} />
            </Field>
            <Field label={`Budget${money}`}>
              <input inputMode="decimal" className={inputClasses} />
            </Field>
          </div>
        </Box>
        <Box title="Opportunity">
          <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-3">
            <Field label="Opportunity status">
              <select value={oppStatus} onChange={(e) => setOppStatus(e.target.value)} className={inputClasses}>
                <option value="">—</option>
                {(options.data?.opportunity_statuses ?? []).map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Opportunity probability (%)">
              <input inputMode="decimal" className={inputClasses} />
            </Field>
            <Field label={`Opportunity amount${money}`}>
              <input inputMode="decimal" className={inputClasses} />
              <p className="mt-1 text-xs text-text-faint">An amount needs an opportunity status.</p>
            </Field>
          </div>
        </Box>
        <Box title="Usage">
          <div className="flex flex-wrap gap-x-8 gap-y-2">
            {(
              [
                ['opportunity', 'Follow opportunity (lead)'],
                ['task', 'Follow tasks'],
                ['bill', 'Bill time spent'],
                ['event', 'Organize an event'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 text-sm text-text">
                <input type="checkbox" checked={usage[key]} onChange={(e) => setUsage((u) => ({ ...u, [key]: e.target.checked }))} /> {label}
              </label>
            ))}
          </div>
          <p className="mb-1 mt-4 text-sm font-medium text-text">Tags / categories</p>
          {categories.length ? (
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              {categories.map((c) => (
                <label key={c.id} className="flex items-center gap-2 text-sm text-text">
                  <input type="checkbox" /> {c.label}
                </label>
              ))}
            </div>
          ) : (
            <p className="text-sm text-text-muted">None defined</p>
          )}
          <div className="mt-4">
            <Field label="Description">
              <textarea rows={3} className={inputClasses} />
            </Field>
          </div>
        </Box>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled title="No JSON API creates a project on this server" className="cursor-not-allowed rounded-md bg-brand px-4 py-2 text-sm font-medium text-white opacity-60">
            {isEdit ? 'Save changes' : 'Create project'}
          </button>
          <Link to={ROUTES.projectList} className="rounded-md border border-border px-4 py-2 text-sm font-medium text-text hover:bg-surface-hover">
            Cancel
          </Link>
          <p className="text-sm text-text-muted">Not available: the server has no JSON API to {isEdit ? 'update' : 'create'} a project.</p>
        </div>
      </form>
    </div>
  )
}
