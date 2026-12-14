import { registerCacheReset } from '../utils/resetCaches'

// A read that is kept in memory for a while and shared by everyone who asks for it.
//
// For lists that hardly change and that many screens need (the users of the instance, the payment modes and bank accounts of the invoice form, ...):
// the first caller reads it from the server, every other caller, also one that starts while the read is still running, gets that answer, until `ttlMs`
// has passed or `clear()` is called (after a change, on sign-out). A failed read is not kept.
export function keptRead<T>(ttlMs: number, load: () => Promise<T>): { get: () => Promise<T>; clear: () => void } {
  let kept: { at: number; value: Promise<T> } | null = null
  const clear = () => {
    kept = null
  }
  registerCacheReset(clear)
  return {
    get: () => {
      if (kept && Date.now() - kept.at < ttlMs) return kept.value
      const value = load()
      const entry = { at: Date.now(), value }
      kept = entry
      value.catch(() => {
        if (kept === entry) kept = null
      })
      return value
    },
    clear,
  }
}
