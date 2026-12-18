import { useLayoutEffect } from 'react'
import { useTheme } from '../../context/ThemeContext'
import { useSettingConstants } from './settingConstants.data'
import { BUILT_IN, parseSkinEdits, type EditKey, type Skin } from './themeSetup.data'

// Setup > Modules > Theme colour, applied to this app the way the live screens apply it (newecuenta, read 18 Dec 2026):
//  - core/menus/ecumenu/css/ecumenu.css: the sidebar palette of each skin (--sk-panel / rail / head / fg / mut / acc / acc-bg, shared strong / line / hover);
//  - core/menus/ecumenu/css/ecumenu-skin-theme.css: the top bar palette (--ecx-tb-*) and the theme colour (--theme-color) of each skin;
//  - the inline style the live page prints for a skin with edited colours (ECUENTA_THEME_SKIN_EDIT): every value recomputed from the six fields;
//  - the inline dark-mode style: in dark mode the sidebar and top bar stay neutral dark, the theme colour becomes the skin's "accent in dark mode"
//    and primary buttons get dark text (#0b1020).
// Standard keeps the app's own colours. Brand colour and Frost keep the company colour as the theme colour (live: "Standard, brand and frost keep the
// company colour"); the company colour live derives them from is #397db9. ECUENTA_THEME_CUSTOM (custom colours and font) is not applied: the live rules
// for it were not seen (the constant is not set on newecuenta).

export const SKIN_CONSTANTS = ['ECUENTA_SINGLE_SIDEBAR_SKIN', 'ECUENTA_THEME_SKIN_EDIT', 'ECUENTA_THEME_CUSTOM']
const COMPANY = '#397db9'

export interface SkinPalette {
  key: Exclude<Skin, 'standard'>
  sidebar: { panel: string; rail: string; head: string; fg: string; mut: string; acc: string; accBg: string; strong: string; line: string; hover: string }
  topbar: { bg: string; fg: string; mut: string; field: string; line: string }
  // the theme colour in light mode; null = keep the app's colour
  theme: string | null
  // the theme colour in dark mode
  dark: string
}

const DARK_SHARED = { strong: '#ffffff', line: 'rgba(255, 255, 255, .09)', hover: 'rgba(255, 255, 255, .08)' }
const FIELD = { field: 'rgba(255,255,255,.08)', line: 'rgba(255,255,255,.12)' }
const mix = (c: string, pct: number, other: string) => `color-mix(in srgb, ${c} ${pct}%, ${other})`

