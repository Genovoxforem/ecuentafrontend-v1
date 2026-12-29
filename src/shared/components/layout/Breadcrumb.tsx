import { reportNamesForPath } from '../../../features/reports/reportsStructure'
import { useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Home } from 'lucide-react'
import type { NavItem, NavSection } from '../../../features/navTypes'
import { ROUTES } from '../../../routes'
import { nav as membersNav } from '../../../features/members/members.nav'
import { pickCurrentSection, reportsMenuHolds, sameQuery } from './sidebarCurrent'

// The backend menu (core/fapi/menu.php, checked 4 Dec 2026) has only the top-level "members" entry with no children, so the Members section
// arrives empty and no Members page was found for the trail. For the breadcrumb only, an empty section listed here takes its pages from the
// app's own nav file; the sidebar is unchanged.
// The backend's title is the raw lowercase "members"; when it only differs in case, the app's own "Members" is shown.
const LOCAL_SECTION_WHEN_MENU_EMPTY: Record<string, NavSection> = {
  [membersNav.key]: membersNav,
}

function withLocalItems(sections: NavSection[]): NavSection[] {
  return sections.map((s) => {
    const local = s.items.length === 0 ? LOCAL_SECTION_WHEN_MENU_EMPTY[s.key] : undefined
    if (!local) return s
    return { ...s, label: s.label.trim().toLowerCase() === local.label.toLowerCase() ? local.label : s.label, items: local.items }
  })
}

// Walks a section's item tree depth-first and returns the chain of labels
// from the section root down to whichever item's own path matches
// `pathname` — checked before descending, since a real node (e.g. Agenda's
// "Events") can be both a link and a group; matching it stops the chain
// right there instead of also requiring one of its children to match.
// Returns null if no item in this section matches.
function findBreadcrumbItems(items: NavItem[], pathname: string): NavItem[] | null {
  for (const item of items) {
    if (item.path === pathname) return [item]
    if ('items' in item && item.items) {
      const nested = findBreadcrumbItems(item.items, pathname)
      if (nested) return [item, ...nested]
    }
  }
  return null
}

// Where a crumb leads: the entry's own page, or for a group without one the first page inside it (null when there is none).
function firstPath(item: NavItem): string | null {
  if (item.path) return item.path
  if ('items' in item && item.items) {
    for (const sub of item.items) {
      const p = firstPath(sub)
      if (p) return p
    }
  }
  return null
}

function itemMatchesPath(item: NavItem, pathname: string): boolean {
  if (item.path === pathname) return true
  return 'items' in item && !!item.items && item.items.some((sub) => itemMatchesPath(sub, pathname))
}

// The entries down to the first one `hit` accepts (for a page told apart by its query string, e.g. Agenda's /agenda?view=list&status=todo).
function findItemsWhere(items: NavItem[], hit: (item: NavItem) => boolean): NavItem[] | null {
  for (const item of items) {
    if (hit(item)) return [item]
    if ('items' in item && item.items) {
      const nested = findItemsWhere(item.items, hit)
      if (nested) return [item, ...nested]
    }
  }
  return null
}

function sectionContainsPath(section: NavSection, pathname: string): boolean {
  if (reportsMenuHolds(section.key, pathname)) return true
  return section.items.some((item) => itemMatchesPath(item, pathname))
}

