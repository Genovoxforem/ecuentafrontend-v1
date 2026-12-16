// The sign-in answer carries expires_in and the bearer_token is a JWT with an exp claim (live, 21 Nov 2026: exp minus iat = 86400 s). The other two values the
// login returns (api_key, token) show no expiry, so a token that is not a JWT, or has no numeric exp, simply has none to watch.

/** The moment (ms since the epoch) the JWT says it stops being valid, or null when the token is not a JWT with an exp claim. */
export function tokenExpiryMs(token: string | null | undefined): number | null {
  try {
    const part = (token ?? '').split('.')[1]
    if (!part) return null
    const payload = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))) as { exp?: unknown }
    return typeof payload.exp === 'number' && Number.isFinite(payload.exp) ? payload.exp * 1000 : null
  } catch {
    return null
  }
}

// setTimeout keeps its delay in a signed 32-bit number; a longer one fires at once.
const MAX_TIMER_MS = 2 ** 31 - 1

/**
 * Runs `probe` once when the token's own expiry has passed: at the moment it passes, or, if the tab was asleep then (timers pause), as soon as the tab is
 * visible again. The probe is one ordinary authenticated call: the SERVER decides. A 401 signs the user out with the session-expired message (api/axios.ts);
 * a 200 (a device clock that runs ahead, or a key the server still accepts) changes nothing. Nothing is signed out on the local clock alone.
 * Returns the function that stops watching.
 */
export function watchTokenExpiry(token: string | null, probe: () => void, now: () => number = Date.now, leadMs = 0): () => void {
  const expiry = tokenExpiryMs(token)
  if (expiry === null) return () => {}
  // leadMs > 0 fires that long BEFORE the expiry (used to renew the token while it is still valid).
  const exp = expiry - leadMs
  let done = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const fire = () => {
    if (done) return
    done = true
    stop()
    probe()
  }
  const check = () => {
    if (done) return
    if (now() >= exp) fire()
  }
  const onVisible = () => {
    if (document.visibilityState === 'visible') check()
  }
  const arm = () => {
    const wait = exp - now()
    if (wait <= 0) return fire()
    timer = setTimeout(() => (now() >= exp ? fire() : arm()), Math.min(wait, MAX_TIMER_MS))
  }
  function stop() {
    if (timer !== undefined) clearTimeout(timer)
    document.removeEventListener('visibilitychange', onVisible)
  }
  document.addEventListener('visibilitychange', onVisible)
  arm()
  return () => {
    done = true
    stop()
  }
}
