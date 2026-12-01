import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { fetchLegacyDocument } from '../../shared/legacyHtmlFetch'
import { legacyAdminSend } from './legacyAdminRequest'
import { parseWidgetsPage, type WidgetsPage } from './widgetsParser'

// Setup > Widgets. Reading: admin/fapi/boxes.php (key-authenticated JSON, read-only: "activating / moving a dashboard widget stays on the classic admin/boxes.php").
// Every change is still the same request the classic page's own controls send (the endpoint has no writer), and is confirmed by reading again.
// Wired 26 Nov 2026 on the endpoint as it is: it differs from the classic page (21 available widgets against 4, file names where the classic page prints titles, an empty
// token / maxLines, no fileCache, every `order` 0; Backend_Fapi_Fix_Spec, Administrator > Widgets), so what this page shows is the endpoint's data.

const PATH = '/admin/boxes.php'
const KEY = ['settings', 'widgets'] as const

interface FapiBoxes {
  active: Array<{ id: number; box_def_id: number }>
  widgets_page: WidgetsPage
}

const fetchFapi = () => fapiGet<FapiBoxes>('/admin/fapi/boxes.php')

// the endpoint answers the activated widgets' position as the code (0 / 1 / 2) and every order as 0: show the position's label and the order of the list
const fetchPage = async (): Promise<WidgetsPage> => {
  const d = (await fetchFapi()).widgets_page
  const label = (code: string) => d.positions.find((p) => p.value === code)?.label ?? code
  return { ...d, activated: d.activated.map((w, i) => ({ ...w, position: label(w.position), order: i + 1 })) }
}

// the classic page: the CSRF token and the values a write sends or checks
const fetchClassicPage = async (): Promise<WidgetsPage> => parseWidgetsPage(await fetchLegacyDocument(PATH))

export function useWidgetsPage() {
  return useQuery({ queryKey: KEY, queryFn: fetchPage, staleTime: 1000 * 30 })
}

const send = (init: RequestInit, query = '') => legacyAdminSend(PATH, init, query)

// "Activate": one `boxid[<id>][pos]` (the page) + `boxid[<id>][value]` per widget picked.
export function useActivateWidgets() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (picks: { boxId: string; position: string; label: string }[]) => {
      const before = await fetchClassicPage()
      const body = new URLSearchParams({ token: before.token, action: 'add' })
      for (const pick of picks) {
        body.set(`boxid[${pick.boxId}][pos]`, pick.position)
        body.set(`boxid[${pick.boxId}][value]`, pick.boxId)
      }
      await send({ method: 'POST', body })
      const activeDefs = new Set((await fetchFapi()).active.map((a) => String(a.box_def_id)))
      const missing = picks.filter((p) => !activeDefs.has(p.boxId))
      if (missing.length > 0) throw new Error(`The backend did not activate: ${missing.map((m) => m.label).join(', ')}.`)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  })
}

// The trashcan: a GET carrying a fresh token, as the page's own link does.
export function useDisableWidget() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (rowId: string) => {
      const current = await fetchClassicPage()
      await send({ method: 'GET' }, `?rowid=${encodeURIComponent(rowId)}&action=delete&token=${encodeURIComponent(current.token)}`)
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
      await send({ method: 'GET' }, `?action=switch&switchfrom=${encodeURIComponent(fromRowId)}&switchto=${encodeURIComponent(toRowId)}`)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  })
}

// The "Other" form: max lines per widget, and the file cache switch where the page has it.
export function useSaveWidgetSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ maxLines, fileCache }: { maxLines: string; fileCache: string | null }) => {
      const current = await fetchClassicPage()
      // the endpoint sends no maxLines (empty): an untouched box must not overwrite the stored value with a blank
      const lines = maxLines === '' ? current.maxLines : maxLines
      const body = new URLSearchParams({ token: current.token, action: 'addconst', MAIN_BOXES_MAXLINES: lines, Button: 'Save' })
      if (fileCache !== null) body.set('MAIN_ACTIVATE_FILECACHE', fileCache)
      await send({ method: 'POST', body })
      const after = await fetchClassicPage()
      if (after.maxLines !== lines) throw new Error('The backend did not save these settings.')
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  })
}