// The app redirects "/" to "/dashboard", but the home nav section uses
// "/home" as its path. Map "/dashboard" to the home section so the
// breadcrumb shows on the main landing page too.
const PATH_ALIASES: Record<string, string> = {
  '/dashboard': '/home',
  // Subledger and New Transaction are real backend pages, but only reachable
  // as in-page view-toggle/action buttons on the real "Ledger" page — no
  // independent leaf for either exists in the live llx_menu tree, so
  // buildBreadcrumb never finds a direct match. Same fix as /dashboard above:
  // alias them to the real "Ledger" leaf they're both variants of, rather
  // than inventing a fake standalone menu entry for either.
  [ROUTES.ledgerSubledger]: ROUTES.ledgerByAccount,
  [ROUTES.ledgerCreate]: ROUTES.ledgerByAccount,
  // Payroll V2's tab bar reaches screens the backend's Payroll menu has no
  // entry for; they sit under its Dashboard the same way.
  [ROUTES.payrollV2Templates]: ROUTES.payrollV2Dashboard,
  [ROUTES.payrollV2Shifts]: ROUTES.payrollV2Dashboard,
  [ROUTES.payrollV2Settings]: ROUTES.payrollV2Dashboard,
  [ROUTES.payrollV2Employees]: ROUTES.payrollV2Dashboard,
  [ROUTES.payrollV2Advances]: ROUTES.payrollV2Dashboard,
  // The product price pages hang under the "Bulk Price Update" menu entry.
  [ROUTES.productPriceUpdate]: ROUTES.productPriceList,
  [ROUTES.productBulkPrice]: ROUTES.productPriceList,
  // The cards page is not in the Members nav; it hangs under Members Area.
  [ROUTES.memberCards]: ROUTES.memberDashboard,
}

// The page's own name, added after an aliased trail so the last crumb (and the
// banner title read off it) names the page instead of the menu entry it sits under.
const ALIAS_PAGE_TITLES: Record<string, string> = {
  // The Subledger view is a variant of the Ledger page, so its banner names the view itself.
  [ROUTES.ledgerSubledger]: 'Operations - View By Subledger Account',
  [ROUTES.payrollV2Templates]: 'Templates',
  [ROUTES.payrollV2Shifts]: 'Shifts',
  [ROUTES.payrollV2Settings]: 'Settings',
  [ROUTES.payrollV2Employees]: 'Employees',
  [ROUTES.payrollV2Advances]: 'Advances/Loans',
  [ROUTES.productPriceUpdate]: 'Product Price Update',
  [ROUTES.productBulkPrice]: 'Bulk Price Change',
  // the classic menu's name for the page
  [ROUTES.memberCards]: 'Members business cards',
}

const DETAIL_ROUTES = Object.entries(ROUTES)
  .filter(([key]) => /(?:Detail|Card)$/i.test(key))
  .map(([key, path]) => ({ key, path }))
  .sort((a, b) => b.path.split('/').length - a.path.split('/').length)

const DETAIL_PARENT_PATHS: Record<string, string> = {
  reportDetail: ROUTES.reports,
  expenseCard: ROUTES.expensesList,
  productLotSerialDetail: ROUTES.productList,
  ledgerPieceDetail: ROUTES.ledgerList,
  ledgerAccountCard: ROUTES.ledgerChartOfAccounts,
  activitiesDetail: ROUTES.hrmArea,
}

function routeMatches(pattern: string, pathname: string): boolean {
  const patternParts = pattern.split('/').filter(Boolean)
  const pathParts = pathname.split('/').filter(Boolean)
  return patternParts.length === pathParts.length && patternParts.every((part, index) => part.startsWith(':') || part === pathParts[index])
}

