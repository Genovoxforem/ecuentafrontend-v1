import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'

// admin/fapi/modules.php (#374) and admin/fapi/consts.php (#375): key-authenticated, admin only, read-only (5 Nov 2026). Checked on
// newecuenta the same day.
//
// modules.php: the module catalogue, 95 modules (61 active + 34 disabled, as the changelog says). Filters search_keyword, search_nature
// (core | external | external_<publisher>), search_version (stable | experimental | development | deprecated) and search_status
// (active | disabled); it ignores limit / page. Item: {id, class, name, description, version, version_status, family, publisher, nature,
// picto, position, enabled}. The classic admin/modules.php asks for a password, so its layout was not compared.
//
// consts.php: the constants browser. Filters search_name, search_value, search_note and page / limit (a plain `search` is ignored).
// Item: {rowid, name, value, type, note, entity, redacted}; a secret (password, key, token ...) has value null and redacted true.
// 12 Nov 2026 (AN-168): each item also has `modified` (the row's tms, ISO, null when never set) and `visible`, and ?visible=1 narrows the list to the
// constants the classic admin/const.php lists. Read live: all 1,138 constants, ?visible=1 gives exactly 70 (the classic page's count). The Const tab asks
// for visible=1, so it lists what the classic page lists; the other constants are still reached by name through search_name (the settings switches).
export interface AdminModule {
  id: number
  className: string
  name: string
  description: string
  version: string
  versionStatus: string
  family: string
  publisher: string
  nature: string
  position: number
  // sort_index since fapi round 15 (17 Dec 2026): the order the live module page prints inside a family (null when the server does not send it)
  sortIndex: number | null
  // has_setup since fapi round 15: false = the live gear is not a link and says "There is no specific setup required for this module." (null when not sent)
  hasSetup: boolean | null
  enabled: boolean
}

export interface ModuleFilters {
  keyword: string
  nature: string
  version: string
  status: string
}

interface FapiModule {
  id: number
  class: string
  name: string
  description?: string
  version?: string
  version_status?: string
  family?: string
  publisher?: string
  nature?: string
  position?: number
  sort_index?: number | null
  has_setup?: boolean
  enabled?: boolean
}

export function useAdminModules(filters: ModuleFilters) {
  return useQuery({
    queryKey: ['settings', 'adminModules', filters],
    queryFn: async (): Promise<AdminModule[]> => {
      const d = await fapiGet<{ items?: FapiModule[] }>('/admin/fapi/modules.php', {
        search_keyword: filters.keyword || undefined,
        search_nature: filters.nature || undefined,
        search_version: filters.version || undefined,
        search_status: filters.status || undefined,
      })
      return (d.items ?? []).map((m) => ({
        id: m.id,
        className: m.class,
        name: m.name,
        description: m.description ?? '',
        version: m.version ?? '',
        versionStatus: m.version_status ?? '',
        family: m.family ?? '',
        publisher: m.publisher ?? '',
        nature: m.nature ?? '',
        position: m.position ?? 0,
        sortIndex: m.sort_index ?? null,
        hasSetup: typeof m.has_setup === 'boolean' ? m.has_setup : null,
        enabled: !!m.enabled,
      }))
    },
    placeholderData: keepPreviousData,
    staleTime: 1000 * 60,
    retry: false,
  })
}

export interface AdminConstant {
  rowid: number
  name: string
  value: string | null
  type: string
  note: string
  entity: number
  // 1 = one of the constants the classic admin/const.php lists. Until 26 Nov 2026 const_save set it to 0 when the request did not carry it (BUG-140); the backend fix keeps
  // the row's value (checked live 26 Nov with a throwaway constant: an edit without it stays 1, a brand-new constant is 0). Every edit still sends the value the row has,
  // and the Add row of the Const tab sends 1 like the classic page.
  visible: number
  // The row's modification time as the API gives it (ISO), '' when it has none.
  modified: string
  redacted: boolean
}

export interface ConstantFilters {
  name: string
  value: string
  note: string
}

interface FapiConstant {
  rowid: number
  name: string
  value: string | null
  type?: string
  note?: string | null
  entity?: number
  visible?: number
  modified?: string | null
  redacted?: boolean
}

export function useAdminConstants(filters: ConstantFilters, page: number, limit: number) {
  return useQuery({
    queryKey: ['settings', 'adminConstants', filters, page, limit],
    queryFn: async (): Promise<{ items: AdminConstant[]; total: number }> => {
      const d = await fapiGet<{ items?: FapiConstant[]; pagination?: { total?: number } }>('/admin/fapi/consts.php', {
        search_name: filters.name || undefined,
        search_value: filters.value || undefined,
        search_note: filters.note || undefined,
        visible: 1,
        page,
        limit,
      })
      const items = (d.items ?? []).map((c) => ({ rowid: c.rowid, name: c.name, value: c.value, type: c.type ?? '', note: c.note ?? '', entity: c.entity ?? 0, visible: c.visible ?? 0, modified: c.modified ?? '', redacted: !!c.redacted }))
      return { items, total: Number(d.pagination?.total) || items.length }
    },
    placeholderData: keepPreviousData,
    staleTime: 1000 * 30,
    retry: false,
  })
}

