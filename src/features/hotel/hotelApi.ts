import { useQuery } from '@tanstack/react-query'
import { looksLikeLegacyLoginPageText, NOT_SIGNED_IN_MESSAGE } from '../../shared/legacyHtmlFetch'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'
import { isMissingRoute } from '../salesOrders/orderApi'

// custom/hotel/fapi/api.php: the key-authenticated wrapper of api.php (pattern J of the backend guide: `data` is api.php's own JSON, unchanged, and a
// write needs no TOKEN because the API key authenticates). Not deployed on newecuenta yet (404, 28 Nov 2026), so every call tries it first and, on
// that 404, remembers it is missing and uses the classic api.php with the session cookie, exactly as before. Once the backend installs it, the Hotel
// pages stop needing the legacy session without another frontend change.
const HOTEL_FAPI = '/custom/hotel/fapi/api.php'
let hotelFapiMissing = false
async function viaFapi<T>(call: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false }> {
  if (hotelFapiMissing) return { ok: false }
  try {
    return { ok: true, value: await call() }
  } catch (e) {
    if (isMissingRoute(e)) {
      hotelFapiMissing = true
      return { ok: false }
    }
    throw e
  }
}

// custom/hotel/app.php — a separate "Hotel Suite" single-page app with its
// own JSON API: custom/hotel/api.php?r=<resource> (GET) and ?a=<action>
// (POST, needs the page's per-session TOKEN).

export async function hotelGet<T>(resource: string): Promise<T> {
  const f = await viaFapi(() => fapiGet<T & { error?: string }>(HOTEL_FAPI, { r: resource }))
  if (f.ok) {
    if (f.value && typeof f.value === 'object' && 'error' in f.value && f.value.error) throw new Error(String(f.value.error))
    return f.value
  }
  const res = await fetch(`/custom/hotel/api.php?r=${resource}`, { credentials: 'same-origin' })
  if (!res.ok) throw new Error(`Legacy backend returned ${res.status}.`)
  const text = await res.text()
  if (looksLikeLegacyLoginPageText(text)) throw new Error(NOT_SIGNED_IN_MESSAGE)
  const data = JSON.parse(text) as T & { error?: string }
  if (data && typeof data === 'object' && 'error' in data && data.error) throw new Error(String(data.error))
  return data
}

// The real per-session write token (confirmed stable across requests
// within one login session, embedded in app.php's own HTML as
// `TOKEN="..."`) — every a=<action> POST below requires it.
export function useHotelToken() {
  return useQuery({
    queryKey: ['hotel', 'token'],
    queryFn: async (): Promise<string> => {
      // with the fapi wrapper installed the API key authenticates the writes: no session token is needed
      // (a non-empty placeholder: the pages enable their buttons once a token is there; it is never sent)
      if ((await viaFapi(() => fapiGet<unknown>(HOTEL_FAPI, { r: 'me' }))).ok) return 'fapi-key'
      const res = await fetch('/custom/hotel/app.php', { credentials: 'same-origin' })
      if (!res.ok) throw new Error(`Legacy backend returned ${res.status}.`)
      const html = await res.text()
      if (looksLikeLegacyLoginPageText(html)) throw new Error(NOT_SIGNED_IN_MESSAGE)
      const m = /TOKEN="([0-9a-f]+)"/.exec(html)
      if (!m) throw new Error('Could not read the Hotel Suite session token.')
      return m[1]
    },
    staleTime: Infinity,
    gcTime: Infinity,
  })
}

export interface HotelApiOk {
  ok: true
  [key: string]: unknown
}
export interface HotelApiErr {
  ok?: false
  error?: string
}

export async function hotelPost(action: string, fields: Record<string, string | number | undefined>, token: string): Promise<HotelApiOk> {
  const fd = new FormData()
  fd.append('a', action)
  for (const [k, v] of Object.entries(fields)) {
    if (v !== undefined) fd.append(k, String(v))
  }
  const f = await viaFapi(() => fapiPost<HotelApiOk | HotelApiErr>(HOTEL_FAPI, fd))
  if (f.ok) {
    if (!f.value?.ok) throw new Error(('error' in f.value && f.value.error) || 'The backend rejected the request.')
    return f.value as HotelApiOk
  }
  fd.append('token', token)
  const res = await fetch('/custom/hotel/api.php', { method: 'POST', credentials: 'same-origin', body: fd })
  if (!res.ok) throw new Error(`Legacy backend returned ${res.status}.`)
  const text = await res.text()
  if (looksLikeLegacyLoginPageText(text)) throw new Error(NOT_SIGNED_IN_MESSAGE)
  const data = JSON.parse(text) as HotelApiOk | HotelApiErr
  if (!data.ok) throw new Error(('error' in data && data.error) || 'The legacy backend rejected the request.')
  return data as HotelApiOk
}

// Same as hotelPost but sends a File (FormData.append(name, Blob) is a
// distinct overload hotelPost's string-only fields type can't express).
export async function hotelPostFile(action: string, fields: Record<string, string | number | undefined>, file: File, fileFieldName: string, token: string): Promise<HotelApiOk> {
  const fd = new FormData()
  fd.append('a', action)
  for (const [k, v] of Object.entries(fields)) {
    if (v !== undefined) fd.append(k, String(v))
  }
  fd.append(fileFieldName, file)
  const f = await viaFapi(() => fapiPost<HotelApiOk | HotelApiErr>(HOTEL_FAPI, fd))
  if (f.ok) {
    if (!f.value?.ok) throw new Error(('error' in f.value && f.value.error) || 'The backend rejected the request.')
    return f.value as HotelApiOk
  }
  fd.append('token', token)
  const res = await fetch('/custom/hotel/api.php', { method: 'POST', credentials: 'same-origin', body: fd })
  if (!res.ok) throw new Error(`Legacy backend returned ${res.status}.`)
  const text = await res.text()
  if (looksLikeLegacyLoginPageText(text)) throw new Error(NOT_SIGNED_IN_MESSAGE)
  const data = JSON.parse(text) as HotelApiOk | HotelApiErr
  if (!data.ok) throw new Error(('error' in data && data.error) || 'The legacy backend rejected the request.')
  return data as HotelApiOk
}
