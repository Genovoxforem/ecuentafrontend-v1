import { useQuery } from '@tanstack/react-query'
import { fapi } from '../../api/axios'
import { fapiGet } from '../../api/fapiEnvelope'

// The lists of the ticket card's tabs on key-authenticated ticket/fapi (4 Dec 2026), replacing the classic tabs (contact.php, document.php,
// followup.php, chat.php), which had no JSON: before this the React tabs could only show what was added in the current browser session.
//   contact.php?id=   the contacts (Nature of Contact, Third-party, Users/Contacts, Contact type, Status)            API #502
//   document.php?id=  the attached files (download with ?action=download&name=) and the links                       API #503
//   followup.php?id=  the follow-up history, newest first                                                         API #504
//   chat.php?id=      the chat history (public / private, author, date, text), newest first                        API #501
// The backend compared each list with the classic tab on its whtest clone. newecuenta holds no ticket (4 Dec 2026): the lists were not seen
// on live data; the fields follow the API document's samples.

export const ticketTabKey = (id: string | number | undefined, tab: string) => ['tickets', 'tab', String(id ?? ''), tab]

const T = '/ticket/fapi'

export interface TicketContact {
  rowid: number
  nature: string
  thirdParty: string
  name: string
  type: string
  status: string
}

export function useTicketContacts(id: string | number | undefined) {
  return useQuery({
    queryKey: ticketTabKey(id, 'contacts'),
    queryFn: async ({ signal }): Promise<TicketContact[]> => {
      const d = await fapiGet<{
        items?: Array<{ rowid: number; nature?: string; thirdparty?: { name?: string } | null; contact?: { name?: string } | null; type?: { label?: string } | null; status?: { label?: string } | null }>
      }>(`${T}/contact.php`, { id }, signal)
      return (d.items ?? []).map((c) => ({
        rowid: c.rowid,
        nature: c.nature ?? '',
        thirdParty: c.thirdparty?.name ?? '',
        name: c.contact?.name ?? '',
        type: c.type?.label ?? '',
        status: c.status?.label ?? '',
      }))
    },
    enabled: !!id,
    retry: false,
  })
}

export interface TicketDocuments {
  files: Array<{ name: string; size: string; date: string }>
  links: Array<{ id: number; label: string; url: string; date: string }>
}

export function useTicketDocuments(id: string | number | undefined) {
  return useQuery({
    queryKey: ticketTabKey(id, 'documents'),
    queryFn: async ({ signal }): Promise<TicketDocuments> => {
      const d = await fapiGet<{
        files?: Array<{ name: string; size_text?: string | null; date?: string | null }>
        links?: Array<{ id: number; label?: string | null; url?: string | null; date?: string | null }>
      }>(`${T}/document.php`, { id }, signal)
      return {
        files: (d.files ?? []).map((f) => ({ name: f.name, size: f.size_text ?? '', date: (f.date ?? '').slice(0, 16) })),
        links: (d.links ?? []).map((l) => ({ id: l.id, label: l.label ?? '', url: l.url ?? '', date: (l.date ?? '').slice(0, 16) })),
      }
    },
    enabled: !!id,
    retry: false,
  })
}

// A ticket file with the key (the classic /document.php link needs the classic session), saved under its own name.
export async function downloadTicketFile(id: string | number, name: string): Promise<void> {
  const res = await fapi.get<Blob>(`${T}/document.php`, { params: { id, action: 'download', name }, responseType: 'blob' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(res.data)
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 4000)
}

export interface TicketFollowup {
  id: number
  title: string
  description: string
  tag: string
  workStatus: string
  processingStatus: string
  assignedTo: string
  deadline: string
  createdBy: string
  date: string
}

export function useTicketFollowups(id: string | number | undefined) {
  return useQuery({
    queryKey: ticketTabKey(id, 'followups'),
    queryFn: async ({ signal }): Promise<TicketFollowup[]> => {
      const d = await fapiGet<{
        items?: Array<{
          id: number
          title?: string | null
          description?: string | null
          tag?: string | null
          work_status?: { label?: string } | null
          processing_status?: { label?: string } | null
          assigned_to?: { name?: string } | null
          deadline_date?: string | null
          created_by?: { name?: string } | null
          datec?: string | null
        }>
      }>(`${T}/followup.php`, { id }, signal)
      return (d.items ?? []).map((f) => ({
        id: f.id,
        title: f.title ?? '',
        description: f.description ?? '',
        tag: f.tag ?? '',
        workStatus: f.work_status?.label ?? '',
        processingStatus: f.processing_status?.label ?? '',
        assignedTo: f.assigned_to?.name ?? '',
        deadline: f.deadline_date ?? '',
        createdBy: f.created_by?.name ?? '',
        date: (f.datec ?? '').slice(0, 16),
      }))
    },
    enabled: !!id,
    retry: false,
  })
}

export interface TicketChatMessage {
  id: number
  private: boolean
  author: string
  date: string
  text: string
}

export function useTicketChat(id: string | number | undefined) {
  return useQuery({
    queryKey: ticketTabKey(id, 'chat'),
    queryFn: async ({ signal }): Promise<TicketChatMessage[]> => {
      const d = await fapiGet<{ items?: Array<{ id: number; private?: boolean; author?: { name?: string } | null; date?: string | null; note?: string | null; label?: string | null }> }>(
        `${T}/chat.php`,
        { id },
        signal,
      )
      return (d.items ?? []).map((m) => ({ id: m.id, private: !!m.private, author: m.author?.name || 'System', date: (m.date ?? '').slice(0, 16), text: m.note || m.label || '' }))
    },
    enabled: !!id,
    retry: false,
  })
}
