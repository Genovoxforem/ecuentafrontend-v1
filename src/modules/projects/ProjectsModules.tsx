import { useParams } from 'react-router-dom'
import { ProjectDashboardPage } from '../../features/projects/components/ProjectDashboardPage'
import { ProjectGanttPage } from '../../features/projects/components/ProjectGanttPage'
import { ProjectSettingsPage } from '../../features/projects/components/ProjectSettingsPage'
import { ProjectCreateForm } from '../../features/projects/components/ProjectCreateForm'
import { ProjectDetail } from '../../features/projects/components/ProjectDetail'
import { ProjectsListPage } from '../../features/projects/components/ProjectsListPage'
import { ProjectStatisticsPage } from '../../features/projects/components/ProjectStatisticsPage'
import { TasksListPage } from '../../features/projects/components/TasksListPage'
import { TimeSpentPage } from '../../features/projects/components/TimeSpentPage'
import { ProjectCategoryCreateForm } from '../../features/projects/components/ProjectCategoryCreateForm'
import { CategoriesPage } from '../../features/customers/components/CategoriesPage'
import { VendorProposalStatisticsPage } from '../../features/projects/components/VendorProposalStatisticsPage'

export function ProjectCreateModule() {
  return <ProjectCreateForm />
}
export function ProjectEditModule() {
  const { id } = useParams()
  return <ProjectCreateForm projectId={id ? Number(id) : undefined} />
}
export function ProjectListModule() {
  return <ProjectsListPage filter="all" title="Projects" />
}
export function ProjectDetailModule() {
  return <ProjectDetail />
}
export function ProjectOpenLeadsListModule() {
  return <ProjectsListPage filter="openLeads" title="Open Leads" />
}
export function ProjectOpenProjectsListModule() {
  return <ProjectsListPage filter="openProjects" title="Open Projects" />
}
export function ProjectStatsModule() {
  return <ProjectStatisticsPage />
}
// the live menu entry "New task" opens the Tasks tab (projet/app.php#tasks); its "+ New task" opens the New task dialog
export function ProjectTaskCreateModule() {
  return <TasksListPage />
}
export function ProjectTaskListModule() {
  return <TasksListPage />
}
export function ProjectTimeSpentModule() {
  return <TimeSpentPage />
}
export function ProjectCategoryCreateModule() {
  return <ProjectCategoryCreateForm />
}
export function ProjectCategoryListModule() {
  return <CategoriesPage type={6} title="Projects tags/categories area" />
}
export function SupplierProposalStatsModule() {
  return <VendorProposalStatisticsPage />
}

// The live menu's Tasks/activities > Statistics opens the same #stats tab as Leads | Projects > Statistics (its figures include the tasks).
export function ProjectTaskStatsModule() {
  return <ProjectStatisticsPage />
}

export function ProjectDashboardModule() {
  return <ProjectDashboardPage />
}

export function ProjectGanttModule() {
  return <ProjectGanttPage />
}

export function ProjectSettingsModule() {
  return <ProjectSettingsPage />
}
