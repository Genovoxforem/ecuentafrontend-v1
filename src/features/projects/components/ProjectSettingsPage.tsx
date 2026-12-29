import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { LockIcon } from '@phosphor-icons/react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { Box } from '../../../shared/components/dashboard/PanelKit'
import { LegacyErrorCard, LegacyLoadingCard } from '../../products/components/LegacyReportStates'
import { ROUTES } from '../../../routes'
import { useProjectBoot } from '../projectApp.data'
import { ProjectAppEmpty } from './ProjectAppEmpty'
import { ProjectTabs } from './ProjectTabs'

const FOLLOW = ['Projects only', 'Leads and projects', 'Leads only']

const onOff = (v: unknown) => (
  <span className={`rounded px-2 py-0.5 text-xs font-medium ${v ? 'bg-success-bg text-success-fg' : 'bg-surface-hover text-text-muted'}`}>{v ? 'On' : 'Off'}</span>
)
const none = <span className="text-text-faint">None</span>

// The live #settings tab (projet/js/app-settings.js), from the same boot answer (projet/fapi/app.php?action=boot): the module's options and
// lists, then the setup pages. A setup page with a page in this app opens it; the others are classic setup screens with no page here yet.
const SETUP: Array<{ label: string; to?: string }> = [
  { label: 'Module setup (numbering, PDF templates, options)' },
  { label: 'Project extra fields' },
  { label: 'Task extra fields' },
  { label: 'Opportunity statuses dictionary', to: ROUTES.dictionaries },
  { label: 'Contact roles dictionary', to: ROUTES.dictionaries },
  { label: 'Project tags / categories', to: ROUTES.projectCategoryList },
  { label: 'User permissions' },
  { label: 'Classic project list', to: ROUTES.projectList },
]

export function ProjectSettingsPage() {
  const { data: b, isLoading, error, refetch } = useProjectBoot()

  let body: ReactNode = null
  if (b && !b.rights.admin) {
    body = (
      <Card className="!h-auto">
        <ProjectAppEmpty icon={<LockIcon size={32} weight="fill" />} title="Administrators only" />
      </Card>
    )
  } else if (b) {
    const c = b.config
    const roles = [...(b.contact_types.project.internal ?? []), ...(b.contact_types.project.external ?? [])].map((t) => t.label).join(', ')
    const rows: Array<[string, ReactNode]> = [
      ['Use projects to follow', FOLLOW[c.use_opportunities] ?? String(c.use_opportunities)],
      ['Hide tasks', onOff(c.hide_tasks)],
      ['Create projects already validated (no draft)', onOff(c.create_no_draft)],
      ['Comments on projects', onOff(c.comments_project)],
      ['Comments on tasks', onOff(c.comments_task)],
      ['File upload', onOff(c.upload)],
      ['Tags / categories', onOff(c.categories)],
      ['Currency', c.currency],
      ['Next project ref', b.next_ref || '—'],
      [
        'Opportunity statuses',
        b.opp_statuses.map((o, i) => (
          <span key={o.id}>
            {i ? ', ' : ''}
            {o.label}
            {o.percent != null && <span className="text-text-faint"> {o.percent}%</span>}
          </span>
        )),
      ],
      ['Project contact roles', roles],
      ['Project extra fields', (b.extrafields.project ?? []).map((e) => e.label).join(', ') || none],
      ['Task extra fields', (b.extrafields.task ?? []).map((e) => e.label).join(', ') || none],
    ]
    body = (
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card className="!h-auto !p-0">
          <table className="w-full text-sm">
            <tbody>
              {rows.map(([k, v]) => (
                <tr key={k} className="border-b border-border last:border-0">
                  <td className="w-1/2 px-4 py-2 text-text-muted">{k}</td>
                  <td className="px-4 py-2 text-text">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Box title="Setup pages">
          <ul className="space-y-1.5 text-sm">
            {SETUP.map((s) => (
              <li key={s.label}>
                {s.to ? (
                  <Link to={s.to} className="text-brand hover:underline">
                    {s.label}
                  </Link>
                ) : (
                  <span className="cursor-not-allowed text-text-faint" title="This classic setup page has no page in the app yet">
                    {s.label}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Box>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <ProjectTabs view="settings" />
      {isLoading && <LegacyLoadingCard label="Loading…" />}
      {error && <LegacyErrorCard title="Couldn't load the settings" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />}
      {body}
    </div>
  )
}
