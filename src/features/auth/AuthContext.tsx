import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getStoredToken, setStoredToken, registerUnauthorizedHandler } from '../../api/axios'
import { fapiGet } from '../../api/fapiEnvelope'
import { loginRequest, fetchMe, renewToken, revokeToken, type LoginCredentials } from './auth.api'
import { watchTokenExpiry } from './tokenExpiry'
import { clearSessionCache } from '../../utils/sessionCache'
import { clearUserDirectory } from '../users/userDirectory.data'

// How long before the token's expiry it is renewed.
const RENEW_LEAD_MS = 10 * 60 * 1000

export interface AuthUser {
  id: string
  entity: string
  firstname: string
  lastname: string
  login: string
  admin: boolean
  email?: string
  job?: string
  photo?: string
}

interface AuthContextValue {
  user: AuthUser | null
  rights: Record<string, Record<string, boolean>>
  status: 'loading' | 'authenticated' | 'anonymous'
  login: (credentials: LoginCredentials) => Promise<AuthUser>
  logout: () => void
  hasRight: (module: string, action: string) => boolean
  // Set only when a 401 from a protected call force-logged the user out
  // (expired/invalid token) — not on an explicit Log Out click, which calls
  // logout() directly and never touches this. LoginModule reads it to show
  // "your session expired" instead of silently landing back on a blank
  // login form with no explanation.
  sessionExpiredMessage: string | null
  clearSessionExpiredMessage: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

// BUG-110: the signed-in user and rights are no longer kept in localStorage: they live in memory, so a page reload asks the server for them
// again (one call). signedInUser is the same in-memory copy for code outside React (settings.queries.ts reads the entity from it).
// A copy left in localStorage by an earlier version is deleted.
let signedInUser: AuthUser | null = null
export function getSignedInUser(): AuthUser | null {
  return signedInUser
}
try {
  localStorage.removeItem('ecuenta_me')
} catch {
  /* storage unavailable */
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<AuthUser | null>(null)
  const setUser = useCallback((u: AuthUser | null) => {
    signedInUser = u
    setUserState(u)
  }, [])
  const [rights, setRights] = useState<Record<string, Record<string, boolean>>>({})
  const [status, setStatus] = useState<'loading' | 'authenticated' | 'anonymous'>('loading')
  const [sessionExpiredMessage, setSessionExpiredMessage] = useState<string | null>(null)

  // The token is renewed before it expires (see the effect below); each new token bumps this so the watchers re-arm on it.
  const [tokenVersion, setTokenVersion] = useState(0)

  const clearSession = useCallback(() => {
    clearSessionCache()
    clearUserDirectory()
    setStoredToken(null)
    setUser(null)
    setRights({})
    setStatus('anonymous')
  }, [setUser])

  // An explicit sign-out (Log Out button) also revokes the bearer_token on the server (core/fapi/auth.php?action=revoke, BUG-108), so a copy of it is dead at
  // once. Not awaited: the user is signed out here whatever the server answers.
  const logout = useCallback(() => {
    const token = getStoredToken()
    if (token) void revokeToken(token)
    clearSession()
  }, [clearSession])

  const clearSessionExpiredMessage = useCallback(() => setSessionExpiredMessage(null), [])

  useEffect(() => {
    // Distinct from the plain `logout` the Navbar's Log Out button calls
    // directly — this path only runs when the 401 interceptor (api/axios.ts)
    // fires, i.e. a protected call was rejected with an expired/invalid
    // token, not a user-initiated logout.
    registerUnauthorizedHandler(() => {
      // A token the server already refused is not revoked again.
      setSessionExpiredMessage('Your session expired — please sign in again.')
      clearSession()
    })
  }, [clearSession])

  useEffect(() => {
    const token = getStoredToken()
    if (!token) {
      setStatus('anonymous')
      return
    }
    // A reload asks the server who the key belongs to (the user is not stored, BUG-110); a key it no longer accepts signs the user out.
    fetchMe()
      .then((me) => {
        setUser(me.user)
        setRights(me.permissions)
        setStatus('authenticated')
      })
      .catch(() => {
        setStoredToken(null)
        setUser(null)
        setRights({})
        setStatus('anonymous')
      })
  }, [setUser])

  // BUG-108: the token is renewed RENEW_LEAD_MS before its own expiry (core/fapi/auth.php?action=renew gives a new 24 h token for the same user). A refused
  // renewal changes nothing here: the watcher below then fires at the real expiry and the server's 401 signs the user out.
  useEffect(() => {
    if (status !== 'authenticated') return
    return watchTokenExpiry(
      getStoredToken(),
      () => {
        const before = getStoredToken()
        void renewToken()
          .then((fresh) => {
            // A sign-out or a new sign-in while the call was running must not be overwritten by the old session's token.
            if (fresh && getStoredToken() === before) {
              setStoredToken(fresh)
              setTokenVersion((v) => v + 1)
            }
          })
          .catch(() => {})
      },
      Date.now,
      RENEW_LEAD_MS,
    )
  }, [status, tokenVersion])

  // When the token's own expiry passes (a renewal that could not be made, a tab that was asleep), make one cheap authenticated call so the server answers
  // 401 and the user is signed out with the session-expired message at that moment, not in the middle of the next save. The server decides: a 200 changes nothing.
  useEffect(() => {
    if (status !== 'authenticated') return
    return watchTokenExpiry(getStoredToken(), () => {
      void fapiGet('/core/fapi/users.php', { limit: 1 }).catch(() => {})
    })
  }, [status, tokenVersion])

  const login = useCallback(async (credentials: LoginCredentials) => {
    setSessionExpiredMessage(null)
    const data = await loginRequest(credentials)
    setStoredToken(data.bearer_token)
    // BUG-113: the password is no longer sent a second time to the classic login page (index.php) at sign-in. A page that still reads a
    // classic page asks for the password itself when it finds no classic session (LegacyReconnectForm), as after a page reload.
    const me = await fetchMe(data.user_id)
    setUser(me.user)
    setRights(me.permissions)
    setStatus('authenticated')
    return me.user
  }, [setUser])

  // permissions come back flattened, e.g. rights.invoice.write
  const hasRight = useCallback(
    (module: string, action: string) => {
      if (user?.admin) return true
      return Boolean(rights?.[module]?.[action])
    },
    [rights, user],
  )

  const value = useMemo<AuthContextValue>(
    () => ({ user, rights, status, login, logout, hasRight, sessionExpiredMessage, clearSessionExpiredMessage }),
    [user, rights, status, login, logout, hasRight, sessionExpiredMessage, clearSessionExpiredMessage],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

// The same context for a component that may also be shown outside the provider (a shared error card): null instead of an error.
export function useOptionalAuth() {
  return useContext(AuthContext)
}
