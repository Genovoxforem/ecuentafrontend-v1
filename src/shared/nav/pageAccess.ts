import type { NavItem, NavSection } from '../../features/navTypes'
import { resolveLegacyRoute } from '../legacyRoute'
import type { AppMenuResponse, BackendMenuNode } from './appMenu.queries'
import { sectionKeyOfMainmenu } from './buildNavSections'

// BUG-111: which pages a signed-in user may open, following the menu the backend sends for this user (core/fapi/menu.php: the classic
// Menubase with its module and permission checks). The app's own menu sections (PATH_SOURCE_SECTIONS) say which section each menu page
// belongs to; a page is refused when the backend menu gives this user nothing of its section (module off, or no right to it), as the classic
// menu hides it. A section counts as given when the user's built sidebar has it, when a backend menu node carries its mainmenu code, or when
// any address of the backend menu leads to one of its pages (the backend sometimes files a page under another section, or under none: Loans
// on newecuenta).
// The check is per section, not per entry: entry labels differ between the backend menu and the app's sections in places, and an
// entry-level match would refuse pages the user can open (checked with the live admin menu of newecuenta, 4 Dec 2026).
// Not checked here: pages in no section (detail pages, settings, ...) and the sections of other owners (Payroll, Hotel, Expenses, Layby,
// Leads). Every read and write is still checked by the API (403).

const clean = (p: string) => p.split(/[?#]/)[0].replace(/\/+$/, '') || '/'

function collect(items: NavItem[], out: Set<string>) {
  for (const item of items) {
    if (item.path) out.add(clean(item.path))
    if ('items' in item && item.items) collect(item.items, out)
  }
}

// Sections every signed-in user has (the landing pages) and the sections of other owners, which this check leaves alone.
const NOT_CHECKED = new Set(['home', 'payroll', 'hotel', 'expenses', 'installment', 'leads'])

// path -> the app sections it is listed under
export function sectionsByPath(sections: NavSection[]): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>()
  for (const s of sections) {
    const paths = new Set<string>()
    collect(s.items, paths)
    for (const p of paths) map.set(p, (map.get(p) ?? new Set()).add(s.key))
  }
  return map
}

export interface UserMenuAccess {
  sections: NavSection[]
  // every app page the user's backend menu leads to (the built sidebar plus every menu address resolved to its React page)
  paths: Set<string>
  // every app section named by a backend menu node's mainmenu code
  keys: Set<string>
}

export function userMenuAccess(menu: AppMenuResponse, userSections: NavSection[]): UserMenuAccess {
  const out = new Set<string>()
  const keys = new Set<string>(userSections.map((s) => s.key))
  for (const s of userSections) collect(s.items, out)
  const walk = (nodes: BackendMenuNode[]) => {
    for (const n of nodes) {
      const route = n.url ? resolveLegacyRoute(n.url) : null
      if (route) out.add(clean(route))
      const key = sectionKeyOfMainmenu(n.mainmenu)
      if (key) keys.add(key)
      walk(n.children ?? [])
    }
  }
  for (const nodes of Object.values(menu.sections)) walk(nodes)
  for (const code of menu.mainmenus ?? []) {
    const key = sectionKeyOfMainmenu(code)
    if (key) keys.add(key)
  }
  for (const t of menu.topMenus) {
    const route = t.url ? resolveLegacyRoute(t.url) : null
    if (route) out.add(clean(route))
    const key = sectionKeyOfMainmenu(t.key)
    if (key) keys.add(key)
  }
  return { sections: userSections, paths: out, keys }
}

export type PageAccess = 'allowed' | 'denied'

// user: this user's built sidebar sections and the pages their backend menu leads to; null while the menu is loading or when it failed
// (then nothing is refused).
export function pageAccess(pathname: string, appSections: NavSection[], user: UserMenuAccess | null): PageAccess {
  if (!user) return 'allowed'
  const owners = sectionsByPath(appSections).get(clean(pathname))
  if (!owners || owners.size === 0) return 'allowed'
  const given = new Set(user.keys)
  for (const s of appSections) {
    if (given.has(s.key)) continue
    const paths = new Set<string>()
    collect(s.items, paths)
    for (const p of paths)
      if (user.paths.has(p)) {
        given.add(s.key)
        break
      }
  }
  for (const key of owners) if (NOT_CHECKED.has(key) || given.has(key)) return 'allowed'
  return 'denied'
}
