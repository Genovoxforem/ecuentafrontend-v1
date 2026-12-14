import { fapiGet, fapiPost } from '../../api/fapiEnvelope'

// The bell's list and its close button on core/fapi/notifications.php (API #539, 5 Dec 2026). It replaces the classic notification_ajax_modern.php
// (getnoti / dismiss_notification), which was removed on the server on 23 Nov 2026 and answers 404; the classic bell now reads notification_api.php, and
// the fapi is its port: the inbox of the key's user and entity (unread first, newest first), the same sub-tab filters.
//   GET  ?type=|all|1..5 [&limit=50 &offset=0 &unread_only=1 ...] -> { items: [{ id, type, unread, text, url, title, message, date, ... }], count, total, limit, offset }
//   POST { action: 'dismiss', id } -> { updated, item }   (the close button = archive; an id that is not the caller's answers 404, nothing written)

export interface NotificationItem {
  id: string
  type: string
  unread: boolean
  text: string
  // The link the backend gave for the item (resolve it with resolveLegacyRoute before using it — never link a backend page directly).
  href: string | null
}

interface RawNotification {
  id: number | string
  type?: string | null
  unread?: boolean | number | string | null
  is_read?: boolean | number | string | null
  text?: string | null
  title?: string | null
  message?: string | null
  url?: string | null
}

const truthy = (v: unknown) => v === true || v === 1 || v === '1'

export function mapNotificationItem(n: RawNotification): NotificationItem {
  const text = (n.text ?? '').trim() || [n.title, n.message].filter(Boolean).join(' — ')
  return {
    id: String(n.id),
    type: n.type ?? '',
    // `unread` is the classic drawer's class; `is_read` is the same fact the other way round
    unread: n.unread != null ? truthy(n.unread) : n.is_read != null ? !truthy(n.is_read) : false,
    text: text.replace(/\s+/g, ' ').trim(),
    href: n.url ? n.url : null,
  }
}

// type: '' (all) or the drawer's sub-tab value 1 Tasks / 2 Contracts / 3 Orders / 4 Invoices / 5 Other
export async function loadNotifications(type: string, signal?: AbortSignal): Promise<NotificationItem[]> {
  const d = await fapiGet<{ items?: RawNotification[] }>('/core/fapi/notifications.php', { ...(type ? { type } : {}), limit: 100 }, signal)
  return (d.items ?? []).map(mapNotificationItem)
}

export async function dismissNotification(item: Pick<NotificationItem, 'id' | 'type'>): Promise<void> {
  await fapiPost('/core/fapi/notifications.php', { action: 'dismiss', id: Number(item.id) || item.id, ...(item.type ? { type: item.type } : {}) })
}
