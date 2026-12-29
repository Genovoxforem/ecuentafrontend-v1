import { Hourglass, Plus } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import type { ProjectRow } from '../projects.queries'
import { ProjectInfoCards } from './ProjectInfoRecap'

// "List Of Time Consumed On Tasks Of Project" widget from projet/tasks/time.php. No key API lists or saves time spent on a
// project's tasks, so the table shows an empty state and Add is switched off (the old /api/project-tasks/ answered 404).
export function ProjectTimeSpentTab({ project }: { project: ProjectRow }) {
  return (
    <div className="space-y-3">
      <ProjectInfoCards project={project} />

      <Card className="!h-auto !p-0 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-text! underline underline-offset-4 decoration-text-faint/50">
            <Hourglass size={15} className="text-brand" /> List Of Time Consumed On Tasks Of Project
          </h3>
          <button
            type="button"
            disabled
            title="Not available: no key API saves time spent"
            aria-label="Add time spent (not available)"
            className="flex items-center justify-center w-7 h-7 rounded-md bg-brand text-white shrink-0 cursor-not-allowed opacity-50"
          >
            <Plus size={15} />
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border">
                <th className="font-medium px-4 py-2.5">Date</th>
                <th className="font-medium px-4 py-2.5">Task Ref.</th>
                <th className="font-medium px-4 py-2.5">Task Label</th>
                <th className="font-medium px-4 py-2.5">By</th>
                <th className="font-medium px-4 py-2.5">Note</th>
                <th className="font-medium px-4 py-2.5">Duration</th>
                <th className="font-medium px-4 py-2.5" title="No real API available on this backend">Value</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-text-faint italic">
                  No data source available — this backend has no endpoint to list past time-spent entries.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
