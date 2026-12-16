import { fapiGet } from '../../api/fapiEnvelope'

// The leave request card on GET holiday/fapi/card.php?id=N (API #493, 4 Dec 2026), replacing the scraped holiday/card.php. The backend
// compared 6 cards on its whtest clone with the classic page: same labels, values, order and buttons. `card.fields` lists the classic
// rows in order as {key, label}; the values are the card's own properties. Only the keys fk_user and type are printed in the API document
// (the rest is trimmed) and newecuenta holds no leave request (4 Dec 2026), so the key -> value rules below beyond those two are not
// verified on a real card: a key without a rule shows the card property of the same name.
export interface LeaveCardField {
  label: string
  value: string
}

export interface LeaveCard {
  ref: string
  status: string
  fields: LeaveCardField[]
}

interface FapiPerson {
  name?: string | null
}

type FapiLeaveCard = Record<string, unknown> & {
  ref?: string | null
  status_label?: string | null
  fields?: Array<{ key: string; label: string }>
}

const person = (v: unknown) => (v && typeof v === 'object' ? String((v as FapiPerson).name ?? '') : '')

// "2026-12-24" -> "12/24/2026": the instance's date format (mm/dd, as the rest of the users area).
function usDate(v: unknown): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(String(v ?? ''))
  if (!m) return String(v ?? '')
  return `${m[2]}/${m[3]}/${m[1]}${m[4] ? ` ${m[4]}:${m[5]}` : ''}`
}

const withHalf = (date: unknown, half: unknown) => [usDate(date), half ? `(${String(half)})` : ''].filter(Boolean).join(' ')

export function leaveFieldValue(card: FapiLeaveCard, key: string): string {
  switch (key) {
    case 'fk_user':
      return person(card.user)
    case 'type':
      return String(card.type_label ?? '')
    case 'date_debut':
      return withHalf(card.date_debut, card.start_half_label)
    case 'date_fin':
      return withHalf(card.date_fin, card.end_half_label)
    case 'fk_user_create':
      return person(card.user_create)
    case 'fk_validator':
      return person(card.validator)
  }
  const v = card[key]
  if (v == null) return ''
  if (typeof v === 'object') return person(v)
  return /^date_/.test(key) ? usDate(v) : String(v)
}

export function mapLeaveCard(card: FapiLeaveCard): LeaveCard {
  return {
    ref: String(card.ref ?? ''),
    status: String(card.status_label ?? ''),
    fields: (card.fields ?? []).map((f) => ({ label: f.label, value: leaveFieldValue(card, f.key) })),
  }
}

// 404 "Leave request not found" for an unknown id, 403 without the right: fapiGet turns both into the error text.
export async function loadLeaveCard(id: string, signal?: AbortSignal): Promise<LeaveCard> {
  const d = await fapiGet<{ card?: FapiLeaveCard }>('/holiday/fapi/card.php', { id }, signal)
  if (!d?.card) throw new Error('Leave request not found.')
  return mapLeaveCard(d.card)
}