const PALETTES: Record<Exclude<Skin, 'standard'>, Omit<SkinPalette, 'key' | 'dark'>> = {
  indigo: {
    sidebar: { panel: 'linear-gradient(180deg, #1e1b4b 0%, #1c2559 45%, #0f172a 100%)', rail: 'linear-gradient(180deg, #17153b 0%, #151d47 45%, #0b1222 100%)', head: '#1e1b4b', fg: '#d7dcf0', mut: '#a3abc9', acc: '#a5b4fc', accBg: 'rgba(129, 140, 248, .24)', ...DARK_SHARED },
    topbar: { bg: 'linear-gradient(90deg, #1e1b4b, #1c2559)', fg: '#e6e9f7', mut: '#a3abc9', ...FIELD },
    theme: '#4f46e5',
  },
  ocean: {
    sidebar: { panel: 'linear-gradient(180deg, #0c4a6e 0%, #0b3557 50%, #082035 100%)', rail: 'linear-gradient(180deg, #093a57 0%, #082a45 50%, #06192a 100%)', head: '#0c4a6e', fg: '#d4e6f2', mut: '#a3c3d8', acc: '#7dd3fc', accBg: 'rgba(56, 189, 248, .22)', ...DARK_SHARED },
    topbar: { bg: 'linear-gradient(90deg, #0c4a6e, #0b3557)', fg: '#e3f0f8', mut: '#a3c3d8', ...FIELD },
    theme: '#0369a1',
  },
  emerald: {
    sidebar: { panel: 'linear-gradient(180deg, #065f46 0%, #064236 50%, #03261f 100%)', rail: 'linear-gradient(180deg, #054c38 0%, #04352b 50%, #021e18 100%)', head: '#065f46', fg: '#d3ebe2', mut: '#acd8c7', acc: '#6ee7b7', accBg: 'rgba(52, 211, 153, .22)', ...DARK_SHARED },
    topbar: { bg: 'linear-gradient(90deg, #065f46, #064236)', fg: '#e2f3ec', mut: '#acd8c7', ...FIELD },
    theme: '#047857',
  },
  plum: {
    sidebar: { panel: 'linear-gradient(180deg, #4a1d6b 0%, #33145c 50%, #1c0f3a 100%)', rail: 'linear-gradient(180deg, #3b1756 0%, #29104a 50%, #160b2e 100%)', head: '#4a1d6b', fg: '#e4dbf2', mut: '#bcaad6', acc: '#d8b4fe', accBg: 'rgba(192, 132, 252, .24)', ...DARK_SHARED },
    topbar: { bg: 'linear-gradient(90deg, #4a1d6b, #33145c)', fg: '#efe8f8', mut: '#bcaad6', ...FIELD },
    theme: '#7e22ce',
  },
  graphite: {
    sidebar: { panel: 'linear-gradient(180deg, #273142 0%, #1a2230 50%, #111827 100%)', rail: 'linear-gradient(180deg, #1f2735 0%, #151b26 50%, #0d121c 100%)', head: '#273142', fg: '#d1d7e0', mut: '#9aa4b5', acc: '#93c5fd', accBg: 'rgba(147, 197, 253, .18)', ...DARK_SHARED },
    topbar: { bg: 'linear-gradient(90deg, #273142, #1a2230)', fg: '#e2e6ec', mut: '#9aa4b5', field: 'rgba(255,255,255,.07)', line: 'rgba(255,255,255,.1)' },
    theme: '#475569',
  },
  brand: {
    sidebar: {
      panel: `linear-gradient(180deg, ${mix(COMPANY, 78, '#0b1220')} 0%, ${mix(COMPANY, 42, '#0b1220')} 100%)`,
      rail: `linear-gradient(180deg, ${mix(COMPANY, 62, '#0b1220')} 0%, ${mix(COMPANY, 32, '#0b1220')} 100%)`,
      head: mix(COMPANY, 78, '#0b1220'),
      fg: '#e8eef6',
      mut: '#c3cfdf',
      acc: '#ffffff',
      accBg: 'rgba(255, 255, 255, .2)',
      ...DARK_SHARED,
    },
    topbar: { bg: `linear-gradient(90deg, ${mix(COMPANY, 85, '#0b1220')}, ${mix(COMPANY, 65, '#0b1220')})`, fg: '#ffffff', mut: '#dbe5f1', field: 'rgba(255,255,255,.14)', line: 'rgba(255,255,255,.18)' },
    theme: null,
  },
  frost: {
    sidebar: {
      panel: 'linear-gradient(180deg, #ffffff 0%, #f3f6fb 60%, #e9eef7 100%)',
      rail: 'linear-gradient(180deg, #eef2f9 0%, #e6ecf6 60%, #dde5f2 100%)',
      head: '#ffffff',
      fg: '#283344',
      mut: '#5b6678',
      acc: mix(COMPANY, 82, '#000'),
      accBg: mix(COMPANY, 13, 'transparent'),
      strong: '#0f172a',
      line: 'rgba(15, 23, 42, .09)',
      hover: 'rgba(15, 23, 42, .05)',
    },
    topbar: { bg: 'linear-gradient(90deg, #ffffff, #f3f6fb)', fg: '#1e293b', mut: '#5b6678', field: 'rgba(15,23,42,.05)', line: 'rgba(15,23,42,.1)' },
    theme: null,
  },
}

