#!/usr/bin/env node
// Wiring coverage of the menu pages: which pages read a JSON endpoint (fapi / api)
// and which still read a classic PHP page or nothing at all.
//
// Usage: node scripts/wiring-coverage.mjs <path to Backend_Fapi_Fix_Spec_*.md> [--list] [--json out.json]
//
// The page inventory (529 menu pages: module, page, route, frontend file) is section 7
// of the backend spec. Each page's frontend file is then re-analysed against the
// current source: imports are followed (relative and "@/"), and every file reached is
// scanned for JSON endpoints and classic readers.
// Reports Center pages are rated from their entry in src/features/reports/reportsStructure.ts
// (several reports share one view file, so the file alone cannot tell them apart).
//
// Rating:  wired    = reaches a JSON endpoint and no classic reader
//          partial  = reaches both (counted as wired in the totals, listed apart)
//          unwired  = reaches no JSON endpoint (classic page only, or no data call)
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..')
const SRC = path.join(ROOT, 'src')
const args = process.argv.slice(2)
const specPath = args.find((a) => a.endsWith('.md'))
if (!specPath) {
  console.error('Give the path of the backend spec (.md) that holds the page inventory (section 7).')
  process.exit(1)
}
const LIST = args.includes('--list')
const jsonOut = args.includes('--json') ? args[args.indexOf('--json') + 1] : null

