import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { useAuth } from '../../features/auth/AuthContext'
import { readSessionCache, writeSessionCache } from '../../utils/sessionCache'
import { isSwitchedOffMenuNode } from '../switchedOffModules'

// Real menu data, but this backend's own contract differs sharply by
// environment. The version this was originally built against (ecnta10)
// exposed a clean GET /menu/ returning exactly {topMenus, sections} — built
// by literally reusing Dolibarr's own menu-loading classes plus this
// theme's own tree/visibility helpers server-side. The current backend
// (ecuenta9) has a different, more primitive api/menu/index.php with no
// such shaping: see buildAppMenuFromRows() below for what its real,
// live-confirmed behavior actually is and how this adapts to it.
// Menu titles can arrive HTML-encoded ("Salon &amp; Spa").
const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&#039;': "'" }
const plainTitle = (title: string) => String(title ?? '').replace(/&(amp|lt|gt|quot|#0?39);/g, (e) => ENTITIES[e] ?? e)

export interface BackendMenuNode {
  url: string
  titre: string
  level: number
  target: string
  leftmenu: string
  mainmenu: string
  children: BackendMenuNode[]
}
export interface BackendTopMenu {
  key: string
  title: string
  url: string
}
export interface AppMenuResponse {
  topMenus: BackendTopMenu[]
  sections: Record<string, BackendMenuNode[]>
  // every mainmenu code of a visible node of the backend tree, also those not filed under a top menu (BUG-111 page access)
  mainmenus?: string[]
}

// The backend's GET /menu/?action=getMenuData returns a NESTED tree (built
// by api/menu/index.php's buildMenuTree() using a level-stack), where each
// node has a `children` array. The frontend's buildAppMenuFromRows() below
// expects a FLAT row list and reconstructs the tree itself using fk_menu
// parent references. flattenTree() bridges that gap — it walks the backend's
// tree depth-first and collects every node into a flat array, preserving
// each node's rowid/fk_menu/mainmenu/type fields so buildAppMenuFromRows()
// can do its own section-resolution and tree reconstruction as before.
interface RawMenuRow {
  rowid: string | number
  fk_menu: string | number
  url: string
  titre: string
  target?: string
  mainmenu: string
  leftmenu?: string
  // Some modules (Fixed Asset, ZRA, Ticket, Payroll V2, ...) send fk_menu = -1 on every row and name the parent by its
  // leftmenu code in fk_leftmenu instead (0 / NULL when the row is a top-level item).
  fk_leftmenu?: string | number | null
  position?: string | number
  type: string
}

// Backend tree node — same fields as RawMenuRow plus a `children` array.
interface BackendMenuTreeNode extends RawMenuRow {
  // The backend only sends rows that are enabled and allowed for this user
  // (checked live: 512 of 512 rows were both true), but the flags are part of
  // every row, so a row that says otherwise is dropped here rather than shown.
  enabled?: boolean | number | string
  perms?: boolean | number | string
  children: BackendMenuTreeNode[]
}

const isOff = (flag: unknown) => flag === false || flag === 0 || flag === '0' || flag === ''

// Exported for tests.
export function isMenuNodeVisible(n: { enabled?: unknown; perms?: unknown }): boolean {
  return !isOff(n.enabled) && !isOff(n.perms)
}

function flattenTree(nodes: BackendMenuTreeNode[]): RawMenuRow[] {
  const out: RawMenuRow[] = []
  function walk(n: BackendMenuTreeNode) {
    // A disabled / not-permitted node takes its whole subtree with it, and so does a module switched off in this app.
    if (!isMenuNodeVisible(n) || isSwitchedOffMenuNode(n)) return
    out.push({
      rowid: n.rowid,
      fk_menu: n.fk_menu,
      url: n.url,
      titre: n.titre,
      target: n.target,
      mainmenu: n.mainmenu,
      leftmenu: n.leftmenu,
      fk_leftmenu: n.fk_leftmenu,
      position: n.position,
      type: n.type,
    })
    if (n.children) n.children.forEach(walk)
  }
  nodes.forEach(walk)
  return out
}

// The Home/Dashboard tab's own submenu is not database-driven in the
// reference system either: api/menu/index.php reuses the theme's
// ecumenu_build_sidebar_shell(), which renders this tab from exactly this
// small hardcoded PHP array, not from llx_menu. The `dashboard` mainmenu
// key has DB rows for the top tab itself and nothing else — zero rows
// resolve into it as children — so without this, Home shows no submenu at
// all.
//
// Each entry names the top-menu key(s) of the module it belongs to; it is only
// shown when the backend lists that module for this user, so a disabled or
// not-permitted module has no dashboard link either.
const MODULE_DASHBOARDS: { url: string; title: string; requires?: string[] }[] = [
  { url: '/index.php?mainmenu=dashboard', title: 'Main Dashboard' },
  { url: '/custom/zra/zraindex.php?mainmenu=zra', title: 'ZRA Dashboard', requires: ['zra'] },
  { url: '/compta/facture/index.php?mainmenu=accountsreceivable', title: 'Sales Dashboard', requires: ['accountsreceivable'] },
  { url: '/fourn/facture/index.php?mainmenu=ap', title: 'Purchases Dashboard', requires: ['ap'] },
  { url: '/product/stock/index.php?mainmenu=inventwarehouse', title: 'Warehouse Dashboard', requires: ['inventwarehouse'] },
  { url: '/custom/payroll/payrollindex.php?mainmenu=payroll', title: 'Payroll Dashboard', requires: ['payroll', 'payrollv2'] },
  { url: '/accountancy/bookkeeping/listbyaccount.php?mainmenu=dashboard', title: 'Ledger Dashboard', requires: ['generalledger'] },
  // { url: '/kitchen/dashboard.php?mainmenu=dashboard', title: 'Kitchen Dashboard' },
  // { url: '/booking/dashboard.php?mainmenu=dashboard', title: 'Hotel Dashboard' },
  { url: '/user/list.php?mode=employee&mainmenu=dashboard', title: 'Users Dashboard', requires: ['employee', 'users'] },
]

// Groups the flat row list into {topMenus, sections} and reconstructs the
// nested groups within each section.
// topMenus come straight from the type==='top' rows. For everything else, a
// row's own `mainmenu` is usually empty — its section only lives on an
// ancestor further up the `fk_menu` parent chain, so resolveSectionKey
// walks that chain (bounded by `seen`, so a bad/cyclic fk_menu can't hang)
// until it hits a row with a mainmenu matching a top entry. This recovers
// most rows into their correct section; the rest have no resolvable
// ancestor at all (or resolve to a mainmenu — e.g. a 12-item "companies"
// group — with no matching top entry to hang under) and are skipped rather
// than guessed at. Sidebar.tsx's own PATH_SOURCE_SECTIONS fallback covers
// full navigation regardless, so this only adds per-user
// permission-awareness where the data supports it.
//
// Once a row's section is known, its UI *parent* (for nested groups, not
// just section membership) is whichever row its own `fk_menu` points to —
// but only when that parent is itself a member of the SAME section;
// otherwise the parent is the section boundary itself (a top-level entry,
// or something outside this section entirely), so the row becomes a
// root-level item directly under the section. This relationship is already
// present in the raw data — not an invented grouping — and gives 2-4 level
// trees (e.g. Sales > Invoices > List/Abandoned/Template Invoices) instead
// of one long flat list.
export function buildAppMenuFromRows(rows: RawMenuRow[]): AppMenuResponse {
  const byId = new Map(rows.map((r) => [String(r.rowid), r]))
  const topMenus: BackendTopMenu[] = rows.filter((r) => r.type === 'top').map((r) => ({ key: r.mainmenu, title: plainTitle(r.titre), url: r.url }))
  // Case-insensitive top-key set — the backend's llx_menu.mainmenu field
  // can have mixed case (e.g. 'Ap', 'Kitchen') while child rows may use
  // different casing, so a case-sensitive match would miss them.
  const topKeysLower = new Set(topMenus.map((t) => t.key.toLowerCase()))

  function resolveSectionKey(row: RawMenuRow, seen: Set<string>): string {
    if (row.mainmenu && topKeysLower.has(row.mainmenu.toLowerCase())) {
      // Return the original-cased key from topMenus so sections match
      const top = topMenus.find((t) => t.key.toLowerCase() === row.mainmenu.toLowerCase())
      return top?.key ?? row.mainmenu
    }
    const parentId = String(row.fk_menu)
    if (!parentId || parentId === '0' || parentId === 'NULL' || seen.has(parentId)) return ''
    seen.add(parentId)
    const parent = byId.get(parentId)
    return parent ? resolveSectionKey(parent, seen) : ''
  }

  const sectionOf = new Map<string, string>()
  for (const r of rows) {
    if (r.type === 'top') continue
    const key = resolveSectionKey(r, new Set())
    if (key) sectionOf.set(String(r.rowid), key)
  }

  // Rows that carry fk_menu = -1 name their parent by its leftmenu code (fk_leftmenu). Index the section's rows by
  // `section|leftmenu`; several rows can share a code (e.g. ZRA's "ASYCUDA" group and its own "Create Asycuda Invoice"
  // child both use `asycuda`), so the row with the lowest position is the parent and a row is never its own parent.
  const positionOf = (r: RawMenuRow) => {
    const n = Number(r.position)
    return Number.isFinite(n) ? n : Number.MAX_SAFE_INTEGER
  }
  const parentByLeftmenu = new Map<string, RawMenuRow>()
  for (const r of rows) {
    if (r.type === 'top' || !r.leftmenu) continue
    const sec = sectionOf.get(String(r.rowid))
    if (!sec) continue
    const key = `${sec}|${r.leftmenu}`
    const current = parentByLeftmenu.get(key)
    if (!current || positionOf(r) < positionOf(current)) parentByLeftmenu.set(key, r)
  }
  const hasLeftmenuParent = (code: RawMenuRow['fk_leftmenu']) => code !== undefined && code !== null && code !== 0 && code !== '0' && code !== '' && code !== 'NULL'

  // A row's parent: the row its fk_menu points to (when that row is in the same section), else the row its fk_leftmenu
  // names, else none (it is a root of the section).
  const parentOf = new Map<string, string | null>()
  for (const r of rows) {
    if (r.type === 'top') continue
    const rowid = String(r.rowid)
    const sec = sectionOf.get(rowid)
    if (!sec) continue
    const direct = String(r.fk_menu)
    if (sectionOf.get(direct) === sec) {
      parentOf.set(rowid, direct)
      continue
    }
    const named = hasLeftmenuParent(r.fk_leftmenu) ? parentByLeftmenu.get(`${sec}|${r.fk_leftmenu}`) : undefined
    parentOf.set(rowid, named && String(named.rowid) !== rowid ? String(named.rowid) : null)
  }
  // A parent chain that loops back on itself would hide every row in it: cut the loop at the row that closes it.
  for (const id of parentOf.keys()) {
    const walked = new Set<string>()
    let cur: string | null | undefined = id
    while (cur) {
      if (walked.has(cur)) {
        parentOf.set(id, null)
        break
      }
      walked.add(cur)
      cur = parentOf.get(cur)
    }
  }

  const childrenOf = new Map<string, string[]>()
  const rootIdsBySection = new Map<string, string[]>()
  for (const r of rows) {
    if (r.type === 'top') continue
    const rowid = String(r.rowid)
    const sec = sectionOf.get(rowid)
    if (!sec) continue
    const parentId = parentOf.get(rowid)
    if (parentId) {
      const siblings = childrenOf.get(parentId) ?? []
      siblings.push(rowid)
      childrenOf.set(parentId, siblings)
    } else {
      const roots = rootIdsBySection.get(sec) ?? []
      roots.push(rowid)
      rootIdsBySection.set(sec, roots)
    }
  }

  // `seen` guards against a cyclic fk_menu chain recursing forever — real
  // data shouldn't have one, but nothing here depends on that being true.
  function toNode(rowid: string, level: number, seen: Set<string>): BackendMenuNode {
    const r = byId.get(rowid)!
    const kidIds = seen.has(rowid) ? [] : (childrenOf.get(rowid) ?? [])
    const nextSeen = new Set(seen).add(rowid)
    return {
      url: r.url,
      titre: plainTitle(r.titre),
      level,
      target: r.target ?? '',
      leftmenu: r.leftmenu ?? '',
      mainmenu: sectionOf.get(rowid) ?? '',
      children: kidIds.map((kid) => toNode(kid, level + 1, nextSeen)),
    }
  }

  const sections: Record<string, BackendMenuNode[]> = {}
  for (const [sec, rootIds] of rootIdsBySection) {
    sections[sec] = rootIds.map((id) => toNode(id, 0, new Set()))
  }

  // Real quirk, not a fabrication — see MODULE_DASHBOARDS above. Overrides
  // unconditionally for whichever key the Home tab actually uses ('home' or
  // 'dashboard' depending on backend), matching the reference system's own
  // behavior rather than only filling in when the DB-driven list is empty.
  for (const tm of topMenus) {
    if (tm.key === 'home' || tm.key === 'dashboard') {
      sections[tm.key] = MODULE_DASHBOARDS.filter((d) => !d.requires || d.requires.some((k) => topKeysLower.has(k))).map((d) => ({ url: d.url, titre: d.title, level: 0, target: '', leftmenu: '', mainmenu: tm.key, children: [] }))
    }
  }

  return { topMenus, sections }
}

// core/fapi/menu.php (built by the backend 26 Nov 2026 from the classic /api/menu/?action=getMenuData handler: the same Menubase load and permission check for
// the key's user, the same nested tree): key authenticated, so the menu also loads from the deployed origin, where the classic call has no session cookie and
// answered the login page ("Nothing here yet"). Checked live on newecuenta, 26 Nov 2026: the same 594 visible nodes with the same fields as /api/menu/.
// The built menu is kept in sessionStorage for the browser session (see utils/sessionCache.ts). Raise this number whenever
// buildAppMenuFromRows changes what it builds (v2: parents named by fk_leftmenu), so a tab that was open before the change
// does not keep showing the old shape until its user signs out (v3: mainmenus kept for the page access check;
// v4: modules switched off in the app are left out, see ../switchedOffModules.ts; v5: Salon back on, 12 Dec 2026).
// v6: Salon & Spa > Setup added for an administrator (see withSalonSetupEntry).
const MENU_CACHE_VERSION = 6
// Salon & Spa has two entries in the classic menu: Workspace and Setup (custom/salon/admin/setup.php, row 655113271, seen on newecuenta 22 Dec 2026). Neither
// core/fapi/menu.php nor /api/menu/ sends the Setup row (checked the same day, as an administrator), so the sidebar showed Workspace only and the Setup page
// opened under the Home menu. It is added here for an administrator, next to the Workspace row, when the backend lists Salon & Spa; once the backend sends the
// row itself nothing is added.
function withSalonSetupEntry(rows: RawMenuRow[], isAdmin: boolean): RawMenuRow[] {
  const workspace = rows.find((r) => r.mainmenu === 'salon' && r.leftmenu === 'salon_workspace')
  if (!isAdmin || !workspace || rows.some((r) => r.leftmenu === 'salon_setup')) return rows
  return [
    ...rows,
    {
      ...workspace,
      rowid: '655113271',
      url: '/custom/salon/admin/setup.php?idmenu=655113271&mainmenu=salon&leftmenu=salon_setup',
      titre: 'Setup',
      leftmenu: 'salon_setup',
      position: Number(workspace.position ?? 0) + 1,
    },
  ]
}
// The answer of core/fapi/menu.php (the nested tree) built into the sections the sidebar shows.
export function buildAppMenuFromTree(tree: unknown[], opts: { isAdmin?: boolean } = {}): AppMenuResponse {
  const rows = withSalonSetupEntry(flattenTree(tree as BackendMenuTreeNode[]), !!opts.isAdmin)
  return { ...buildAppMenuFromRows(rows), mainmenus: [...new Set(rows.map((r) => r.mainmenu).filter(Boolean))] }
}

export const menuCacheKey = (userId: string | number | undefined) => `menu:v${MENU_CACHE_VERSION}:${userId}`

export function useAppMenu() {
  const { user } = useAuth()
  const cacheKey = menuCacheKey(user?.id)
  return useQuery({
    queryKey: ['app-menu', user?.id],
    queryFn: async (): Promise<AppMenuResponse> => {
      const d = await fapiGet<{ menu: BackendMenuTreeNode[] }>('/core/fapi/menu.php')
      if (!Array.isArray(d.menu)) throw new Error('Menu response did not include data')
      const menu = buildAppMenuFromTree(d.menu, { isAdmin: !!user?.admin })
      writeSessionCache(cacheKey, menu)
      return menu
    },
    enabled: !!user?.id,
    // The copy kept for the browser session draws the sidebar at once, but a module can be switched off at any time (on the Modules page, the classic
    // page or by another user) and its menu must then go. So the copy counts as old: the server is asked again behind it on every page load, and
    // again when the user comes back to the tab, at most once a minute.
    initialData: () => readSessionCache<AppMenuResponse>(cacheKey),
    initialDataUpdatedAt: 0,
    staleTime: 1000 * 60,
    refetchOnWindowFocus: true,
  })
}
