import axios, { type AxiosAdapter, type AxiosResponse } from 'axios'

// At most a few API requests on the network at a time.
//
// A browser opens only 6 connections to one host over HTTP/1.1, and the app's own code (the lazy page files) comes from the same host as the API
// (the Vite proxy, or a same-origin deployment). Measured 15 Dec 2026: the Home dashboard starts 44 requests at once, some take 4-7 s on newecuenta,
// and the page files the next click needs waited ~3.6 s behind them, so the app looked frozen. With the API held to 4 requests, 2 connections stay
// free for page files. Requests wait their turn in order; nothing is dropped.

export const MAX_API_REQUESTS = 4

export function createRequestLimit(base: AxiosAdapter, max = MAX_API_REQUESTS): AxiosAdapter {
  let running = 0
  const queue: Array<() => void> = []
  const next = () => {
    running--
    queue.shift()?.()
  }
  return (config) =>
    new Promise<AxiosResponse>((resolve, reject) => {
      const signal = config.signal as AbortSignal | undefined
      if (signal?.aborted) {
        reject(new axios.CanceledError(undefined, config))
        return
      }
      const run = () => {
        signal?.removeEventListener('abort', leave)
        running++
        base(config).then(
          (res) => {
            next()
            resolve(res)
          },
          (err) => {
            next()
            reject(err)
          },
        )
      }
      // a caller that gives up while waiting (page left) leaves the queue at once and never uses a slot
      function leave() {
        const at = queue.indexOf(run)
        if (at >= 0) queue.splice(at, 1)
        reject(new axios.CanceledError(undefined, config))
      }
      if (running < max) run()
      else {
        queue.push(run)
        signal?.addEventListener('abort', leave, { once: true })
      }
    })
}