// The palette of the stored skin, or null for Standard / not set / unknown.
export function resolveSkin(skinRaw: string | null, editsRaw: string | null): SkinPalette | null {
  const key = (skinRaw ?? '').trim() as Skin
  if (!key || key === 'standard' || !(key in PALETTES)) return null
  const k = key as Exclude<Skin, 'standard'>
  const base = PALETTES[k]
  const edit = parseSkinEdits(editsRaw)[k]
  if (!edit) return { key: k, ...base, dark: BUILT_IN[k].dark }
  // a skin with edited colours: the live page recomputes every value from the six fields
  const f: Record<EditKey, string> = { ...BUILT_IN[k], ...edit }
  return {
    key: k,
    sidebar: {
      ...base.sidebar,
      panel: `linear-gradient(180deg, ${f.top} 0%, ${f.bottom} 100%)`,
      rail: `linear-gradient(180deg, ${mix(f.top, 85, '#000')} 0%, ${mix(f.bottom, 85, '#000')} 100%)`,
      head: f.top,
      fg: f.menu,
      mut: mix(f.menu, 75, 'transparent'),
      acc: f.dark,
      accBg: mix(f.dark, 22, 'transparent'),
    },
    topbar: { ...base.topbar, bg: `linear-gradient(90deg, ${f.bar}, ${mix(f.bar, 80, '#000')})`, fg: '#ffffff' },
    theme: f.btn,
    dark: f.dark,
  }
}

// The CSS variables and html attributes for a palette in the given app theme (light = the skin's chrome + theme colour; dark = accent only).
export function skinStyle(p: SkinPalette | null, mode: 'light' | 'dark'): { vars: Record<string, string>; attrs: Record<string, string> } {
  if (!p) return { vars: {}, attrs: {} }
  const brand = mode === 'dark' ? p.dark : p.theme
  const vars: Record<string, string> = brand ? { '--color-brand': brand, '--color-brand-hover': mix(brand, 85, '#000') } : {}
  // data-skin-brand: the theme colour replaces the app's primary-button colour (index.css)
  const brandAttr: Record<string, string> = brand ? { 'data-skin-brand': '1' } : {}
  if (mode === 'dark') return { vars, attrs: { 'data-skin': p.key, 'data-skin-accent': 'dark', ...brandAttr } }
  const s = p.sidebar
  const t = p.topbar
  Object.assign(vars, {
    '--sk-panel': s.panel,
    '--sk-rail': s.rail,
    '--sk-head': s.head,
    '--sk-fg': s.fg,
    '--sk-mut': s.mut,
    '--sk-acc': s.acc,
    '--sk-acc-bg': s.accBg,
    '--sk-strong': s.strong,
    '--sk-line': s.line,
    '--sk-hover': s.hover,
    '--tb-bg': t.bg,
    '--tb-fg': t.fg,
    '--tb-mut': t.mut,
    '--tb-field': t.field,
    '--tb-line': t.line,
  })
  return { vars, attrs: { 'data-skin': p.key, 'data-skin-chrome': p.key === 'frost' ? 'light' : 'dark', ...brandAttr } }
}

const CACHE = 'appSkin'
function cached(): { skin: string | null; edits: string | null } {
  try {
    const v = JSON.parse(localStorage.getItem(CACHE) ?? 'null') as { skin?: unknown; edits?: unknown } | null
    return { skin: typeof v?.skin === 'string' ? v.skin : null, edits: typeof v?.edits === 'string' ? v.edits : null }
  } catch {
    return { skin: null, edits: null }
  }
}

// Called once by the app shell: reads the stored skin (the same query the Theme tab uses, so a save there re-paints at once) and puts its
// variables on <html>. The last answer is kept in localStorage so a reload does not flash the default colours first.
export function useApplyAppSkin() {
  const { theme } = useTheme()
  const consts = useSettingConstants({}, SKIN_CONSTANTS)
  const fromServer = consts.fromServer
  const skin = fromServer ? consts.value('ECUENTA_SINGLE_SIDEBAR_SKIN') : cached().skin
  const edits = fromServer ? consts.value('ECUENTA_THEME_SKIN_EDIT') : cached().edits

  useLayoutEffect(() => {
    if (fromServer) localStorage.setItem(CACHE, JSON.stringify({ skin, edits }))
    const { vars, attrs } = skinStyle(resolveSkin(skin, edits), theme === 'light' ? 'light' : 'dark')
    const root = document.documentElement
    for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v)
    for (const [k, v] of Object.entries(attrs)) root.setAttribute(k, v)
    return () => {
      for (const k of Object.keys(vars)) root.style.removeProperty(k)
      for (const k of Object.keys(attrs)) root.removeAttribute(k)
    }
  }, [skin, edits, theme, fromServer])
}
