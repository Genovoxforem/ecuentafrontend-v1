import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { addGroupMemberFapi, createGroupFapi, deleteGroupFapi, loadUserGroup, loadUserGroups, removeGroupMemberFapi, updateGroupFapi } from './userGroupsFapi'

// The user groups on user/group/fapi (userGroupsFapi.ts): the list with member counts, one group (members and permission matrix) and the
// group writers. Users tags/categories are on the shared tags page (CategoriesPage, type 7 = categories/fapi/list.php?type=user).

export type { UserGroupRow } from './userGroupsFapi'

// user/group/fapi/list.php: every group with its member count (the older user-groups-sidebarlist-ajax.php had none).
export function useUserGroupsList() {
  return useQuery({
    queryKey: ['users', 'groups', 'list'],
    queryFn: () => loadUserGroups(),
    staleTime: 1000 * 30,
  })
}

// user/group/fapi/group.php: one group with its members and the permission matrix.
export function useUserGroup(id: string | undefined) {
  return useQuery({
    queryKey: ['users', 'groups', 'detail', id],
    queryFn: () => loadUserGroup(id as string),
    enabled: !!id,
  })
}

// Creating a group is user/group/fapi/group.php?action=create (the classic user/group/ajax_group.php create_group fallback was removed 12 Nov 2026).
export function useCreateUserGroup() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (fields: { name: string; note: string }) => createGroupFapi(fields.name, fields.note),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users', 'groups'] }),
  })
}

export function useUpdateUserGroup(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (fields: { name: string; note: string }) => updateGroupFapi(id, fields.name.trim(), fields.note),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users', 'groups'] }),
  })
}

export function useGroupMembership(id: number) {
  const queryClient = useQueryClient()
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['users', 'groups'] })
  return {
    add: useMutation({ mutationFn: (userId: number) => addGroupMemberFapi(id, userId), onSuccess: refresh }),
    remove: useMutation({ mutationFn: (userId: number) => removeGroupMemberFapi(id, userId), onSuccess: refresh }),
  }
}

export function useDeleteUserGroup() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => deleteGroupFapi(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users', 'groups'] }),
  })
}
