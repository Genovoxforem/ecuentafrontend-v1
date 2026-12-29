import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// "Activities" row of the At a glance block on a user's profile: userprofile/fapi/activities.php?action=summary answers the open and the closed
// activities as lists; the classic page showed their counts. Every user on newecuenta has 0 / 0, so the counting of a non-empty list is not
// verified against live.
export interface ActivityCounts {
  open: number
  closed: number
}

export function useUserActivityCounts(userId: string | undefined) {
  return useQuery({
    queryKey: ['users', 'profile', Number(userId), 'activityCounts'],
    queryFn: async (): Promise<ActivityCounts> => {
      const d = await fapiGet<{ open?: unknown[]; closed?: unknown[] }>('/userprofile/fapi/activities.php', { id: Number(userId), action: 'summary' })
      return { open: d.open?.length ?? 0, closed: d.closed?.length ?? 0 }
    },
    enabled: !!userId,
    staleTime: 60_000,
    retry: false,
  })
}

// The entity row: entity 1 is "Master entity" on newecuenta (the classic page read the label from its entity list, which has no fapi); other
// ids print as "Entity #n", and 0 is the entity shared by all.
export function entityGlance(entity: number | null | undefined): { value: string; sub: string } | null {
  if (entity === null || entity === undefined) return null
  return { value: entity === 1 ? 'Master entity' : entity === 0 ? 'All entities' : `Entity #${entity}`, sub: entity === 0 ? 'Shared by all entities' : `Entity #${entity}` }
}
