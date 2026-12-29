import { useContext, useEffect, useMemo, useState } from 'react'
import { useNavigate, useLocation, type NavigateFunction, type Location } from 'react-router-dom'
import { LayoutGrid, Loader2 } from 'lucide-react'
import { EMPTY_SECTION_HOME_PATH, MENU_UNAVAILABLE_SECTIONS, emptySectionHolds } from '../../nav/pathSourceSections'
import { ROUTES } from '../../../routes'
import { detailParentLocation } from './Breadcrumb'
import { CurrentNavItem, NavSectionKey, navContains, pickCurrentItem, pickCurrentSection, rememberNavClick, reportsMenuHolds, sameQuery, sectionScore, usersMenuHolds } from './sidebarCurrent'
import {
  HouseIcon as House,
  ShieldIcon as Shield,
  ShoppingCartIcon as ShoppingCart,
  ShoppingBagIcon as ShoppingBag,
  PackageIcon as Package,
  WarehouseIcon as Warehouse,
  BriefcaseIcon as Briefcase,
  BankIcon as Bank,
  CurrencyCircleDollarIcon as CurrencyCircleDollar,
  UsersIcon as Users,
  WalletIcon as Wallet,
  ForkKnifeIcon as ForkKnife,
  BuildingsIcon as Buildings,
  BookOpenTextIcon as BookOpenText,
  TicketIcon as Ticket,
  GearIcon as Gear,
  UsersThreeIcon as UsersThree,
  UserFocusIcon as UserFocus,
  FileTextIcon as FileText,
  ChatCircleIcon as ChatCircle,
  BedIcon as Bed,
  CaretDownIcon as CaretDown,
  CaretRightIcon as CaretRight,
  SignOutIcon as SignOut,
  type Icon as PhosphorIcon,
} from '@phosphor-icons/react' // the *Icon names: the short names are deprecated in @phosphor-icons/react
import { nav as homeNav } from '../../../features/home/home.nav'
import { nav as zraNav } from '../../../features/zra/zra.nav'
import { nav as billingNav } from '../../../features/billing/billing.nav'
import { nav as purchasesNav } from '../../../features/purchases/purchases.nav'
import { nav as productsNav } from '../../../features/products/products.nav'
import { nav as warehousesNav } from '../../../features/warehouses/warehouses.nav'
import { nav as projectsNav } from '../../../features/projects/projects.nav'
import { nav as bankingNav } from '../../../features/banking/banking.nav'
import { nav as loansNav } from '../../../features/loans/loans.nav'
import { nav as usersNav } from '../../../features/users/users.nav'
import { nav as payrollNav } from '../../../features/payroll/payroll.nav'
import { nav as hotelNav } from '../../../features/hotel/hotel.nav'
import { nav as expensesNav } from '../../../features/expenses/expenses.nav'
import { nav as specialExpensesNav } from '../../../features/expenses/specialExpenses.nav'
import { nav as budgetNav } from '../../../features/budget/budget.nav'
import { nav as kitchenNav } from '../../../features/kitchen/kitchen.nav'
import { nav as supplementNav } from '../../../features/kitchen/supplement.nav'
import { nav as fixedAssetNav } from '../../../features/fixedAsset/fixedAsset.nav'
import { nav as installmentNav } from '../../../features/installments/installments.nav'
import { nav as leadsNav } from '../../../features/leads/leads.nav'
import { nav as generalLedgerNav } from '../../../features/generalLedger/generalLedger.nav'
import { nav as ticketNav } from '../../../features/ticket/ticket.nav'
import { nav as membersNav } from '../../../features/members/members.nav'
import { nav as settingsNav } from '../../../features/settings/settings.nav'
import { nav as reportsNav } from '../../../features/reports/reports.nav'
import type { NavItem, NavLeafItem, NavSection } from '../../../features/navTypes'
import { useAppMenu } from '../../nav/appMenu.queries'
import { buildNavSections } from '../../nav/buildNavSections'
import { prefetchRoute } from '../../../app/routePrefetch'
import { MODERN_GLASS_BG, MODERN_GLASS_SHEEN, MODERN_CONTENT_SHADOW, MODERN_ICON_REST_COLOR } from './modernGlass'
import { useTheme } from '../../../context/ThemeContext'
import { getNavItemIcon } from '../../nav/getNavItemIcon'

