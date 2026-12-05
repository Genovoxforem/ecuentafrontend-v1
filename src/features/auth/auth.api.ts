import { api, getStoredToken } from '../../api/axios'
import { fapiGet } from '../../api/fapiEnvelope'
import { isCrossOriginDeployment, resolveBackendAsset } from '../../api/backends'

export interface LoginCredentials {
  login: string
  password: string
  entity?: string
}

interface LoginSuccessData {
  // The login answer names the signed-in user (user_id, login, fullname, email, admin): the start-up reads that user's card with it.
  user_id?: string | number
  bearer_token?: string
  api_key?: string
  token?: string
}

interface LoginResponse {
  success?: LoginSuccessData | boolean
  data?: LoginSuccessData
  user_id?: string | number
  bearer_token?: string
  api_key?: string
  token?: string
  message?: string
}

export async function loginRequest({ login, password, entity }: LoginCredentials) {
  const body = new URLSearchParams()
  body.set('login', login)
  body.set('password', password)
  body.set('entity', entity || '1')

  const { data: response } = await api.post<LoginResponse>('/login/', body, {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  })

  if (!response.success) {
    throw new Error(response.message ?? 'Login failed')
  }

  const tokenData = typeof response.success === 'object' ? response.success : response.data ?? response
  const token = tokenData.bearer_token ?? tokenData.api_key ?? tokenData.token
  if (!token) {
    throw new Error('Login succeeded but the server did not return an API key.')
  }
  return { bearer_token: token, user_id: tokenData.user_id === undefined ? undefined : String(tokenData.user_id) }
}

// core/fapi/user.php?id= (key-authenticated JSON, answers the allowed origin for a credentialed call) replaces the old GET /api/user/, whose
// answer carried no Access-Control-Allow-Origin on the new domain (17 Nov 2026 decision: the new domain goes fully through fapi). The card gives
// login, name, job, e-mail, photo, entity and the admin flag; the numeric columns come as numbers, not strings.
interface FapiSelfUser {
  id: number | string
  entity: number | string
  login: string
  firstname: string
  lastname: string
  admin: number | string | boolean
  superadmin?: number | string | boolean
  email?: string
  job?: string
  photo?: string
  // core/fapi/user.php (26 Nov 2026): the photo inlined as a data: URI, null when the file is missing (every user on newecuenta: no photo file exists).
  photo_data_uri?: string | null
}

export interface Me {
  user: { id: string; entity: string; firstname: string; lastname: string; login: string; admin: boolean; email?: string; job?: string; photo?: string }
  permissions: Record<string, Record<string, boolean>>
}

const isOn = (v: unknown) => v === true || v === 1 || v === '1'

// The numeric id of the signed-in user when the sign-in answer is not at hand (a reload with a token but no kept copy): the JWT names the user by
// login ("username"), and core/fapi/users.php lists id and login of every user.
async function userIdFromToken(token: string | null): Promise<string> {
  let login = ''
  try {
    const payload = JSON.parse(atob((token ?? '').split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { username?: string }
    login = String(payload.username ?? '')
  } catch {
    /* not a JWT */
  }
  if (!login) throw new Error('Failed to fetch user')
  const list = await fapiGet<{ items?: Array<{ id: number | string; login: string }> }>('/core/fapi/users.php', { limit: 500 })
  const mine = (list.items ?? []).find((u) => u.login.toLowerCase() === login.toLowerCase())
  if (!mine) throw new Error('Failed to fetch user')
  return String(mine.id)
}

// One request at a time: the app's start-up check runs twice in development (React StrictMode) and used to send it twice.
let meInFlight: Promise<Me> | null = null
export function fetchMe(userId?: string): Promise<Me> {
  meInFlight ??= loadMe(userId).finally(() => {
    meInFlight = null
  })
  return meInFlight
}

async function loadMe(userId?: string): Promise<Me> {
  const id = userId || (await userIdFromToken(getStoredToken()))
  const card = await fapiGet<{ user?: FapiSelfUser }>('/core/fapi/user.php', { id })
  const u = card.user
  if (!u) throw new Error('Failed to fetch user')
  return {
    user: {
      id: String(u.id),
      entity: String(u.entity),
      login: u.login,
      firstname: u.firstname,
      lastname: u.lastname,
      admin: isOn(u.admin) || isOn(u.superadmin),
      email: u.email,
      job: u.job,
      // The card carries the photo as a data: URI when the file exists (it shows from the deployed origin, where a /viewimage.php image has no session
      // cookie and is blocked); otherwise it names a /viewimage.php path that needs the classic session cookie, or nothing. The avatar falls back to
      // initials when the image does not load, so this is never a dead end.
      // On the deployed origin a /viewimage.php image can never load (no session cookie: the browser blocks the answer), so no request is made and the initials show.
      photo: u.photo_data_uri || (isCrossOriginDeployment() ? undefined : resolveBackendAsset(u.photo)),
    },
    // The 6-module rights map of the old GET /api/user/ has no equivalent in the card, and nothing in the app reads it (hasRight has no caller):
    // empty, not guessed. An admin passes hasRight() through the admin flag as before.
    permissions: {},
  }
}