// ---- writers ---------------------------------------------------------------------------------------------------------------------
// admin/fapi/const_save.php and const_delete.php (#376, #377). Checked live on newecuenta 5 Nov 2026 with a throwaway constant (deleted again):
//  - save {name, value, note, type, entity}: creates or replaces. A replace gets a NEW rowid and a note that is not sent is BLANKED, so an edit always
//    sends the note and type it read; any type string is stored as given (yesno, string, chaine, texte ...); a MAIN_MODULE_* name answers 409
//    "Refusing to set a MAIN_MODULE_* flag here - use the module manager"; a bad name 422 "A valid constant name is required".
//  - delete {name}: 200 {deleted: [...], skipped: [...]}; a name that does not exist is still answered as deleted (nothing was there).
export const CONSTANT_NAME = /^[A-Za-z0-9_]+$/

export interface ConstantInput {
  name: string
  value: string
  note: string
  type?: string
  entity?: number
  visible?: number
}

export function useSaveConstant() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: ConstantInput) => {
      if (!CONSTANT_NAME.test(input.name)) throw new Error('A valid constant name is required (letters, digits, underscore).')
      return fapiPost<{ name: string; value: string | null; redacted: boolean }>('/admin/fapi/const_save.php', {
        name: input.name,
        value: input.value,
        note: input.note,
        ...(input.type ? { type: input.type } : {}),
        // entity 0 (a setting shared by all entities, e.g. MAIN_INFO_LICENSE_KEY) is sent too: left out, the save would land in the current entity
        ...(input.entity !== undefined ? { entity: input.entity } : {}),
        ...(input.visible !== undefined ? { visible: input.visible } : {}),
      })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['settings', 'adminConstants'] })
      void queryClient.invalidateQueries({ queryKey: ['settings', 'constants'] })
    },
  })
}

export function useDeleteConstant() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (name: string) => fapiPost<{ deleted: string[]; skipped: string[] }>('/admin/fapi/const_delete.php', { name }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['settings', 'adminConstants'] })
      void queryClient.invalidateQueries({ queryKey: ['settings', 'constants'] })
    },
  })
}

// ---- menu entries -----------------------------------------------------------------------------------------------------------------
// admin/menus/fapi: menus.php (#378), menu_save.php (#379), menu_delete.php (#380), menu_move.php (#381); admin only, Menubase class.
// Checked live 5 Nov 2026 on an isolated throwaway handler "zztestfapi" (all deleted again; the real "all" handler stayed at 611 entries):
//  - menus.php?menu_handler=&type=&page=&limit= -> {items: [{id, menu_handler, type, mainmenu, leftmenu, fk_menu, position, url, target, title,
//    langs, perms, enabled, usertype, entity}], pagination, handlers: ["all"]}; 611 entries in "all" (26 top), the classic list shows them as a tree.
//  - save {rowid?, menu_handler, type, fk_menu, mainmenu, leftmenu, titre, url, langs, position, enabled, perms, target}: 201 {id}. An update with only
//    {rowid, titre} keeps the other fields. `usertype` (0 = Internal, 1 = External, 2 = All) was ignored on 5 Nov (always stored 0); the fix of
//    6 Nov 2026 (b7d517d0) was checked live with four throwaway entries (all deleted, the list back at 611): none sent -> 2, 0 -> 0, 1 -> 1, 2 -> 2.
//    The edit form always sends the value it shows, so saving an old entry (stored 0) does not change it.
//    An EMPTY body creates a blank entry (the endpoint does not validate), so the app never sends one without a type and a title.
//  - move {rowid, direction: up|down}: swaps the position with the neighbour; no neighbour -> 409 "Already at the top of its group."
//  - delete {rowid}: 200 {deleted_id}; an unknown id answers 409 with the database's own SQL error text.
export interface AdminMenu {
  id: number
  handler: string
  type: string
  mainmenu: string
  leftmenu: string
  parentId: number
  position: number
  url: string
  target: string
  title: string
  langs: string
  perms: string
  enabled: string
  usertype: number | null
}

interface FapiMenu {
  id: number
  menu_handler: string
  type: string
  mainmenu?: string
  leftmenu?: string
  fk_menu?: number
  position?: number
  url?: string
  target?: string
  title?: string
  langs?: string
  perms?: string
  enabled?: string
  usertype?: number
}