// Used only as a label->path lookup by buildNavSections now (see there) —
// the actual section list, order, and item hierarchy come from GET
// /api/menu/ (the real backend's own llx_menu data for this user), the
// exact same real navigation data the legacy rail (Sidebar.tsx) renders,
// just a different visual/interaction skin over it.
const PATH_SOURCE_SECTIONS: NavSection[] = [
  homeNav,
  zraNav,
  billingNav,
  purchasesNav,
  productsNav,
  warehousesNav,
  projectsNav,
  bankingNav,
  loansNav,
  usersNav,
  payrollNav,
  hotelNav,
  expensesNav,
  specialExpensesNav,
  budgetNav,
  kitchenNav,
  supplementNav,
  fixedAssetNav,
  installmentNav,
  leadsNav,
  generalLedgerNav,
  ticketNav,
  membersNav,
  settingsNav,
  reportsNav,
]

// Duotone-style icon per section (keyed by section.key, not section.icon) —
// a separate set from the plain-outline lucide icons above, which stay on
// the SECTIONS array only because NavSection requires an `icon` field and
// the legacy Sidebar.tsx still renders those directly. Matched by real
// meaning to each section's actual lucide icon (see the *.nav.ts files):
// House<->LayoutGrid, Shield<->Shield, ShoppingCart<->ShoppingCart (billing),
// ShoppingBag<->ShoppingBag (purchases), Package<->Box, Warehouse<->Warehouse,
// Briefcase<->Briefcase (projects), Bank<->Landmark, CurrencyCircleDollar<->
// CircleDollarSign, Users<->Users, Wallet<->Wallet, Receipt/Archive kept as
// lucide fallback (no real duotone-lookup mismatch risk for these two
// inline-only sections), ForkKnife<->Utensils, Buildings<->BriefcaseBusiness
// (fixed asset), BookOpenText<->BookText, Ticket<->Ticket, Gear<->Settings,
// UsersThree<->UsersRound (members), FileText<->FileText, ChatCircle<->MessageCircle,
// Bed<->BedDouble (hotel).
const PHOSPHOR_ICON: Record<string, PhosphorIcon> = {
  home: House,
  zra: Shield,
  sales: ShoppingCart,
  purchases: ShoppingBag,
  products: Package,
  warehouses: Warehouse,
  projects: Briefcase,
  banking: Bank,
  loans: CurrencyCircleDollar,
  users: Users,
  payroll: Wallet,
  hotel: Bed,
  kitchen: ForkKnife,
  'fixed-asset': Buildings,
  installment: CurrencyCircleDollar,
  leads: UserFocus,
  'general-ledger': BookOpenText,
  ticket: Ticket,
  administrator: Gear,
  members: UsersThree,
  reports: FileText,
  chat: ChatCircle,
}

function pathMatchesLocation(path: string | undefined, pathname: string, currentSearch: string): boolean {
  if (!path) return false
  const queryIndex = path.indexOf('?')
  const itemPathname = queryIndex < 0 ? path : path.slice(0, queryIndex)
  const search = queryIndex < 0 ? '' : path.slice(queryIndex)
  return pathname === itemPathname && (!search || sameQuery(currentSearch, search))
}

