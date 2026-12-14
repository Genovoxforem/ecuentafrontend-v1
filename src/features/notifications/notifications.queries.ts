import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { useAuth } from '../auth/AuthContext'
import { readSessionCache, writeSessionCache } from '../../utils/sessionCache'
import { dismissNotification, loadNotifications, type NotificationItem } from './notifications.data'

export type { NotificationItem }

// The legacy navbar bell's own sub-tabs, with the `type` value each one sends.
export const NOTIFICATION_FILTERS = [
  { type: '', label: 'All' },
  { type: '1', label: 'Tasks' },
  { type: '2', label: 'Contracts' },
  { type: '3', label: 'Orders' },
  { type: '4', label: 'Invoices' },
  { type: '5', label: 'Other' },
] as const

// core/fapi/notification_count.php (built by the backend 26 Nov 2026 from notification_count_ajax.php; key authenticated, so it also works from the deployed
// origin): the number on the bell, {count}. Checked live on newecuenta, 26 Nov 2026: 0, as the classic count for the same user. Asked once per sign-in (kept for the browser
// session), not on a timer and not on every page; opening the bell panel loads the real list.
export function useNotificationCount() {
  const { user } = useAuth()
  const cacheKey = `notifcount:${user?.id}`
  return useQuery({
    queryKey: ['notifications', 'count', user?.id],
    queryFn: async (): Promise<number> => {
      const d = await fapiGet<{ count: number | string }>('/core/fapi/notification_count.php')
      const n = Number(d.count)
      const count = Number.isFinite(n) ? n : 0
      writeSessionCache(cacheKey, count)
      return count
    },
    enabled: !!user,
    initialData: () => readSessionCache<number>(cacheKey),
    staleTime: Infinity,
  })
}

// core/fapi/notifications.php (API #539): the panel's own list, for one sub-tab. (The classic notification_ajax_modern.php was removed on the server.)
export function useNotifications(type: string) {
  return useQuery({
    queryKey: ['notifications', 'list', type],
    queryFn: ({ signal }): Promise<NotificationItem[]> => loadNotifications(type, signal),
    staleTime: 0,
  })
}

// The panel's × (archive) on core/fapi/notifications.php action=dismiss.
export function useDismissNotification() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (item: Pick<NotificationItem, 'id' | 'type'>) => dismissNotification(item),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
    },
  })
}

// ── Chat (ticket conversations) — ticket/fapi/chat_list.php (H-2, 9 Dec 2026) ───────────────────
// Replaces the classic ticket_chat_ajax.php (get_chat_list / get_chat_count). Field names are the ones the legacy bell's own renderChatList() reads.
// Checked live on newecuenta, 9 Dec 2026: the list answers {customers: [], total_count: 0} and ?action=count answers {count: 0} (no open chats there, so
// the row fields below follow the classic answer and have not been seen on a real row).

export interface ChatTicket {
  trackId: string
  ref: string
  subject: string
  lastMessage: string
  relativeTime: string
  unreadCount: number
}

export interface ChatCustomer {
  customerId: string
  name: string
  unreadCount: number
  tickets: ChatTicket[]
}

interface FapiChatList {
  customers?: {
    customer_id: string | number
    customer_name: string
    total_messages: number
    tickets: { track_id: string; ticket_ref: string; subject: string; last_message: string; relative_time: string; message_count: number }[]
  }[]
  total_count?: number
}

export function useChatList() {
  return useQuery({
    queryKey: ['notifications', 'chat', 'list'],
    queryFn: async (): Promise<ChatCustomer[]> => {
      const d = await fapiGet<FapiChatList>('/ticket/fapi/chat_list.php')
      return (d.customers ?? []).map((c) => ({
        customerId: String(c.customer_id),
        name: c.customer_name,
        unreadCount: Number(c.total_messages) || 0,
        tickets: (c.tickets ?? []).map((t) => ({
          trackId: t.track_id,
          ref: t.ticket_ref,
          subject: t.subject,
          lastMessage: t.last_message,
          relativeTime: t.relative_time,
          unreadCount: Number(t.message_count) || 0,
        })),
      }))
    },
    staleTime: 0,
  })
}

// ticket/fapi/chat_list.php?action=count — the number on the bell panel's Chat tab.
export function useChatCount() {
  return useQuery({
    queryKey: ['notifications', 'chat', 'count'],
    queryFn: async (): Promise<number> => {
      const d = await fapiGet<{ count?: number | string }>('/ticket/fapi/chat_list.php', { action: 'count' })
      return Number(d.count) || 0
    },
    staleTime: Infinity,
    retry: false,
  })
}
