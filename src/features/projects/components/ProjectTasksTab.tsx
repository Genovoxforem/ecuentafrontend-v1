import { ListChecks, Plus, LoaderCircle } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { formatDate } from '../../../utils/format'
import { useTasksList } from '../tasks.queries'
import type { ProjectRow } from '../projects.queries'
import { ProjectInfoCards } from './ProjectInfoRecap'

function formatWorkload(seconds: number | null) {
  if (!seconds) return '—'
  const h = Math.floor(seconds / 3600)
  const m = Math.round((seconds % 3600) / 60)
  return `${h}h${m ? ` ${m}m` : ''}`
}

// The "List of tasks" widget of projet/tasks.php, read from projet/fapi/tasks.php for this project. No key API creates or
// deletes a task, so New task is shown switched off and there is no delete button (the old /api/project-tasks/ answered 404).
export function ProjectTasksTab({ project }: { project: ProjectRow }) {
  const { data, isLoading, isError, error } = useTasksList(project.id)

  return (
    <div className="space-y-3">
      <ProjectInfoCards project={project} />
      <Card className="!h-auto !p-0 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-text! underline underline-offset-4 decoration-text-faint/50">
            <ListChecks size={15} className="text-brand" /> List of tasks
          </h3>
          <button
            type="button"
            disabled
            title="Not available: no key API saves a task"
            aria-label="New task (not available)"
            className="flex items-center justify-center w-7 h-7 rounded-md bg-brand text-white shrink-0 cursor-not-allowed opacity-50"
          >
            <Plus size={15} />
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border">
                <th className="font-medium px-4 py-2.5">Task Ref.</th>
                <th className="font-medium px-4 py-2.5">Task Label</th>
                <th className="font-medium px-4 py-2.5">Start Date</th>
                <th className="font-medium px-4 py-2.5">Deadline</th>
                <th className="font-medium px-4 py-2.5">Planned Workload</th>
                <th className="font-medium px-4 py-2.5" title="No real API available on this backend">Time Spent</th>
                <th className="font-medium px-4 py-2.5">Progress Declared/Consumption</th>
                <th className="font-medium px-4 py-2.5" title="No real API available on this backend">Progress Calculated/Weighting</th>
                <th className="font-medium px-4 py-2.5" title="No real API available on this backend">Cost Of Progress</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-6 text-center text-text-faint italic">
                    <LoaderCircle size={14} className="inline animate-spin mr-2" /> Loading tasks…
                  </td>
                </tr>
              ) : isError ? (
                <tr>
                  <td colSpan={9} className="px-4 py-6 text-center text-danger italic">
                    {error instanceof Error ? error.message : 'Failed to load tasks.'}
                  </td>
                </tr>
              ) : !data || data.items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-6 text-center text-text-faint italic">
                    No item for this project.
                  </td>
                </tr>
              ) : (
                data.items.map((t) => (
                  <tr key={t.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-2.5 text-brand whitespace-nowrap">{t.ref || '—'}</td>
                    <td className="px-4 py-2.5 text-text!">{t.label}</td>
                    <td className="px-4 py-2.5 text-text-muted whitespace-nowrap">{t.dateStart ? formatDate(t.dateStart) : '—'}</td>
                    <td className="px-4 py-2.5 text-text-muted whitespace-nowrap">{t.dateEnd ? formatDate(t.dateEnd) : '—'}</td>
                    <td className="px-4 py-2.5 text-text-muted">{formatWorkload(t.plannedWorkload)}</td>
                    <td className="px-4 py-2.5 text-text-faint" title="No real API available on this backend">—</td>
                    <td className="px-4 py-2.5 text-text-muted">{t.progress != null ? `${t.progress}%` : '—'}</td>
                    <td className="px-4 py-2.5 text-text-faint" title="No real API available on this backend">—</td>
                    <td className="px-4 py-2.5 text-text-faint" title="No real API available on this backend">—</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