function sectionContainsCurrent(section: NavSection, location: Location): boolean {
  // An expense's own card (/expenses/card/:id) is not a menu item but belongs to Expenses.
  if (section.key === 'expenses' && location.pathname.startsWith('/expenses/card/')) return true
  // An asset's own card (/fixed-assets/view/:id) is opened from the asset lists and belongs to Fixed Asset.
  if (section.key === 'fixed-asset' && location.pathname.startsWith('/fixed-assets/')) return true
  // A plan, its payment form and a receipt (/installments/view|pay|receipt/:id) open from the installment lists.
  if (section.key === 'installment' && location.pathname.startsWith('/installments/')) return true
  // A lead or deal record (/lead-management/leads|deals/:id) opens from the lead lists.
  if (section.key === 'leads' && location.pathname.startsWith('/lead-management/')) return true
  // The Projects dashboard, Gantt and Settings tabs have no menu row.
  if (section.key === 'projects' && location.pathname.startsWith('/projects/')) return true
  // The job card form (/interventions/create) is a tab of Ticket > Intervention.
  if (section.key === 'ticket' && location.pathname.startsWith('/interventions/')) return true
  // The Warehouse Workspace tabs that have no menu row of their own (stock lists, replenishment orders, the tabs not built yet).
  if (section.key === 'warehouses' && (location.pathname.startsWith('/warehouses/workspace') || location.pathname === ROUTES.replenishOrders)) return true
  if (reportsMenuHolds(section.key, location.pathname) || usersMenuHolds(section.key, location.pathname)) return true
  if (emptySectionHolds(section, location.pathname)) return true
  return section.items.some((item) => itemContainsCurrent(item, location.pathname, location.search))
}
function isGroupItem(item: NavItem): item is { label: string; items: NavItem[] } {
  return 'items' in item
}
function itemContainsCurrent(item: NavItem, pathname: string, search: string): boolean {
  if (isGroupItem(item)) return pathMatchesLocation(item.path, pathname, search) || item.items.some((sub) => itemContainsCurrent(sub, pathname, search))
  return pathMatchesLocation(item.path, pathname, search)
}