export function useAdminMenus(handler: string, type: string, page: number, limit: number) {
  return useQuery({
    queryKey: ['settings', 'adminMenus', handler, type, page, limit],
    queryFn: async (): Promise<{ items: AdminMenu[]; total: number; handlers: string[] }> => {
      const d = await fapiGet<{ items?: FapiMenu[]; pagination?: { total?: number }; handlers?: string[] }>('/admin/menus/fapi/menus.php', {
        menu_handler: handler || 'all',
        type: type || undefined,
        page,
        limit,
      })
      const items = (d.items ?? []).map((m) => ({
        id: m.id,
        handler: m.menu_handler,
        type: m.type,
        mainmenu: m.mainmenu ?? '',
        leftmenu: m.leftmenu ?? '',
        parentId: m.fk_menu ?? 0,
        position: m.position ?? 0,
        url: m.url ?? '',
        target: m.target ?? '',
        title: m.title ?? '',
        langs: m.langs ?? '',
        perms: m.perms ?? '',
        enabled: m.enabled ?? '',
        usertype: m.usertype ?? null,
      }))
      return { items, total: Number(d.pagination?.total) || items.length, handlers: d.handlers ?? ['all'] }
    },
    placeholderData: keepPreviousData,
    staleTime: 1000 * 30,
    retry: false,
  })
}

export interface MenuInput {
  id?: number
  handler: string
  type: string
  mainmenu: string
  leftmenu: string
  parentId: number
  title: string
  url: string
  langs: string
  position: number
  enabled: string
  perms: string
  target: string
  // 0 = Internal, 1 = External, 2 = All; left out when not known
  usertype?: number
}

export function useSaveMenu() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: MenuInput) => {
      // the endpoint saves an empty body as a blank entry, so what the classic form requires is checked here
      if (!input.type) throw new Error('Type is required.')
      if (!input.title.trim()) throw new Error('Title is required.')
      return fapiPost<{ action: string; id: number }>('/admin/menus/fapi/menu_save.php', {
        ...(input.id ? { rowid: input.id } : {}),
        menu_handler: input.handler || 'all',
        type: input.type,
        fk_menu: input.parentId,
        mainmenu: input.mainmenu,
        leftmenu: input.leftmenu,
        titre: input.title.trim(),
        url: input.url,
        langs: input.langs,
        position: input.position,
        enabled: input.enabled,
        perms: input.perms,
        target: input.target,
        ...(input.usertype !== undefined ? { usertype: input.usertype } : {}),
      })
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['settings', 'adminMenus'] }),
  })
}

export function useMoveMenu() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, direction }: { id: number; direction: 'up' | 'down' }) => fapiPost<unknown>('/admin/menus/fapi/menu_move.php', { rowid: id, direction }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['settings', 'adminMenus'] }),
  })
}

export function useDeleteMenu() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => fapiPost<{ deleted_id: number }>('/admin/menus/fapi/menu_delete.php', { rowid: id }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['settings', 'adminMenus'] }),
  })
}

// admin/fapi/theme.php (fapi round 17, 19 Dec 2026), GET read on newecuenta 21 Dec: {entity, skin, skins, skin_edits, skin_defaults, skin_fields, custom, fonts,
// lite: {on, kept, protected, to_hide, to_show, to_activate: [], missing}, sidebar: {on}, payapp: {on, modules: [{class, label, present, active}]}}.
// Only the two application profiles are read here (the colours are still read and saved through the constants). The POST side of this file is NOT
// documented: useSetThemeProfile sends {action: 'lite' | 'payapp', value: 1 | 0}, the format BUG-211 asked for (it mirrors the live ecx_theme_set
// call). That format has not been confirmed by a successful call; a refusal from the server is shown to the user as it comes.
export interface ThemeProfiles {
  lite: { on: boolean; kept: number; protected: number; toHide: number; toShow: number; toActivate: string[]; missing: number }
  payapp: { on: boolean; modules: Array<{ cls: string; label: string; present: boolean; active: boolean }> }
}
interface FapiThemeProfiles {
  lite: { on: boolean; kept: number; protected: number; to_hide: number; to_show: number; to_activate: string[]; missing: number }
  payapp: { on: boolean; modules: Array<{ class: string; label: string; present: boolean; active: boolean }> }
}
export const mapThemeProfiles = (d: FapiThemeProfiles): ThemeProfiles => ({
  lite: { on: !!d.lite?.on, kept: d.lite?.kept ?? 0, protected: d.lite?.protected ?? 0, toHide: d.lite?.to_hide ?? 0, toShow: d.lite?.to_show ?? 0, toActivate: d.lite?.to_activate ?? [], missing: d.lite?.missing ?? 0 },
  payapp: { on: !!d.payapp?.on, modules: (d.payapp?.modules ?? []).map((m) => ({ cls: m.class, label: m.label, present: !!m.present, active: !!m.active })) },
})
export const useThemeProfiles = () =>
  useQuery({
    queryKey: ['admin', 'theme', 'profiles'],
    queryFn: async () => mapThemeProfiles(await fapiGet<FapiThemeProfiles>('/admin/fapi/theme.php')),
    staleTime: 1000 * 30,
  })

export type ThemeProfileName = 'lite' | 'payapp'
export function useSetThemeProfile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ profile, on }: { profile: ThemeProfileName; on: boolean }) => fapiPost<unknown>('/admin/fapi/theme.php', { action: profile, value: on ? 1 : 0 }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'theme'] }),
  })
}
