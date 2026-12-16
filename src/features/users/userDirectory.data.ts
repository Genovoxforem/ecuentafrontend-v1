import { fapiGet } from '../../api/fapiEnvelope'
import { keptRead } from '../../api/keptRead'

// The user list of the instance (core/fapi/users.php, up to 500 users), shared by every screen that needs it: the sign-in check that finds the
// signed-in user's id, the invoice list (author links and photos), the Users page, the HRM employee filter, the Till Report employee select and the packing
// list. Each of them used to ask for the whole list on its own, so a single page load could send it three times. It is asked for once and kept for
// 10 minutes; every caller that needs it in the meantime (also the ones that start at the same moment) gets that one answer.
//
// The list is cleared when the user signs out and after a user is created or changed (clearUserDirectory), so the next screen reads the current one.

export interface DirectoryUser {
  id: number
  login: string
  fullname?: string
  name?: string
  firstname?: string
  lastname?: string
  photo?: string
  employee?: boolean
  [field: string]: unknown
}

const directory = keptRead(10 * 60_000, async () => (await fapiGet<{ items?: DirectoryUser[] }>('/core/fapi/users.php', { limit: 500 })).items ?? [])

export const loadUserDirectory = directory.get
export const clearUserDirectory = directory.clear
