import { useMutation, useQuery } from '@tanstack/react-query'
import { fapi } from '../../api/axios'
import { fapiGet } from '../../api/fapiEnvelope'

// "Generate visit cards" (classic adherents/cartes/carte.php) on adherents/fapi/cards.php (API #483, 3 Dec 2026; M-5):
//   GET  -> {module_enabled, card_formats [{value, label, default}] ("none" -1 first), card_default, label_formats, label_default ("L7163"),
//           modes [{value, label, format_field, requires?}], texts, eligible_members}
//   POST {mode: card | cardlogin | label, model, login?} -> the PDF (application/pdf + Content-Disposition), or 422 with the classic reason
//           (no format, no login, "Record not found." for an unknown login); 409 with the Members module off.
// The backend compared the PDFs with the classic builds on its whtest clone; nothing was built on newecuenta (0 eligible members).

export interface CardFormat {
  value: string
  label: string
}

export interface CardFormOptions {
  moduleEnabled: boolean
  cardFormats: CardFormat[]
  cardDefault: string
  labelFormats: CardFormat[]
  labelDefault: string
  eligibleMembers: number
}

const PATH = '/adherents/fapi/cards.php'

interface FapiCards {
  module_enabled?: boolean
  card_formats: Array<{ value: string; label: string }>
  card_default: string | null
  label_formats: Array<{ value: string; label: string }>
  label_default: string | null
  eligible_members?: number
}

// The "none" choice (-1) is the select's blank first entry: its value becomes '' so "no format" is caught before the build.
const formats = (list: FapiCards['card_formats']): CardFormat[] => list.map((f) => ({ value: f.value === '-1' ? '' : f.value, label: f.label }))

export function mapCardOptions(d: FapiCards): CardFormOptions {
  return {
    moduleEnabled: d.module_enabled !== false,
    cardFormats: formats(d.card_formats),
    cardDefault: d.card_default ?? '',
    labelFormats: formats(d.label_formats),
    labelDefault: d.label_default ?? '',
    eligibleMembers: Number(d.eligible_members) || 0,
  }
}

export function useCardFormOptions() {
  return useQuery({ queryKey: ['members', 'cardFormOptions'], queryFn: async () => mapCardOptions(await fapiGet<FapiCards>(PATH)), staleTime: 0 })
}

export interface BuildCardsInput {
  mode: 'card' | 'cardlogin' | 'label'
  format: string
  login?: string
}

// The refusal of a build comes as JSON inside the blob answer.
async function refusalText(e: unknown): Promise<string> {
  const data = (e as { response?: { data?: unknown; status?: number } }).response?.data
  if (data instanceof Blob) {
    try {
      const body = JSON.parse(await data.text()) as { message?: string; errors?: Record<string, unknown> }
      const reasons = body.errors && typeof body.errors === 'object' ? Object.values(body.errors).map(String) : []
      return [body.message, ...reasons.filter((r) => r !== body.message)].filter(Boolean).join('\n')
    } catch {
      /* not JSON */
    }
  }
  return e instanceof Error ? e.message : 'The document was not built.'
}

// Builds the document and hands the PDF to the browser as a download.
export function useBuildCards() {
  return useMutation({
    mutationFn: async (i: BuildCardsInput): Promise<void> => {
      if (!i.format) throw new Error('Select the format of the cards page first.')
      if (i.mode === 'cardlogin' && !i.login?.trim()) throw new Error('Enter the login of the member.')
      const body = { mode: i.mode, model: i.format, ...(i.mode === 'cardlogin' ? { login: i.login!.trim() } : {}) }
      let res
      try {
        res = await fapi.post<Blob>(PATH, body, { responseType: 'blob', timeout: 120000 })
      } catch (e) {
        throw new Error(await refusalText(e))
      }
      if (!/pdf/i.test(String(res.headers?.['content-type'] ?? ''))) throw new Error((await refusalText({ response: { data: res.data } })) || 'The backend did not return a document.')
      const name = /filename="?([^";]+)"?/i.exec(String(res.headers?.['content-disposition'] ?? ''))?.[1] ?? (i.mode === 'label' ? 'address-sheets.pdf' : 'business-cards.pdf')
      const url = URL.createObjectURL(res.data)
      const a = document.createElement('a')
      a.href = url
      a.download = name
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    },
  })
}
