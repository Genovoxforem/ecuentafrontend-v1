import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapiPost } from '../../api/fapiEnvelope'
import { loadUserPermissions } from './userProfileFapi'

// The permissions tab. GET userprofile/fapi/permissions.php returns the rights of every module, each flagged granted / direct / inherited
// (direct = assigned straight to this user, inherited = via a group they belong to).

export interface PermissionRight {
  id: number
  label: string
  perms: string
  subperms: string | null
  granted: boolean
  direct: boolean
  inherited: boolean
}

export interface PermissionModule {
  id: string
  label: string
  perms: PermissionRight[]
}

export interface UserPermissions {
  canEdit: boolean
  nbRights: number
  modules: PermissionModule[]
}

export function useUserPermissions(userId: string | undefined) {
  return useQuery({
    queryKey: ['users', 'permissions', userId],
    queryFn: (): Promise<UserPermissions> => loadUserPermissions(userId as string),
    enabled: !!userId,
  })
}

// One tick = the classic endpoint's add_right / del_right (addrights / delrights: granting adds the implied read right, removing a read right
// removes the module's rights), now on POST userprofile/fapi/permissions.php (4 Dec 2026, real; 422 for an unknown right, 403 without
// user.user.creer). Compared with the classic endpoint by the backend on whtest; not run on newecuenta.
export function useToggleUserPermission(userId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ rightId, grant }: { rightId: number; grant: boolean }) => {
      if (!userId) throw new Error('Missing user id.')
      await fapiPost('/userprofile/fapi/permissions.php', grant ? { id: Number(userId), add_right: rightId } : { id: Number(userId), del_right: rightId })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users', 'permissions', userId] })
    },
  })
}
