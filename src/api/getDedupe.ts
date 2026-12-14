import axios, { type AxiosAdapter, type AxiosResponse } from 'axios'

// One request per identical GET at a time.
//
// Two parts of the page asking for the same URL in the same moment (a header and a card both needing the user list, React StrictMode mounting a page
// twice in development, a query and a prefetch) used to send the request twice. Here the second caller joins the request that is already on its way and
// both receive its answer. Only requests in flight are shared: once an answer has arrived the next call goes to the server again, so nothing can be stale.
//
// A caller's AbortSignal only cancels that caller's wait: the shared request is not aborted, because another page may still be waiting for it. (This is also
// why the red `net::ERR_ABORTED` row of the first StrictMode mount is gone: nothing is cancelled on the network.)

type Adapter = AxiosAdapter

function keyOf(config: Parameters<Adapter>[0]): string | null {
  if ((config.method ?? 'get').toLowerCase() !== 'get') return null
  // Streams, files and progress callbacks are not shared.
  if (config.responseType && config.responseType !== 'json' && config.responseType !== 'text') return null
  if (config.onDownloadProgress) return null
  const auth = String(config.headers?.['X-API-Key'] ?? config.headers?.get?.('X-API-Key') ?? '')
  return `${axios.getUri(config)}|${auth}|${config.withCredentials ? 'c' : ''}`
}

function waitFor(shared: Promise<AxiosResponse>, config: Parameters<Adapter>[0]): Promise<AxiosResponse> {
  // Each caller gets its own response object (the raw body is parsed by each caller's own transform).
  const own = shared.then((res) => ({ ...res, config }))
  const signal = config.signal as AbortSignal | undefined
  if (!signal) return own
  if (signal.aborted) return Promise.reject(new axios.CanceledError(undefined, config))
  return new Promise<AxiosResponse>((resolve, reject) => {
    const onAbort = () => reject(new axios.CanceledError(undefined, config))
    signal.addEventListener('abort', onAbort, { once: true })
    own.then(
      (res) => {
        signal.removeEventListener('abort', onAbort)
        resolve(res)
      },
      (err) => {
        signal.removeEventListener('abort', onAbort)
        reject(err)
      },
    )
  })
}

export function createDedupeAdapter(base: Adapter): Adapter {
  const pending = new Map<string, Promise<AxiosResponse>>()
  return (config) => {
    const key = keyOf(config)
    if (!key) return base(config)
    let shared = pending.get(key)
    if (!shared) {
      // The shared request carries no signal of its own (see the note at the top).
      shared = base({ ...config, signal: undefined })
      const done = () => {
        if (pending.get(key) === shared) pending.delete(key)
      }
      shared.then(done, done)
      pending.set(key, shared)
    }
    return waitFor(shared, config)
  }
}

export const dedupeGetAdapter: Adapter = createDedupeAdapter((config) => axios.getAdapter(axios.defaults.adapter)(config))