function NavLeaf({ item, depth = 0, navigate, location, blueMetal }: { item: NavLeafItem; depth?: number; navigate: NavigateFunction; location: Location; blueMetal: boolean }) {
  const isLink = Boolean(item.path)
  // Some real nav items (e.g. Agenda's 4 status/scope-filtered "List"/
  // "Calendar" links — see users.nav.ts) carry a query string as part of
  // their own `path`, all pointing at the same route. Comparing against
  // `location.pathname` alone can never match those — it never includes
  // the search string — which left every one of them permanently "loading"
  // (the reset effect's condition never became true) and never highlighted
  // as current even while actually on that exact filtered page.
  // suppressCurrent: see NavItemList's own comment — set when an earlier
  // sibling in this same list already resolves to this identical path (a
  // real, legitimate backend menu shape: a category heading whose own click
  // target duplicates a more specific sibling below it), so only the later,
  // more specific row lights up instead of both at once.
  const current = useContext(CurrentNavItem)
  const sectionKey = useContext(NavSectionKey)
  const isCurrent = isLink && item === current
  const ItemIcon = getNavItemIcon(item.label)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (loading && pathMatchesLocation(item.path, location.pathname, location.search)) setLoading(false)
  }, [location.pathname, location.search, loading, item.path])

  return (
    <button
      type="button"
      disabled={!isLink || loading}
      onClick={
        isLink
          ? () => {
              setLoading(true)
              rememberNavClick(item, sectionKey)
              navigate(item.path!)
            }
          : undefined
      }
      onMouseEnter={isLink ? () => prefetchRoute(item.path!) : undefined}
      style={{ paddingLeft: `${1.75 + depth * 0.75}rem` }}
      className={
        blueMetal
          ? `w-full min-h-9 flex items-center gap-2.5 text-left pr-2.5 py-2 rounded-lg text-sm transition-colors ${
              isCurrent ? 'bg-white/15 text-white font-semibold ring-1 ring-cyan-300/25 shadow-sm' : isLink ? 'text-white/65 hover:bg-white/10 hover:text-white' : 'text-white/35 cursor-default'
            }`
          : `w-full flex items-center gap-2 text-left pr-2.5 py-2 rounded-lg text-sm transition-colors ${
              isCurrent ? 'bg-white/15 text-white font-semibold' : isLink ? 'text-white/60 hover:bg-white/10 hover:text-white' : 'text-white/30 cursor-default'
            }`
      }
    >
      {loading ? (
        <Loader2 size={10} className="shrink-0 animate-spin text-(--color-accent-cyan-2)" />
      ) : blueMetal ? (
        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${isCurrent ? 'bg-white/10 text-(--color-accent-cyan-2)' : 'text-white/55'}`}>
          <ItemIcon size={15} />
        </span>
      ) : <span className={`w-1 h-1 rounded-full shrink-0 ${isCurrent ? 'bg-(--color-accent-cyan-2)' : 'bg-transparent'}`} />}
      <span className="truncate">{item.label}</span>
    </button>
  )
}

// Controlled — open/toggle come from the NavItemList that renders this
// group's own siblings, not local state, so that list can enforce
// "only one sibling open at a time" (accordion). See NavItemList below.
function NavGroup({
  item,
  depth,
  navigate,
  location,
  isOpen,
  onToggle,
  blueMetal,
}: {
  item: { label: string; path?: string; items: NavItem[] }
  depth: number
  navigate: NavigateFunction
  location: Location
  isOpen: boolean
  onToggle: () => void
  blueMetal: boolean
}) {
  // A group can also be a real page (e.g. Payroll's "Human Resource" —
  // matches the legacy menu, where clicking that parent node lands on its
  // Holiday Management/All Leave Request page). Mirrors NavLeaf's own
  // currentUrl comment: search string included since a group's path can
  // carry one too.
  const current = useContext(CurrentNavItem)
  const sectionKey = useContext(NavSectionKey)
  // Only the entry that was clicked is lit, not a group that merely holds it (see Sidebar.tsx).
  const isCurrent = item === current
  const isActive = isCurrent
  const ItemIcon = getNavItemIcon(item.label)
  return (
    <div>
      <button
        type="button"
        onClick={() => {
          if (item.path) {
            rememberNavClick(item, sectionKey)
            navigate(item.path)
            if (!isOpen) onToggle()
          } else {
            onToggle()
          }
        }}
        onMouseEnter={item.path ? () => prefetchRoute(item.path!) : undefined}
        style={{ paddingLeft: `${1.5 + depth * 0.9}rem` }}
        className={
          blueMetal
            ? `w-full min-h-9 flex items-center justify-between gap-2 pr-2.5 py-2 rounded-lg text-base font-bold uppercase tracking-wide transition-colors ${
                isActive ? 'bg-white/10 text-white' : isOpen ? 'text-white' : 'text-white/45 hover:bg-white/5 hover:text-white/80'
              }`
            : `w-full flex items-center justify-between gap-2 pr-2.5 py-2 rounded-lg text-xs font-bold uppercase tracking-wide transition-colors ${
                isOpen || isCurrent ? 'text-white' : 'text-white/45 hover:text-white/80'
              }`
        }
      >
        {blueMetal ? (
          <span className="flex min-w-0 items-center gap-2">
            <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${isActive ? 'bg-white/15 text-(--color-accent-cyan-2)' : 'text-white/50'}`}>
              <ItemIcon size={15} />
            </span>
            <span className="truncate">{item.label}</span>
          </span>
        ) : <span className="truncate">{item.label}</span>}
        <CaretDown size={12} weight="bold" className={`shrink-0 transition-transform duration-200 ${isOpen ? '' : '-rotate-90'}`} />
      </button>
      {/* Only mounted while open, so its own NavItemList's accordion state
          (which of ITS children is open) starts fresh — re-finds whichever
          child holds the current page — each time this group opens, rather
          than remembering a stale selection from a previous visit. */}
      {isOpen && (
        <div className="mt-1 space-y-1">
          <NavItemList items={item.items} depth={depth + 1} navigate={navigate} location={location} blueMetal={blueMetal} />
        </div>
      )}
    </div>
  )
}

// Owns "which single child is open" for one list of sibling items — the
// accordion coordinator shared by MenuList's top-level items and every
// NavGroup's nested children, so opening one sibling always closes
// whichever other sibling (same immediate parent) was open, at every level
// of nesting, without touching ancestors or descendants (those belong to a
// different NavItemList instance entirely).
function NavItemList({ items, depth, navigate, location, blueMetal }: { items: NavItem[]; depth: number; navigate: NavigateFunction; location: Location; blueMetal: boolean }) {
  const current = useContext(CurrentNavItem)
  const holdsCurrent = (it: NavItem) => (current ? navContains(it, current) : itemContainsCurrent(it, location.pathname, location.search))
  const [openLabel, setOpenLabel] = useState<string | null>(() => items.find((it) => isGroupItem(it) && holdsCurrent(it))?.label ?? null)
  useEffect(() => {
    const currentGroup = items.find((item) => isGroupItem(item) && holdsCurrent(item))
    if (currentGroup) setOpenLabel(currentGroup.label)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, current, location.pathname, location.search])
  return (
    <>
      {items.map((item, i) =>
        // Index-qualified: the dynamic backend menu (ecuenta9) can
        // legitimately contain sibling items with the same label (e.g. two
        // different "Statistics" pages under one section) — label alone
        // isn't a safe React key there, unlike the hand-curated static
        // fallback nav where it always was.
        isGroupItem(item) ? (
          <NavGroup
            key={`${item.label}-${i}`}
            item={item}
            depth={depth}
            navigate={navigate}
            location={location}
            isOpen={openLabel === item.label}
            onToggle={() => setOpenLabel((cur) => (cur === item.label ? null : item.label))}
            blueMetal={blueMetal}
          />
        ) : (
          <NavLeaf key={`${item.label}-${i}`} item={item} depth={depth} navigate={navigate} location={location} blueMetal={blueMetal} />
        ),
      )}
    </>
  )
}

