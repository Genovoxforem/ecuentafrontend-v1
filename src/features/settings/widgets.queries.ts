import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'
import type { WidgetsPage } from './widgetsParser'

// Setup > Widgets: admin/fapi/boxes.php (updated 3 Dec 2026, key-authenticated). The GET is rebuilt on the classic InfoBox::listBoxes: translated
// titles, widgets of disabled modules hidden, the real positions and order, maxLines and fileCache (newecuenta: 4 available / 14 active, equal to the
// classic page). POST action=activate (boxes [{box_def_id, position}]) | disable (rowid) | switch (switchfrom, switchto) | settings
// (MAIN_BOXES_MAXLINES, MAIN_ACTIVATE_FILECACHE) answers the same widgets_page. The classic admin/boxes.php page is no longer read or posted to.

const PATH = '/admin/fapi/boxes.php'
const KEY = ['settings', 'widgets'] as const

interface FapiBoxes {
  active: Array<{ id: number; box_def_id: number }>
  widgets_page: Omit<WidgetsPage, 'maxLines' | 'fileCache'> & { maxLines: string | number | null; fileCache: string | number | null }
}

const toPage = (w: FapiBoxes['widgets_page']): WidgetsPage => ({
  ...w,
  token: '',
  maxLines: w.maxLines === null || w.maxLines === undefined ? '' : String(w.maxLines),
  fileCache: w.fileCache === null || w.fileCache === undefined ? null : String(w.fileCache),
})

const fetchFapi = () => fapiGet<FapiBoxes>(PATH)
const fetchPage = async (): Promise<WidgetsPage> => toPage((await fetchFapi()).widgets_page)

export function useWidgetsPage() {
  return useQuery({ queryKey: KEY, queryFn: fetchPage, staleTime: 1000 * 30 })
}

const send = (action: string, body: Record<string, unknown>) => fapiPost<unknown>(PATH, { action, ...body }, { action })

// "Activate": every widget picked, with the page it goes on.
export function useActivateWidgets() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (picks: { boxId: string; position: string; label: string }[]) => {
      await send('activate', { boxes: picks.map((p) => ({ box_def_id: Number(p.boxId), position: p.position })) })
      const activeDefs = new Set((await fetchFapi()).active.map((a) => String(a.box_def_id)))
      const missing = picks.filter((p) => !activeDefs.has(p.boxId))
      if (missing.length > 0) throw new Error(`The backend did not activate: ${missing.map((m) => m.label).join(', ')}.`)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  })
}

export function useDisableWidget() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (rowId: string) => {
      await send('disable', { rowid: Number(rowId) })
      if ((await fetchFapi()).active.some((a) => String(a.id) === rowId)) throw new Error('The backend did not disable this widget.')
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  })
}

// The up/down arrows swap the default order of two neighbouring widgets.
export function useMoveWidget() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ fromRowId, toRowId }: { fromRowId: string; toRowId: string }) => {
      await send('switch', { switchfrom: Number(fromRowId), switchto: Number(toRowId) })
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  })
}

// The "Other" form: max lines per widget, and the file cache switch where the page has it.
export function useSaveWidgetSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ maxLines, fileCache }: { maxLines: string; fileCache: string | null }) => {
      const current = await fetchPage()
      // an untouched box must not overwrite the stored value with a blank
      const lines = maxLines === '' ? current.maxLines : maxLines
      await send('settings', { MAIN_BOXES_MAXLINES: lines, ...(fileCache !== null ? { MAIN_ACTIVATE_FILECACHE: fileCache } : {}) })
      if ((await fetchPage()).maxLines !== lines) throw new Error('The backend did not save these settings.')
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  })
}
