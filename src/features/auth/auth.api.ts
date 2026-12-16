import axios from 'axios'
import { fapiAnonymous, getStoredToken } from '../../api/axios'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'
import { readSessionCache, writeSessionCache } from '../../utils/sessionCache'
import { loadUserDirectory } from '../users/userDirectory.data'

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

// core/fapi/login.php (API #534, replaces api/login/): form or JSON body, the same answer as before ({success:{bearer_token, api_key, user_id, ...}}), plus a
// lockout: 429 after 5 wrong passwords for a login (15 minutes) and 401/400/403 with a message the user can read.
export async function loginRequest({ login, password, entity }: LoginCredentials) {
  let response: LoginResponse
  try {
    const { data } = await fapiAnonymous.post<LoginResponse>('/core/fapi/login.php', { login, password, entity: entity || '1' })
    response = data
  } catch (error) {
    // The refusals (400 / 401 / 403 / 429) carry the reason in message; show it rather than a generic network text.
    const body = axios.isAxiosError(error) ? (error.response?.data as LoginResponse | undefined) : undefined
    if (body && typeof body.message === 'string' && body.message) throw new Error(body.message)
    throw error
  }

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

interface RenewData {
  bearer_token?: string
  expires_in?: number
}

/** core/fapi/auth.php?action=renew (API #535): a new 24 h token for the same user, from a still valid, not revoked JWT. Returns null when the server gave none. */
export async function renewToken(): Promise<string | null> {
  const data = await fapiPost<RenewData>('/core/fapi/auth.php', { action: 'renew' }, { action: 'renew' })
  return data?.bearer_token ?? null
}

/**
 * core/fapi/auth.php?action=revoke (API #535): the bearer_token stops working at once. The token is passed in explicitly because the caller clears the stored
 * one right after, and the call goes through the anonymous instance so its own 401 cannot trigger the session-expired logout. A 64-hex key cannot be revoked (409) and an already dead token answers 401: neither matters to a sign-out, so errors are swallowed.
 */
export async function revokeToken(token: string): Promise<void> {
  try {
    await fapiAnonymous.post('/core/fapi/auth.php', { action: 'revoke' }, { params: { action: 'revoke' }, headers: { 'X-API-Key': token } })
  } catch {
    /* signing out must never fail because the server could not revoke */
  }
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

const MY_ID_KEY = 'myUserId:'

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
  // The id of this login is kept for the browser session (it never changes), so a reload does not download the user list just to find it.
  const known = readSessionCache<string>(MY_ID_KEY + login.toLowerCase())
  if (known) return known
  const mine = (await loadUserDirectory()).find((u) => String(u.login).toLowerCase() === login.toLowerCase())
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
  writeSessionCache(MY_ID_KEY + String(u.login).toLowerCase(), String(u.id))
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
      // The card carries the photo as a data: URI when the file exists. The /viewimage.php path it also names is not requested any more: an <img> to a backend
      // .php page has no session cookie from the app (the browser blocked it, a red ERR_BLOCKED_BY_ORB row on every page) and no user on newecuenta has a photo file.
      // The avatar shows the initials when the card has no photo.
      photo: u.photo_data_uri || undefined,
    },
    // The 6-module rights map of the old GET /api/user/ has no equivalent in the card, and nothing in the app reads it (hasRight has no caller):
    // empty, not guessed. An admin passes hasRight() through the admin flag as before.
    permissions: {},
  }
}
