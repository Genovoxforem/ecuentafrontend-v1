import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'
import { loadPosSettings, posOn } from './posAdminShared'

// POS Admin > Other (classic takepos/admin/other.php): the notifications switch from takepos/fapi/settings.php, and the notification (WebSocket)
// service from takepos/fapi/websocket.php (API #476, admin only; replaces the classic-session takepos/admin/websocket_manage.php):
//   GET  -> {running, pid, port, server_file, file_exists, platform, node, other_process}
//   POST {action: start|stop|restart} -> 409 when refused (nothing ran, e.g. "WebSocket server is not running", or another node process holds the port),
//                                        424 when the action ran and failed. Start / restart were reviewed in code only by the backend.
export interface OtherSetup {
  socketioNotifications: boolean
  token: string
  port: string
  serverFile: string
}

interface FapiWebSocket {
  running: boolean
  pid: number
  port: number | string
  server_file: string
  file_exists?: boolean
  other_process?: boolean
}

const WS = '/takepos/fapi/websocket.php'

export function useOtherSetup() {
  return useQuery({
    queryKey: ['pos-admin', 'other-setup'],
    queryFn: async (): Promise<OtherSetup> => {
      const [s, ws] = await Promise.all([loadPosSettings(1), fapiGet<FapiWebSocket>(WS).catch(() => null)])
      return {
        socketioNotifications: posOn(s, 'ENABLE_SOCKETIO_NOTIFICATIONS'),
        token: '',
        port: ws ? String(ws.port ?? '') : '',
        serverFile: ws?.server_file ?? '',
      }
    },
    staleTime: 1000 * 15,
  })
}

export interface WebSocketStatus {
  running: boolean
  pid: number
}
export function useWebSocketStatus() {
  return useQuery({
    queryKey: ['pos-admin', 'websocket-status'],
    queryFn: async (): Promise<WebSocketStatus> => {
      const d = await fapiGet<FapiWebSocket>(WS)
      return { running: !!d.running, pid: Number(d.pid) || 0 }
    },
    staleTime: 1000 * 10,
    refetchInterval: 15000,
  })
}

export function useWebSocketAction() {
  const qc = useQueryClient()
  return useMutation({
    // a refusal (409) or a failed run (424) comes back from fapiPost as an error with the backend's message
    mutationFn: async (action: 'start' | 'stop' | 'restart') => fapiPost<{ success?: boolean; message?: string; running?: boolean }>(WS, { action }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['pos-admin', 'websocket-status'] }),
  })
}