function revealOpened(button: HTMLElement | null) {
  const block = button?.parentElement
  if (!block) return
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (block.childElementCount < 2) return // it closed, or it is a page link
      let box: HTMLElement | null = block.parentElement
      while (box && !(box.scrollHeight > box.clientHeight && /(auto|scroll)/.test(getComputedStyle(box).overflowY))) box = box.parentElement
      if (!box) return
      const boxRect = box.getBoundingClientRect()
      const rect = block.getBoundingClientRect()
      const below = rect.bottom - boxRect.bottom
      if (below <= 0) return
      box.scrollBy({ top: Math.min(below + 8, rect.top - boxRect.top), behavior: 'smooth' })
    }),
  )
}

// Real "MENU" section — flat top-level list of the same real SECTIONS this
// app already has (Home, ZRA, Sales, Purchases, ... Administrator/Settings),
// each expanding inline (click to open/close, exclusive per section) into
// its real leaf items/groups instead of a hover flyout — the interaction
// model a single-column "modern" sidebar like the reference actually uses,
// vs. the legacy rail+flyout split.
function MenuList({ sections, navigate, location, blueMetal }: { sections: NavSection[]; navigate: NavigateFunction; location: Location; blueMetal: boolean }) {
  // One current menu: when several menus list the same page, the one the user clicked in (not every menu that holds it, not just the first).
  const currentSectionKey = pickCurrentSection(sections.filter((section) => sectionContainsCurrent(section, location)), (s) => sectionScore(s.items, location))?.key
  const [openSection, setOpenSection] = useState<string | null>(() => currentSectionKey ?? null)
  useEffect(() => {
    if (currentSectionKey) setOpenSection(currentSectionKey)
  }, [currentSectionKey, location.pathname, location.search])

  return (
    // A module or group opened near the bottom of the menu used to open out of sight (the user had to scroll to see its entries): after the click
    // the menu scrolls just enough to show the opened entries, never further than putting the clicked row at the top.
    <div className="space-y-0.5" onClickCapture={(e) => revealOpened((e.target as HTMLElement).closest('button'))}>
      {sections.map((section) => {
        const Icon = PHOSPHOR_ICON[section.key] ?? section.icon
        const isOpen = openSection === section.key
        const isCurrent = section.key === currentSectionKey
        return (
          <div key={section.key}>
            <button
              type="button"
              onClick={() => {
                if (section.items.length === 0 && EMPTY_SECTION_HOME_PATH[section.key]) {
                  navigate(EMPTY_SECTION_HOME_PATH[section.key])
                  return
                }
                setOpenSection((cur) => (cur === section.key ? null : section.key))
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm transition-colors ${
                blueMetal
                  ? isOpen || isCurrent
                    ? 'bg-[#168bff]/20 text-white font-semibold'
                    : 'text-white/75 hover:bg-[#168bff]/10 hover:text-white'
                  : isOpen || isCurrent
                    ? 'bg-white/10 text-white font-semibold'
                    : 'text-white/70 hover:bg-white/5 hover:text-white'
              }`}
            >
              <span
                className={
                  blueMetal
                    ? `flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${
                        isOpen || isCurrent
                          ? 'border-[#66caff] bg-[linear-gradient(145deg,#2aa9ff,#0754a5)] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_0_12px_rgba(22,139,255,0.45)]'
                          : 'border-[#2b6e9f] bg-[linear-gradient(145deg,#173958,#091522)] text-[#6acfff] shadow-[inset_0_1px_0_rgba(255,255,255,0.15),0_0_8px_rgba(22,139,255,0.18)]'
                      }`
                    : 'contents'
                }
              >
                <Icon size={19} weight="duotone" className={`shrink-0 ${blueMetal || isOpen || isCurrent ? 'text-current' : MODERN_ICON_REST_COLOR}`} />
              </span>
              <span className="flex-1 text-left truncate">{section.label}</span>
              {section.items.length > 0 &&
                (isOpen ? <CaretDown size={14} weight="bold" className="shrink-0 text-white/50" /> : <CaretRight size={14} weight="bold" className="shrink-0 text-white/50" />)}
            </button>
            {isOpen && (
              <div className="mt-0.5 mb-1 space-y-0.5">
                {section.items.length === 0 && !EMPTY_SECTION_HOME_PATH[section.key] && <p className="text-xs italic text-white/30 pl-6 py-1">Nothing here yet.</p>}
                <NavSectionKey.Provider value={section.key}>
                  <CurrentNavItem.Provider value={isCurrent ? pickCurrentItem(section.items, location) : null}>
                    <NavItemList items={section.items} depth={0} navigate={navigate} location={location} blueMetal={blueMetal} />
                  </CurrentNavItem.Provider>
                </NavSectionKey.Provider>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

// "Modern" sidebar style — a single-column gradient panel (alternative to
// the legacy rail+flyout Sidebar.tsx), switched via the Navbar toggle and
// persisted in SidebarStyleContext. Always dark regardless of the app's own
// light/dark theme, matching the always-dark reference design this was
// built from — the real navigation data, active-route highlighting, and
// logout action underneath are identical to the legacy sidebar, only the
// visual shell and interaction model differ. No account/profile row here —
// that's still reachable from the Navbar's own avatar menu.
export function ModernSidebar({ open = true, onLogout, onOpen }: { open?: boolean; onLogout: () => void; onOpen?: () => void }) {
  const navigate = useNavigate()
  const realLocation = useLocation()
  // A detail page is shown under the menu entry it is opened from (see detailParentLocation).
  const location = useMemo(() => detailParentLocation(realLocation), [realLocation])
  const { theme } = useTheme()
  const { data: menu } = useAppMenu()
  // GET /api/menu/'s real backend response drives the section list itself;
  // PATH_SOURCE_SECTIONS only supplies each real label's already-verified
  // React path (see buildNavSections). Until the request answers, the sidebar
  // shows no modules rather than the hard-coded list.
  const SECTIONS = useMemo(() => {
    const sections = menu ? buildNavSections(menu, PATH_SOURCE_SECTIONS, LayoutGrid) : []
    return sections.length > 0 ? sections : MENU_UNAVAILABLE_SECTIONS
  }, [menu])
  const lightMode = theme === 'light'
  const [hovering, setHovering] = useState(false)
  const expanded = open || hovering

  return (
    <div
      className={`relative h-full shrink-0 transition-[width] duration-300 ease-in-out ${open ? 'w-[230px]' : 'w-[58px]'}`}
      onMouseEnter={() => !open && setHovering(true)}
      onMouseLeave={() => setHovering(false)}
    >
      <aside
        className={`app-msb ${lightMode ? 'modern-sb-light' : ''} h-full flex flex-col overflow-hidden border-r border-white/10 transition-[width] duration-300 ease-in-out ${
          open ? 'relative w-[230px]' : `absolute left-0 top-0 z-30 shadow-2xl ${expanded ? 'w-[230px]' : 'w-[58px]'}`
        }`}
      >
        {/* Solid dark base — the glass tint (MODERN_GLASS_BG at 0.22 alpha) is
            genuinely see-through, so without a solid base behind it the sidebar
            renders as a near-white wash over a light-mode page background instead
            of the "always dark" panel the design calls for. This base layer makes
            the sidebar actually dark regardless of theme, while the glass tint and
            sheen layered on top still give the glossy-glass reading. */}
        <div className={`app-msb-base absolute inset-0 ${theme === 'blue-metal' ? 'bg-[#06111d]' : lightMode ? 'bg-slate-50' : 'bg-gray-900'}`} />
        {/* Flat translucent tint, no blur — plain glass rather than frosted glass. Kept on its own childless layer,
            separate from the content below, purely so the drop-shadow on the content layer never touches this tint. */}
        {!lightMode && <div
          className="absolute inset-0"
          style={{
            backgroundColor: theme === 'blue-metal' ? 'rgba(6, 17, 29, 0.42)' : MODERN_GLASS_BG,
            backgroundImage: theme === 'blue-metal' ? 'linear-gradient(135deg, rgba(66,200,255,0.2), rgba(22,139,255,0.05) 38%, transparent 68%)' : MODERN_GLASS_SHEEN,
          }}
        />}
        {/* No top glass-highlight line here — this top edge sits directly against the navbar's bottom edge (not a real
            outer edge), so a highlight line here would just recreate the seam. Navbar keeps the one at its own true top. */}

        {/* Content sits on its own layer with a drop-shadow (covers icons too, unlike text-shadow) so it stays
            legible against a genuinely transparent glass panel regardless of what's behind it. */}
        <div className="relative z-10 flex flex-col h-full" style={lightMode || theme === 'blue-metal' ? undefined : { filter: MODERN_CONTENT_SHADOW }}>
          {expanded && (
            <h2 className="px-4 pb-3 pt-4 text-sm font-bold tracking-[0.18em] text-white/75">MENU</h2>
          )}

          <div className={`flex-1 overflow-y-auto overflow-x-hidden no-scrollbar px-2.5 pb-2 ${expanded ? '' : 'pt-5'}`}>
            {expanded ? (
              <MenuList sections={SECTIONS} navigate={navigate} location={location} blueMetal={theme === 'blue-metal'} />
            ) : (
              <div className="space-y-4">
                {SECTIONS.map((section) => {
                  const Icon = PHOSPHOR_ICON[section.key] ?? section.icon
                  const isCurrent = sectionContainsCurrent(section, location)
                  return (
                    <div key={section.key} className="group/rail relative">
                      <button
                        type="button"
                        title={section.label}
                        onClick={() => {
                          if (!open && onOpen) onOpen()
                          if (section.items.length === 0 && EMPTY_SECTION_HOME_PATH[section.key]) navigate(EMPTY_SECTION_HOME_PATH[section.key])
                        }}
                        className={`relative w-full flex items-center justify-center h-11 rounded-xl transition-colors ${
                          theme === 'blue-metal'
                            ? isCurrent
                              ? 'bg-[#168bff]/20 text-white'
                              : 'text-white/75 hover:bg-[#168bff]/10 hover:text-white'
                            : isCurrent
                              ? 'bg-white/15 text-white'
                              : 'text-white/60 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <span
                          className={
                            theme === 'blue-metal'
                              ? `flex h-[2.1rem] w-[2.1rem] items-center justify-center rounded-lg border ${
                                  isCurrent
                                    ? 'border-[#8fdcff] bg-[linear-gradient(145deg,#38b6ff,#0a63c0)] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_0_14px_rgba(56,182,255,0.6)]'
                                    : 'border-[#3f8fcc] bg-[linear-gradient(145deg,#1f4d78,#0b2238)] text-[#9ee3ff] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_0_8px_rgba(22,139,255,0.25)] group-hover/rail:border-[#7ad0ff] group-hover/rail:text-white'
                                }`
                              : 'contents'
                          }
                        >
                          <Icon size={21} weight="duotone" className={`shrink-0 ${theme === 'blue-metal' || isCurrent ? 'text-current' : MODERN_ICON_REST_COLOR}`} />
                        </span>
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div className={`px-2.5 py-3 border-t border-white/10 ${expanded ? '' : 'flex justify-center'}`}>
            <button
              type="button"
              onClick={onLogout}
              title="Log Out"
              className={`flex items-center gap-2.5 rounded-xl text-white/60 hover:bg-white/10 hover:text-white transition-colors ${expanded ? 'w-full px-3 py-2' : 'w-10 h-10 justify-center'}`}
            >
              <SignOut size={19} weight="duotone" />
              {expanded && <span className="text-sm font-medium">Log Out</span>}
            </button>
          </div>
        </div>
      </aside>
    </div>
  )
}
