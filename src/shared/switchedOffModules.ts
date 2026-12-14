// Modules switched off in THIS APP ONLY: they stay on at the server (and in the classic pages), but the app leaves them out of every menu and
// redirects their addresses. To switch one back on here, remove it from the list (a signed-in tab picks it up on its next sign-in, or when
// MENU_CACHE_VERSION in nav/appMenu.queries.ts is raised).
//
// salon: switched off here on 11 Dec 2026, back on 12 Dec 2026 (on at the server, the user expects it in the sidebar). The list is empty now.
export const SWITCHED_OFF_MODULES: readonly string[] = []

export const isModuleSwitchedOff = (code: string) => SWITCHED_OFF_MODULES.includes(code)

// A backend menu row of a switched-off module: it carries the module's mainmenu code, or it opens one of the module's pages.
export function isSwitchedOffMenuNode(node: { mainmenu?: string; url?: string }): boolean {
  const mainmenu = node.mainmenu?.toLowerCase()
  return SWITCHED_OFF_MODULES.some((code) => mainmenu === code || Boolean(node.url?.includes(`/custom/${code}/`)))
}
