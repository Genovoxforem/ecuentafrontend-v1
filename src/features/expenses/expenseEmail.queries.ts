import { useQuery, useMutation } from '@tanstack/react-query'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'
import type { OrderEmailDefaults } from '../salesOrders/orderEmail'

// The expense report's "Send Email" (classic expensereport/card.php?action=presend / send: modelmail 'expensereport', trackid 'exp<id>') on
// expensereport/fapi since 4 Dec 2026, with the API key; the classic card page is no longer read or posted to.
//   GET  email_defaults.php?id=          -> {id, ref, sender_options [{value, label}], default_from_type, recipients [{email, name, type}],
//                                           default_subject, default_message, attached_file}   (read verified by the backend; 404 unknown report)
//   POST email.php?action=send&id=       {sendto, sendtocc, subject, message, fromtype, attach_doc} (+ attachments[] files) -> {id, ref, sendto,
//                                           trackid, sent}; 409 while the report is a draft, 422 missing sendto / subject / from.
// The send was written by the backend from the classic code and NOT run by it (it sends real mail); newecuenta has no expense report, so
// neither call was seen with a 200 answer: the first real send is the test.

export interface ExpenseEmailDefaults extends OrderEmailDefaults {
  // the classic form's preselected sender ("user" on the classic page)
  defaultFromType: string
}

interface FapiEmailDefaults {
  sender_options?: Array<{ value: string; label: string }>
  default_from_type?: string | null
  default_subject?: string | null
  default_message?: string | null
  attached_file?: string | { name?: string } | null
}

export function mapExpenseEmailDefaults(d: FapiEmailDefaults): ExpenseEmailDefaults {
  const file = d.attached_file
  return {
    token: '',
    returnUrl: '',
    senderOptions: (d.sender_options ?? []).map((o) => ({ value: String(o.value), label: String(o.label) })),
    defaultSubject: d.default_subject ?? '',
    defaultMessage: d.default_message ?? '',
    attachedFileName: typeof file === 'string' ? file : (file?.name ?? ''),
    defaultFromType: d.default_from_type ?? '',
  }
}

export function useExpenseEmailDefaults(id: string | undefined, enabled: boolean) {
  return useQuery<ExpenseEmailDefaults>({
    queryKey: ['expenses', 'card', id, 'emailDefaults'],
    queryFn: async () => mapExpenseEmailDefaults(await fapiGet<FapiEmailDefaults>('/expensereport/fapi/email_defaults.php', { id })),
    enabled: enabled && !!id,
    staleTime: 0,
    gcTime: 0,
  })
}

export interface SendExpenseEmailInput {
  id: string
  fromtype: string
  sendto: string
  sendtocc: string
  subject: string
  message: string
  // attach the report's generated document (the classic form attaches it when one exists)
  attachDoc: boolean
  attachments: File[]
}

export function expenseEmailBody(input: SendExpenseEmailInput): Record<string, unknown> | FormData {
  const fields = { id: Number(input.id), fromtype: input.fromtype, sendto: input.sendto, sendtocc: input.sendtocc, subject: input.subject, message: input.message, attach_doc: input.attachDoc ? 1 : 0 }
  if (input.attachments.length === 0) return fields
  const body = new FormData()
  for (const [k, v] of Object.entries(fields)) body.append(k, String(v))
  for (const file of input.attachments) body.append('attachments[]', file)
  return body
}

// A real SMTP send (not run against a real backend: see the header).
export function useSendExpenseEmail() {
  return useMutation({
    mutationFn: async (input: SendExpenseEmailInput) => fapiPost<{ sent?: boolean; sendto?: string }>('/expensereport/fapi/email.php', expenseEmailBody(input), { action: 'send', id: input.id }),
  })
}