function detailPageTitle(routeKey: string): string {
  const base = routeKey
    .replace(/(?:Detail|Card)$/i, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .trim()
  return `${base.charAt(0).toUpperCase()}${base.slice(1)} Details`
}

function detailParentPath(routeKey: string, routePath: string): string | undefined {
  if (DETAIL_PARENT_PATHS[routeKey]) return DETAIL_PARENT_PATHS[routeKey]
  const baseKey = routeKey.replace(/(?:Detail|Card)$/i, '')
  const listPath = (ROUTES as Record<string, string>)[`${baseKey}List`]
  if (listPath) return listPath
  const parentPath = routePath.split('/:')[0]
  return Object.values(ROUTES).find((path) => path === parentPath)
}

function resolvePath(pathname: string): string {
  // a report page is found under the Reports entry
  if (pathname.startsWith('/reports/')) return ROUTES.reports
  return PATH_ALIASES[pathname] ?? pathname
}

// A param route like /warehouses/:id would also match the fixed path
// /warehouses/list; a path that has its own route is never a detail page.
const STATIC_ROUTE_PATHS = new Set<string>(Object.values(ROUTES).filter((path) => !path.includes(':')))

export function isDetailPagePath(pathname: string): boolean {
  const resolved = resolvePath(pathname)
  if (STATIC_ROUTE_PATHS.has(resolved)) return false
  return DETAIL_ROUTES.some((route) => routeMatches(route.path, resolved))
}

// The sidebars match menu entries by the page's address, and a detail page (/projects/2, /customers/5...) is not a menu entry, so opening one by
// its address lit Home. The same parent the breadcrumb names (the list the page is opened from) is used for the menu: the section and the list
// entry stay lit. Any other address is returned unchanged.
export function detailParentLocation<L extends { pathname: string; search: string }>(location: L): L {
  const resolved = resolvePath(location.pathname)
  if (STATIC_ROUTE_PATHS.has(resolved)) return location
  const route = DETAIL_ROUTES.find((r) => routeMatches(r.path, resolved))
  const parent = route ? detailParentPath(route.key, route.path) : undefined
  return parent ? { ...location, pathname: resolvePath(parent), search: '' } : location
}

interface BreadcrumbTrail {
  sectionLabel: string
  sectionKey: string
  crumbs: string[]
  // The page each name leads to (null = plain text): the section, and each crumb in the same order. The last crumb is the page itself.
  sectionPath?: string | null
  crumbPaths?: Array<string | null>
}

// Each level is named once: a menu group that carries its section's name ("Products" section > "Products" group) or repeats the
// crumb before it is dropped, so the trail reads "Products > Product List > Product Details".
function sameName(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase()
}
function tidy(trail: BreadcrumbTrail | null): BreadcrumbTrail | null {
  if (!trail) return trail
  const crumbs: string[] = []
  const crumbPaths: Array<string | null> = []
  trail.crumbs.forEach((crumb, i) => {
    const previous = crumbs.length ? crumbs[crumbs.length - 1] : trail.sectionLabel
    if (!sameName(crumb, previous)) {
      crumbs.push(crumb)
      crumbPaths.push(trail.crumbPaths?.[i] ?? null)
    }
  })
  return { ...trail, crumbs, crumbPaths }
}

export function buildBreadcrumb(sections: NavSection[], pathname: string, search = ''): BreadcrumbTrail | null {
  return tidy(buildTrail(withLocalItems(sections), pathname, search))
}

function buildTrail(sections: NavSection[], pathname: string, search: string): BreadcrumbTrail | null {
  if (pathname === '/dashboard' || pathname === '/') {
    return { sectionLabel: 'Home', sectionKey: 'home', crumbs: ['Main Dashboard'] }
  }
  const resolved = resolvePath(pathname)
  // A menu entry with this page's exact query string (any order) names it better than a plain link to the same path.
  if (search && search !== '?') {
    const hit = (item: NavItem) => {
      const i = item.path?.indexOf('?') ?? -1
      return !!item.path && i >= 0 && item.path.slice(0, i) === resolved && sameQuery(item.path.slice(i), search)
    }
    const exact = pickCurrentSection(sections.filter((section) => !!findItemsWhere(section.items, hit)))
    if (exact) {
      const items = findItemsWhere(exact.items, hit) ?? []
      return {
        sectionLabel: exact.label,
        sectionKey: exact.key,
        sectionPath: exact.items.map(firstPath).find((p) => p) ?? null,
        crumbs: items.map((item) => item.label),
        crumbPaths: items.map(firstPath),
      }
    }
  }
  // Several menus can list the same page: the trail follows the menu the user clicked in (see pickCurrentSection), not the first one that holds it.
  const holding = pickCurrentSection(sections.filter((section) => sectionContainsPath(section, resolved)))
  if (holding) {
    const items = findBreadcrumbItems(holding.items, resolved) ?? []
    const chain = items.map((item) => item.label)
    const chainPaths = items.map(firstPath)
    const sectionPath = holding.items.map(firstPath).find((p) => p) ?? null
    const pageTitle = ALIAS_PAGE_TITLES[pathname]
    // Reports > Reports Center > <category> > <report>: the Reports Center page has no address per category, so the category leads to it too
    const report = reportNamesForPath(pathname)
    if (report) return { sectionLabel: holding.label, sectionKey: holding.key, sectionPath, crumbs: [...chain, report.category, report.report], crumbPaths: [...chainPaths, ROUTES.reports, null] }
    // an aliased page (Subledger under Ledger ...): the menu entry it sits under is a link, the page's own name is the last crumb
    return {
      sectionLabel: holding.label,
      sectionKey: holding.key,
      sectionPath,
      crumbs: pageTitle ? [...chain, pageTitle] : chain,
      crumbPaths: pageTitle ? [...chainPaths, null] : chainPaths,
    }
  }

  const detailRoute = STATIC_ROUTE_PATHS.has(resolved) ? undefined : DETAIL_ROUTES.find((route) => routeMatches(route.path, resolved))
  if (detailRoute) {
    const parentPath = detailParentPath(detailRoute.key, detailRoute.path)
    if (parentPath) {
      const resolvedParent = resolvePath(parentPath)
      const section = pickCurrentSection(sections.filter((s) => sectionContainsPath(s, resolvedParent)))
      if (section) {
        const parentItems = findBreadcrumbItems(section.items, resolvedParent) ?? []
        return {
          sectionLabel: section.label,
          sectionKey: section.key,
          sectionPath: section.items.map(firstPath).find((p) => p) ?? null,
          crumbs: [...parentItems.map((item) => item.label), detailPageTitle(detailRoute.key)],
          crumbPaths: [...parentItems.map(firstPath), null],
        }
      }
    }

    return { sectionLabel: 'Details', sectionKey: '', crumbs: [detailPageTitle(detailRoute.key)] }
  }

  return null
}

export function Breadcrumb({ sections, isModern }: { sections: NavSection[]; isModern?: boolean }) {
  const location = useLocation()
  const navigate = useNavigate()

  const trail = useMemo(() => buildBreadcrumb(sections, location.pathname, location.search), [sections, location.pathname, location.search])

  if (!trail) return null

  const textClass = isModern ? 'text-white/70' : 'text-text-muted'
  const activeTextClass = isModern ? 'text-white' : 'text-text'
  const sepClass = isModern ? 'text-white/70' : 'text-text-muted'

  return (
    <nav aria-label="Breadcrumb" className="hidden md:flex items-center gap-0 min-w-0 text-xs shrink-0">
      <button
        type="button"
        onClick={() => navigate('/dashboard')}
        className={`shrink-0 !p-0 !m-0 !min-h-0 !min-w-0 transition-colors hover:opacity-80 ${textClass}`}
        title="Dashboard"
      >
        <Home size={13} />
      </button>
      <span aria-hidden="true" className={`shrink-0 mx-1 ${sepClass}`}>/</span>
      {trail.sectionPath && trail.crumbs.length > 0 ? (
        <button type="button" onClick={() => navigate(trail.sectionPath!)} className={`shrink-0 !p-0 !m-0 !min-h-0 !min-w-0 font-medium hover:underline ${activeTextClass}`}>
          {trail.sectionLabel}
        </button>
      ) : (
        <span className={`shrink-0 font-medium ${activeTextClass}`}>{trail.sectionLabel}</span>
      )}
      {trail.crumbs.map((crumb, i) => {
        const isLast = i === trail.crumbs.length - 1
        const to = isLast ? null : (trail.crumbPaths?.[i] ?? null)
        return (
          <span key={`${crumb}-${i}`} className="flex items-center gap-0 min-w-0">
            <span aria-hidden="true" className={`shrink-0 mx-1 ${sepClass}`}>/</span>
            {to ? (
              <button type="button" onClick={() => navigate(to)} className={`truncate !p-0 !m-0 !min-h-0 !min-w-0 hover:underline ${textClass}`}>
                {crumb}
              </button>
            ) : (
              <span className={`truncate ${isLast ? `font-semibold ${activeTextClass}` : textClass}`}>{crumb}</span>
            )}
          </span>
        )
      })}
    </nav>
  )
}
