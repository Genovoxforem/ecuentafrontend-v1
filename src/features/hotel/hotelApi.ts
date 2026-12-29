import { useQuery } from '@tanstack/react-query'
import axios from 'axios'
import { fapi } from '../../api/axios'
import { requireJson } from '../salesOrders/orderApi'

// custom/hotel/fapi/api.php (API #681, round 21, live on newecuenta 29 Dec 2026): the Hotel Suite API with the X-API-Key. It takes the same
// ?r=<resource> reads and a=<action> writes as the Hotel Suite's own custom/hotel/api.php and answers the same JSON, unchanged (no
// {success, data} envelope: r=bookings is a bare array, r=me an object; an error is {"error": "..."} or {"ok": false, "error": "..."}).
// GET-checked 29 Dec 2026: r=bookings 21 rows, r=me, r=dashkpi; an unknown resource answers 404 {"error":"unknown resource"}; without a key
// 401 {"error":"auth"}. The classic session fallback (api.php with the cookie and the page TOKEN, the "Reconnect" password) is gone.
// The writes have not been run by the backend or here (live server).
const HOTEL_FAPI = '/custom/hotel/fapi/api.php'

function hotelError(e: unknown, fallback: string): Error {
  // the same wording as fapiEnvelope, so the error card tells a 404 ("not available") from a server error
  if (axios.isAxiosError(e)) {
    const body = e.response?.data as { error?: unknown; message?: unknown } | undefined
    const text = typeof body?.message === 'string' && body.message ? body.message : typeof body?.error === 'string' ? body.error : ''
    return Object.assign(new Error(text || `Backend returned ${e.response?.status ?? 'no response'}.`), { httpStatus: e.response?.status })
  }
  return e instanceof Error ? e : new Error(fallback)
}

// resource may carry its own parameters ("calendar&start=…&days=…"), already encoded by the caller, so the URL is built as text.
export async function hotelGet<T>(resource: string): Promise<T> {
  let data: T & { error?: string }
  try {
    data = requireJson(await fapi.get<T & { error?: string }>(`${HOTEL_FAPI}?r=${resource}`)).data
  } catch (e) {
    throw hotelError(e, 'The Hotel API did not answer')
  }
  if (data && typeof data === 'object' && !Array.isArray(data) && 'error' in data && data.error) throw new Error(String(data.error))
  return data
}

// The Hotel Suite page needed its per-session TOKEN for every write; with the API key there is none. The pages still wait for a "token"
// before enabling their buttons, so this answers a fixed placeholder at once (it is never sent).
export function useHotelToken() {
  return useQuery({
    queryKey: ['hotel', 'token'],
    queryFn: async (): Promise<string> => 'fapi-key',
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

async function postForm(fd: FormData): Promise<HotelApiOk> {
  let data: HotelApiOk | HotelApiErr
  try {
    data = requireJson(await fapi.post<HotelApiOk | HotelApiErr>(HOTEL_FAPI, fd)).data
  } catch (e) {
    throw hotelError(e, 'The Hotel API refused the request')
  }
  if (!data?.ok) throw new Error(('error' in data && data.error) || 'The backend rejected the request.')
  return data as HotelApiOk
}

// `_token` is kept so the screens need no change; the API key authenticates the write.
export async function hotelPost(action: string, fields: Record<string, string | number | undefined>, _token?: string): Promise<HotelApiOk> {
  const fd = new FormData()
  fd.append('a', action)
  for (const [k, v] of Object.entries(fields)) {
    if (v !== undefined) fd.append(k, String(v))
  }
  return postForm(fd)
}

// Same as hotelPost but sends a File (FormData.append(name, Blob) is a distinct overload hotelPost's string-only fields type can't express).
export async function hotelPostFile(action: string, fields: Record<string, string | number | undefined>, file: File, fileFieldName: string, _token?: string): Promise<HotelApiOk> {
  const fd = new FormData()
  fd.append('a', action)
  for (const [k, v] of Object.entries(fields)) {
    if (v !== undefined) fd.append(k, String(v))
  }
  fd.append(fileFieldName, file)
  return postForm(fd)
}
