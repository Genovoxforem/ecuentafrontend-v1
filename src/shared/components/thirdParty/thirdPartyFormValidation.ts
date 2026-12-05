import axios from 'axios'

// The server's TPIN rule (societe/fapi/create.php and update.php, fapi_soc_tpin_errors(), 1 Dec 2026): exactly 10 digits for a Zambian third party, required for a
// Zambian third party when ZRA is on and the TPIN is mandatory; a foreign tax id is not format-checked. The form checks the same before sending.
export function validateTpin(value: string, required = false, zambian = true): string | null {
  const tpin = value.trim()
  if (!tpin) return required && zambian ? 'Tpin is required.' : null
  if (!zambian) return null
  return /^\d{10}$/.test(tpin) ? null : 'Must be exactly 10 digits'
}

export function isZambia(countryLabel: string | undefined): boolean {
  return /zambia/i.test(countryLabel ?? '')
}

// A refusal of societe/fapi/create.php / update.php: 422 with `errors.tpin[]` for a TPIN the server refuses (wrong format, missing, already used) and nothing
// written; otherwise the answer's message. `field` says which step to show.
export function serverError(err: unknown): { message: string; field?: 'tpin' } {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { message?: string; errors?: Record<string, string[] | string> } | undefined
    const tpin = data?.errors?.tpin
    if (tpin) return { message: Array.isArray(tpin) ? tpin.join(' ') : String(tpin), field: 'tpin' }
    if (err.response?.status === 415) return { message: 'The logo must be an image file.' }
    if (err.response?.status === 413) return { message: 'The logo file is too large.' }
    if (typeof data?.message === 'string') return { message: data.message }
  }
  return { message: err instanceof Error ? err.message : 'The request failed.' }
}
