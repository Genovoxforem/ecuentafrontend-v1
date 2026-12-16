import { useMutation, useQuery } from '@tanstack/react-query'
import {
  loadActivities,
  loadKanbanStats,
  loadTaskActivityFormOptions,
  type ActivitiesInput,
  type CombinedActivityRow,
  type KanbanStatsInput,
  type TaskActivityStats,
} from './taskActivity.data'

export type { CombinedActivityRow, TaskActivityStats, TaskActivityType } from './taskActivity.data'

// Users > Activities on compta/resultat/fapi/task_activity.php (see taskActivity.data.ts).

export function useTaskActivityFormOptions() {
  return useQuery({
    queryKey: ['users', 'taskActivity', 'formOptions'],
    queryFn: ({ signal }) => loadTaskActivityFormOptions(signal),
    staleTime: 1000 * 60 * 5,
  })
}

// The Statistics sidebar as the classic page prints it on its first load (this month, prospects), before any Search.
export function useTaskActivityInitialStats() {
  return useQuery({
    queryKey: ['users', 'taskActivity', 'initialStats'],
    queryFn: ({ signal }): Promise<TaskActivityStats> => loadKanbanStats(null, signal),
    staleTime: 1000 * 60,
  })
}

export function useRunTaskActivityKanbanReport() {
  return useMutation({
    mutationFn: (input: KanbanStatsInput): Promise<TaskActivityStats> => loadKanbanStats(input),
  })
}

// Tasks, meetings and calls in one answer (type=all), newest due date first.
export function useRunCombinedActivitiesReport() {
  return useMutation({
    mutationFn: async (input: ActivitiesInput): Promise<CombinedActivityRow[]> =>
      (await loadActivities(input)).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)),
  })
}
