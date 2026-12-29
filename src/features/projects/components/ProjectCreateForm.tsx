import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { X } from 'lucide-react'
import { Box } from '../../../shared/components/dashboard/PanelKit'
import { Field, inputClasses } from '../../../shared/components/forms/FormField'
import { SearchableSelect } from '../../../shared/components/forms/SearchableSelect'
import { StickyFormShell } from '../../../shared/components/layout/StickyFormShell'
import { ROUTES } from '../../../routes'
import { useProjectBoot } from '../projectApp.data'
import { ProjectTabs } from './ProjectTabs'

// The live visibility choices (projet/js/app-form.js).
const VISIBILITY = [
  ['0', 'Project contacts only (private)'],
  ['1', 'Everybody (public)'],
]

// The live "New project" (#create, projet/js/app-form.js): one page on the live app's boot answer (projet/fapi/app.php?action=boot): Ref filled
// with the next number, Third party, Visibility, dates, Budget, the opportunity fields (shown while "Follow opportunity" is ticked; a status fills
// in its probability), Usage, Tags / categories and Description. The live save is a POST project_save on the live server; it is not switched on
// yet (untested), so the button stays disabled and says why. The tabs stay pinned at the top and Cancel / Create project sit in the footer bar.
export function ProjectCreateForm({ projectId: projectIdProp }: { projectId?: number } = {}) {
  const { id: idParam } = useParams<{ id: string }>()
  const isEdit = Boolean(projectIdProp ?? (idParam ? Number(idParam) : undefined))
  const [params] = useSearchParams()
  const { data: boot, isError } = useProjectBoot()
  const currency = boot?.config.currency ?? ''

  // pre-filled when reached from a customer's own Projects tab (CustomerDetail.tsx)
  const [thirdPartyId, setThirdPartyId] = useState(params.get('customerId') ?? params.get('socid') ?? '')
  // null until typed in: the box shows the next number of the boot answer, as live
  const [ref, setRef] = useState<string | null>(null)
  const [visibility, setVisibility] = useState('0')
  const [oppStatus, setOppStatus] = useState('')
  const [oppPercent, setOppPercent] = useState('')
  const [usage, setUsage] = useState<{ opportunity: boolean; task: boolean; bill: boolean; event: boolean } | null>(null)


  const thirdParties = [{ value: '', label: '— None —' }, ...(boot?.third_parties ?? []).map((t) => ({ value: String(t.id), label: t.label }))]
  const categories = boot?.categories ?? []
  const money = currency ? ` (${currency})` : ''
  const useOpp = boot ? !!boot.config.use_opportunities : true
  // live defaults: Follow opportunity when the module follows leads, Follow tasks unless tasks are hidden
  const ticks = usage ?? { opportunity: useOpp, task: !boot?.config.hide_tasks, bill: false, event: false }

  return (
    <StickyFormShell
      header={<ProjectTabs view="create" title={isEdit ? 'Edit project' : undefined} />}
      footerLeft={
        <>
          <p className="text-xs text-text-muted">{isEdit ? 'Save changes' : 'Create project'} is not switched on yet: it writes on the live server and has not been tested there.</p>
          <Link to={ROUTES.projectList} className="flex items-center gap-1.5 rounded-lg border border-border px-4 py-2 text-sm font-medium text-text hover:bg-surface-hover">
            <X size={14} /> Cancel
          </Link>
        </>
      }
      footerRight={
        <button
          type="button"
          disabled
          title="Not switched on yet: an untested write on the live server (see the bug list)"
          className="flex cursor-not-allowed items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white opacity-60"
        >
          {isEdit ? 'Save changes' : 'Create project'}
        </button>
      }
    >
      {isError && <p className="text-sm text-danger">Couldn't load the choices of this form.</p>}
      <form onSubmit={(e) => e.preventDefault()} className="space-y-4">
        <Box title="Project">
          <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
            <Field label="Ref" required>
              <input className={inputClasses} value={ref ?? (isEdit ? '' : boot?.next_ref ?? '')} onChange={(e) => setRef(e.target.value)} />
              {!isEdit && <p className="mt-1 text-xs text-text-faint">Suggested by the numbering module — you can change it.</p>}
            </Field>
            <Field label="Label" required>
              <input className={inputClasses} />
            </Field>
            <Field label="Third party">
              <SearchableSelect ariaLabel="Third party" value={thirdPartyId} onChange={setThirdPartyId} options={thirdParties} placeholder="— None —" />
            </Field>
            <Field label="Visibility">
              <select value={visibility} onChange={(e) => setVisibility(e.target.value)} className={inputClasses}>
                {VISIBILITY.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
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
        {useOpp && ticks.opportunity && (
        <Box title="Opportunity">
          <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-3">
            <Field label="Opportunity status">
              <select
                value={oppStatus}
                onChange={(e) => {
                  setOppStatus(e.target.value)
                  // as live (and the classic form): a status fills in its default probability
                  const o = boot?.opp_statuses.find((x) => String(x.id) === e.target.value)
                  if (o && o.percent != null) setOppPercent(String(o.percent))
                }}
                className={inputClasses}
              >
                <option value="">—</option>
                {(boot?.opp_statuses ?? []).map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Opportunity probability (%)">
              <input inputMode="decimal" className={inputClasses} value={oppPercent} onChange={(e) => setOppPercent(e.target.value)} />
            </Field>
            <Field label={`Opportunity amount${money}`}>
              <input inputMode="decimal" className={inputClasses} />
              <p className="mt-1 text-xs text-text-faint">An amount needs an opportunity status.</p>
            </Field>
          </div>
        </Box>
        )}
        <Box title="Usage">
          <div className="flex flex-wrap gap-x-8 gap-y-2">
            {(
              [
                ['opportunity', 'Follow opportunity (lead)'],
                ['task', 'Follow tasks'],
                ['bill', 'Bill time spent'],
                ['event', 'Organize an event'],
              ] as const
            )
              .filter(([key]) => (key !== 'opportunity' || useOpp) && (key !== 'task' || !boot?.config.hide_tasks))
              .map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 text-sm text-text">
                  <input type="checkbox" checked={ticks[key]} onChange={(e) => setUsage({ ...ticks, [key]: e.target.checked })} /> {label}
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
              <textarea rows={5} className={inputClasses} />
            </Field>
          </div>
        </Box>
      </form>
    </StickyFormShell>
  )
}
