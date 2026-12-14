import { useMutation, useQueryClient } from '@tanstack/react-query'
import { fapiPost } from '../../api/fapiEnvelope'
import { setTicketStatus } from './tickets.queries'
import { ticketTabKey } from './ticketTabs.data'

// After a write in a tab, that tab's list is read again.
function useTabRefresh(id: string | undefined, tab: string) {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: ticketTabKey(id, tab) })
}

// The ticket card's writes on key-authenticated ticket/fapi (4 Dec 2026), replacing the classic card / contact / document / followup / chat
// pages and their CSRF token (the same Ticket class calls; 422 / 409 / 403 with the reason before any write, which fapiPost turns into the
// error text):
//   card.php      action=reopen | close | delete | assign_user | setsubject       (API #500)
//   contact.php   action=addcontact                                              (API #502)
//   document.php  action=upload (multipart userfile[]) | link                    (API #503)
//   followup.php  action=add_followup                                            (API #504)
//   chat.php      action=add_chat_message                                        (API #501)
// The backend compared each with the classic action on its whtest clone. None was run on newecuenta (it holds no ticket).
// Not built here: "Send Email" (the mail-compose form), "Create Job Card" and the Type / Ticket group / Severity editors (card.php
// change_property exists now; the editors are not built).

const T = '/ticket/fapi'
const ticketPost = (file: string, id: string | undefined, body: Record<string, unknown>) => fapiPost(`${T}/${file}`, { id: Number(id), ...body })

function invalidateTicket(queryClient: ReturnType<typeof useQueryClient>, id: string | undefined) {
  queryClient.invalidateQueries({ queryKey: ['tickets', 'detail', id] })
  queryClient.invalidateQueries({ queryKey: ['tickets', 'list'] })
  queryClient.invalidateQueries({ queryKey: ['tickets', 'stats'] })
}

// ── Status / assignment / subject (ticket tab) ──────────────────────────

// ticket/fapi/status.php?action=set_status (API #396): powers the 4 status pills (Read=1, Assigned=2, In Progress=3, "Waiting for feedback"=5).
// A closed or cancelled ticket answers 409; reopening it is useReopenTicket below.
export function useChangeTicketStatus(id: string | undefined, trackId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (newStatus: number) => {
      await setTicketStatus(trackId ?? '', newStatus)
    },
    onSuccess: () => invalidateTicket(queryClient, id),
  })
}

// reopen (ticket.manage): the status returns to its assigned / unread state depending on the assignee; 409 for an open ticket.
export function useReopenTicket(id: string | undefined, _trackId?: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => ticketPost('card.php', id, { action: 'reopen' }),
    onSuccess: () => invalidateTicket(queryClient, id),
  })
}

export function useCloseTicket(id: string | undefined, _trackId?: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => ticketPost('card.php', id, { action: 'close' }),
    onSuccess: () => invalidateTicket(queryClient, id),
  })
}

export function useDeleteTicket(id: string | undefined, _trackId?: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => ticketPost('card.php', id, { action: 'delete' }),
    onSuccess: () => invalidateTicket(queryClient, id),
  })
}

// Assigning a user also flips the status to Assigned and swaps the SUPPORTTEC contact server-side; fk_user_assign 0 unassigns.
export function useAssignTicketUser(id: string | undefined, _trackId?: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (userId: string) => ticketPost('card.php', id, { action: 'assign_user', fk_user_assign: Number(userId) || 0 }),
    onSuccess: () => invalidateTicket(queryClient, id),
  })
}

export function useUpdateTicketSubject(id: string | undefined, _trackId?: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (subject: string) => ticketPost('card.php', id, { action: 'setsubject', subject }),
    onSuccess: () => invalidateTicket(queryClient, id),
  })
}

// ── Contacts/Addresses tab ───────────────────────────────────────────────
// 409 "This contact is already defined as contact for this type" for a duplicate.
export function useAddTicketUserContact(id: string | undefined, _trackId?: string | undefined) {
  const refresh = useTabRefresh(id, 'contacts')
  return useMutation({
    onSuccess: refresh,
    mutationFn: (userId: string) => ticketPost('contact.php', id, { action: 'addcontact', source: 'internal', userid: Number(userId), typecontact: 'SUPPORTTEC' }),
  })
}

// ── Linked Files tab ─────────────────────────────────────────────────────
// 409 for a file name that exists already.
export function useUploadTicketDocument(id: string | undefined) {
  const refresh = useTabRefresh(id, 'documents')
  return useMutation({
    onSuccess: refresh,
    mutationFn: async (file: File) => {
      const body = new FormData()
      body.set('action', 'upload')
      body.set('userfile[]', file)
      await fapiPost(`${T}/document.php`, body, { id })
    },
  })
}
export function useLinkTicketDocument(id: string | undefined) {
  const refresh = useTabRefresh(id, 'documents')
  return useMutation({
    onSuccess: refresh,
    mutationFn: (input: { link: string; label: string }) => ticketPost('document.php', id, { action: 'link', link: input.link, label: input.label }),
  })
}

// ── Follow-up tab (llx_ticket_followup) ─────────────────────────────────
export const WORK_STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'working', label: 'Working' },
  { value: 'hold', label: 'On Hold' },
  { value: 'done', label: 'Done' },
] as const
export const PROCESSING_STATUS_OPTIONS = [
  { value: 'todo', label: 'To Do' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'review', label: 'Review' },
  { value: 'completed', label: 'Completed' },
] as const

export interface AddFollowupInput {
  taskTitle: string
  description: string
  assignedUserId: string
  taskDeadline: string
  ticketTag: string
  workStatus: string
  processingStatus: string
}
// 422 for an empty title + description or a deadline not in YYYY-MM-DD.
export function useAddTicketFollowup(id: string | undefined, _trackId?: string | undefined) {
  const refresh = useTabRefresh(id, 'followups')
  return useMutation({
    onSuccess: refresh,
    mutationFn: (input: AddFollowupInput) =>
      ticketPost('followup.php', id, {
        action: 'add_followup',
        task_title: input.taskTitle,
        followup_description: input.description,
        fk_assigned_user: Number(input.assignedUserId) || 0,
        task_deadline: input.taskDeadline,
        ticket_tag: input.ticketTag,
        work_status: input.workStatus,
        processing_status: input.processingStatus,
      }),
  })
}

// ── Chat tab ─────────────────────────────────────────────────────────────
// The same agenda rows (TICKET_MSG / TICKET_MSG_PRIVATE) as the card's messages, without sending a mail; 409 on a closed ticket.
export function useAddChatMessage(id: string | undefined, _trackId?: string | undefined) {
  const refresh = useTabRefresh(id, 'chat')
  return useMutation({
    onSuccess: refresh,
    mutationFn: (input: { message: string; private: boolean }) =>
      ticketPost('chat.php', id, { action: 'add_chat_message', chat_message: input.message, private_message: input.private ? 1 : 0 }),
  })
}