// ---- page inventory from the spec (section 7) --------------------------------
const spec = fs.readFileSync(specPath, 'utf8').split(/\r?\n/)
const start = spec.findIndex((l) => l.startsWith('## 7. Page inventory'))
const end = spec.findIndex((l, i) => i > start && l.startsWith('## 8.'))
const pages = []
let mod = null
for (const line of spec.slice(start, end)) {
  const h = line.match(/^### (.+?) \(\d+ pages\)/)
  if (h) { mod = h[1]; continue }
  if (!mod || !line.startsWith('| ') || line.startsWith('| Page') || line.startsWith('| ---')) continue
  const cells = line.split('|').slice(1, -1).map((c) => c.trim())
  const file = cells[2].replace(/`/g, '')
  pages.push({ module: mod, page: cells[0], route: cells[1], file: file === '-' ? null : file })
}

// ---- fill in the frontend file of pages the spec left blank (Hotel, POS, ...) -----
// label (nav files) -> ROUTES key -> component (route files) -> module file
const walkDir = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walkDir(path.join(d, e.name)) : [path.join(d, e.name)]))
const allSrc = walkDir(SRC).filter((f) => /\.(tsx?|jsx?)$/.test(f))
const routesTs = fs.readFileSync(path.join(SRC, 'routes.ts'), 'utf8')
const routeValue = new Map([...routesTs.matchAll(/^\s*(\w+):\s*['`]([^'`]+)['`]/gm)].map((m) => [m[1], m[2]]))
const routeFile = new Map() // ROUTES key or literal path -> file
for (const f of allSrc.filter((x) => /app[\\/]routes[\\/]|App\.tsx$|routes[\\/].*\.tsx$/.test(x))) {
  const t = fs.readFileSync(f, 'utf8')
  const lazies = new Map([...t.matchAll(/const\s+(\w+)\s*=\s*lazy\(\s*\(\)\s*=>\s*import\(\s*['"]([^'"]+)['"]/g)].map((m) => [m[1], m[2]]))
  for (const m of t.matchAll(/path=\{?\s*(?:ROUTES\.(\w+)|['"`]([^'"`]+)['"`])([\s\S]{0,400}?)(?=path=|$)/g)) {
    const comp = [...m[3].matchAll(/<(\w+)/g)].map((x) => x[1]).find((n) => lazies.has(n))
    const spec = comp && lazies.get(comp)
    if (!spec) continue
    const file = (() => { const base = path.resolve(path.dirname(f), spec); for (const e of ['.tsx', '.ts', '.jsx', '.js', '/index.tsx', '/index.ts']) if (fs.existsSync(base + e)) return base + e; return null })()
    if (!file) continue
    if (m[1]) { routeFile.set(m[1], file); const v = routeValue.get(m[1]); if (v) routeFile.set(v, file) }
    if (m[2]) routeFile.set(m[2], file)
  }
}
const navLabel = new Map() // lower-case label -> ROUTES key / path
for (const f of allSrc.filter((x) => /nav\w*\.ts$|Nav\w*\.ts$/i.test(x))) {
  const t = fs.readFileSync(f, 'utf8')
  // the label and its path must sit in the same { } entry (a group label is followed by an items list)
  for (const m of t.matchAll(/label:\s*['"]([^'"]+)['"][^{}[\]]*?path:\s*(?:ROUTES\.(\w+)|`\$\{ROUTES\.(\w+)\}[^`]*`|['"`]([^'"`]+)['"`])/g)) {
    const k = m[1].toLowerCase()
    if (!navLabel.has(k)) navLabel.set(k, m[2] ?? m[3] ?? m[4])
  }
}
// <Navigate to={ROUTES.x}> routes count as the page they redirect to
for (const f of allSrc.filter((x) => /app[\\/]routes[\\/]|App\.tsx$/.test(x))) {
  const t = fs.readFileSync(f, 'utf8')
  for (const m of t.matchAll(/path=\{ROUTES\.(\w+)\}\s*element=\{\s*(?:<RouteBoundary>\s*)?<Navigate to=\{ROUTES\.(\w+)\}/g)) {
    const target = routeFile.get(m[2])
    if (target && !routeFile.has(m[1])) { routeFile.set(m[1], target); const v = routeValue.get(m[1]); if (v) routeFile.set(v, target) }
  }
}
// POS menu entries are not in a nav file (the POS screens have their own chrome): their files, read from src/App.tsx
const POS_FILES = {
  'pos sales terminal': 'src/pos2/PosV2.jsx',
  'waiter ordering': 'src/pos2/WaiterOrderV2.jsx',
  'public menu': 'src/pos2/PublicMenuV2.jsx',
  'customer display': 'src/pos2/CustomerDisplayV2.jsx',
  'pos home / sales screen': 'src/pos/features/pos/Components/PosHome.jsx',
  'tables': 'src/pos2/TableChooserV2.jsx',
  'sync data / refresh cache': 'src/pos2/SyncConfirm.jsx',
  'terminal setup': 'src/modules/posAdmin/TerminalSetupModule.tsx',
  'terminal 1 (setup tab)': 'src/modules/posAdmin/TerminalSetupModule.tsx',
  'terminal 2 (setup tab)': 'src/modules/posAdmin/TerminalSetupModule.tsx',
  'parameters (setup tab)': 'src/features/posAdmin/parametersSetup.queries.ts',
  'appearance (setup tab)': 'src/features/posAdmin/appearanceSetup.queries.ts',
  'receipt (setup tab)': 'src/features/posAdmin/receiptSetup.queries.ts',
  'bar restaurant (setup tab)': 'src/features/posAdmin/barSetup.queries.ts',
  'other (setup tab)': 'src/features/posAdmin/otherSetup.queries.ts',
}
for (const p of pages) {
  if (p.file) continue
  if (p.module === 'POS' && POS_FILES[p.page.toLowerCase()]) { p.file = POS_FILES[p.page.toLowerCase()]; continue }
  const key = p.route !== '-' ? p.route : navLabel.get(p.page.toLowerCase())
  const f = key && (routeFile.get(key) ?? routeFile.get(routeValue.get(key) ?? ''))
  if (f) p.file = path.relative(ROOT, f).split(path.sep).join('/')
}

// ---- import graph -------------------------------------------------------------
const EXT = ['.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.tsx', '/index.js', '/index.jsx']
const resolveImport = (from, spec) => {
  let base
  if (spec.startsWith('@/')) base = path.join(SRC, spec.slice(2))
  else if (spec.startsWith('.')) base = path.resolve(path.dirname(from), spec)
  else return null
  if (fs.existsSync(base) && fs.statSync(base).isFile()) return base
  for (const e of EXT) if (fs.existsSync(base + e)) return base + e
  return null
}
// Shared shells every page imports: following them would tie every page to every API.
const STOP = [
  'src/App.tsx', 'src/routes.ts', 'src/app/', 'src/shared/nav/', 'src/shared/components/layout/',
  'src/features/auth/', 'src/api/axios.ts', 'src/api/backends.ts', 'src/api/queryClient.ts',
  'src/shared/legacyHtmlFetch.ts', 'src/shared/legacyRoute.ts', 'src/context/', 'src/theme/',
]
const rel = (f) => path.relative(ROOT, f).split(path.sep).join('/')
const stopped = (f) => STOP.some((s) => rel(f).startsWith(s))
const JSON_RE = /['"`/](?:[\w./-]*\/)?(?:fapi|api)\/[\w./${}-]*?(?:\.php|\/)(?=['"`?\s])/g
const CLASSIC_RE = /\b(fetchLegacy\w*|DOMParser|parseLegacyHomeDashboard|usePayrollLegacyList|useLegacyHomeDashboard|useSubmitLegacyForm|useLegacyForm|useLegacyList|fetchHtml\w*|useWarehouseLegacyStats|fetchLegacyUomMap)\b/g
const cache = new Map()
const scanFile = (f) => {
  if (cache.has(f)) return cache.get(f)
  const text = fs.readFileSync(f, 'utf8').replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')
  const json = new Set((text.match(JSON_RE) || []).map((m) => m.slice(1)))
  // paths built from a base constant: `${BASE}/list.php` with BASE = '/x/fapi', or a fapiGet/fapiPost call
  for (const m of text.matchAll(/['"`]([\w./-]*\/(?:fapi|api))['"`]/g)) json.add(m[1] + '/*')
  for (const m of text.matchAll(/(fapiGet|fapiPost|fapiPostForm|fapiChoices)\s*(?:<[^>()]*>)?\(\s*([^,)]*)/g)) json.add(`${m[1]}(${m[2].trim().slice(0, 60)})`)
  const classic = new Set((text.match(CLASSIC_RE) || []).filter((m) => !/^fetchLegacy(Text|Document)$/.test(m) || /\bfetchLegacy(Text|Document)\s*\(/.test(text)))
  const imports = [...text.matchAll(/(?:import|export)[^'"]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)]
    .map((m) => resolveImport(f, m[1] || m[2])).filter(Boolean)
  const r = { json, classic, imports }
  cache.set(f, r)
  return r
}
const analyse = (entry, maxDepth = 6) => {
  const seen = new Set(); const json = new Set(); const classic = new Set()
  const walk = (f, d) => {
    if (seen.has(f) || d > maxDepth) return
    seen.add(f)
    if (d > 0 && stopped(f)) return
    const r = scanFile(f)
    r.json.forEach((x) => json.add(x)); r.classic.forEach((x) => classic.add(x))
    r.imports.forEach((i) => walk(i, d + 1))
  }
  walk(entry, 0)
  return { json: [...json], classic: [...classic], reach: [...seen].map(rel) }
}

// ---- Reports Center entries -----------------------------------------------------
const structure = fs.readFileSync(path.join(SRC, 'features/reports/reportsStructure.ts'), 'utf8')
const classicDefs = fs.readFileSync(path.join(SRC, 'features/reports/classicReports.data.ts'), 'utf8')
const reportByLabel = new Map()
for (const m of structure.matchAll(/\{\s*slug:\s*'([^']+)',\s*label:\s*'([^']+)'[\s\S]*?\}/g)) {
  const body = m[0]
  const real = body.match(/real:\s*'([^']+)'/)?.[1] ?? null
  const appRoute = /appRoute:/.test(body)
  reportByLabel.set(m[2].toLowerCase(), { slug: m[1], real, appRoute })
}
const rateReport = (p) => {
  const e = reportByLabel.get(p.page.toLowerCase())
  if (!e) return null
  if (e.appRoute) return { status: 'wired', why: 'opens an app page' }
  if (!e.real) return { status: 'unwired', why: 'no data source (design-only entry)' }
  if (e.real.startsWith('classic:')) {
    // classicReports.data.ts: an entry with source: 'json' (or a fapi path) is read from JSON
    const key = e.real.slice(8)
    const at = classicDefs.match(new RegExp(`\\n  '?${key.replace(/[-]/g, '\\-')}'?: \\{`))
    const i = at ? at.index + 1 : -1
    const rest = i < 0 ? '' : classicDefs.slice(i + 1)
    const end = rest.search(/\n {2}(?:'[\w-]+'|\w+): \{|\n {2}\/\/|\n\}/)
    const block = i < 0 ? '' : rest.slice(0, end < 0 ? undefined : end)
    if (/source:\s*'json'|\/fapi\//.test(block)) return { status: 'wired', why: `classic entry on JSON (${key})` }
    return { status: 'unwired', why: `classic page (${e.real})` }
  }
  return { status: 'wired', why: `data source ${e.real}` }
}

// ---- rate every page -------------------------------------------------------------------
const rows = pages.map((p) => {
  if (p.module === 'Reports') {
    const r = rateReport(p)
    if (r) return { ...p, ...r, json: [], classic: [] }
  }
  if (!p.file) return { ...p, status: 'unwired', why: 'no frontend file', json: [], classic: [] }
  const abs = path.join(ROOT, p.file)
  if (!fs.existsSync(abs)) return { ...p, status: 'unwired', why: 'file missing', json: [], classic: [] }
  const { json, classic, reach } = analyse(abs)
  const status = json.length === 0 ? 'unwired' : classic.length ? 'partial' : 'wired'
  const why = json.length === 0 ? (classic.length ? `classic only (${classic.join(', ')})` : 'no data call') : ''
  return { ...p, status, why, json, classic, reach }
})

const byMod = new Map()
for (const r of rows) {
  const m = byMod.get(r.module) ?? { total: 0, wired: 0, partial: 0, unwired: 0 }
  m.total++; m[r.status]++
  byMod.set(r.module, m)
}
const pct = (a, b) => (b ? ((100 * a) / b).toFixed(1) : '0.0')
const tot = { total: rows.length, wired: 0, partial: 0, unwired: 0 }
rows.forEach((r) => tot[r.status]++)
console.log('Module'.padEnd(20), 'Pages'.padStart(5), 'Wired'.padStart(6), '(partial)'.padStart(9), 'Unwired'.padStart(8), 'Wired %'.padStart(8))
for (const [m, v] of [...byMod].sort((a, b) => b[1].unwired - a[1].unwired)) {
  console.log(m.padEnd(20), String(v.total).padStart(5), String(v.wired + v.partial).padStart(6), String(v.partial).padStart(9), String(v.unwired).padStart(8), pct(v.wired + v.partial, v.total).padStart(8))
}
console.log('TOTAL'.padEnd(20), String(tot.total).padStart(5), String(tot.wired + tot.partial).padStart(6), String(tot.partial).padStart(9), String(tot.unwired).padStart(8), pct(tot.wired + tot.partial, tot.total).padStart(8))
if (LIST) {
  console.log('\nUnwired pages:')
  for (const r of rows.filter((x) => x.status === 'unwired')) console.log(`- [${r.module}] ${r.page} | ${r.route} | ${r.file ?? '-'} | ${r.why}`)
}
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(rows, null, 2))
