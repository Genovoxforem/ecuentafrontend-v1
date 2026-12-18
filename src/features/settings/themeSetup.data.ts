// The Theme tab of the live admin/modules.php?mode=theme (newecuenta, read 12 Dec 2026 after the approved modules unlock).
// Reads: core/fapi/constants.php for the three constants the page stores (the theme in use, the edited theme colours, the custom colours and font)
// and admin/fapi/modules.php for the module states its two profile cards list. Writes: the page posts action=ecx_theme_set to the classic
// admin/modules.php (session form); the React tab saves the same three constants with admin/fapi/const_save.php / const_delete.php. The on/off state of the Lite and
// Payroll application profiles and the Lite counts (entries kept / protected / to hide) are not in any API either.

export type Skin = 'standard' | 'indigo' | 'ocean' | 'emerald' | 'plum' | 'graphite' | 'brand' | 'frost'

// The eight colours of "Choose a colour", with the swatch the page draws (its inline gradient).
export const SKINS: Array<{ key: Skin; label: string; swatch: string }> = [
  { key: 'standard', label: 'Standard', swatch: 'linear-gradient(135deg,#f6f9fc 0 50%,#111827 50% 100%)' },
  { key: 'indigo', label: 'Midnight indigo', swatch: 'linear-gradient(180deg,#1e1b4b,#1c2559 45%,#0f172a)' },
  { key: 'ocean', label: 'Ocean blue', swatch: 'linear-gradient(180deg,#0c4a6e,#0b3557 50%,#082035)' },
  { key: 'emerald', label: 'Emerald', swatch: 'linear-gradient(180deg,#065f46,#064236 50%,#03261f)' },
  { key: 'plum', label: 'Royal plum', swatch: 'linear-gradient(180deg,#4a1d6b,#33145c 50%,#1c0f3a)' },
  { key: 'graphite', label: 'Graphite', swatch: 'linear-gradient(180deg,#273142,#1a2230 50%,#111827)' },
  { key: 'brand', label: 'Brand colour', swatch: 'linear-gradient(180deg,color-mix(in srgb,#397db9 78%,#0b1220),color-mix(in srgb,#397db9 42%,#0b1220))' },
  { key: 'frost', label: 'Frost (light)', swatch: 'linear-gradient(180deg,#ffffff,#f3f6fb 60%,#e9eef7)' },
]

// "Colour codes and font of each theme": the table the page prints (built-in values).
export const COLOUR_CODES: Array<[string, string, string, string, string, string, string, string]> = [
  ['Standard', '#f6f9fc / #111827', 'built-in', '#397db9', '#ffffff', '#397db9', '#7c95ff', 'built-in'],
  ['Midnight indigo', '#1e1b4b → #0f172a', '#1e1b4b → #1c2559', '#4f46e5', '#ffffff', '#4f46e5', '#a5b4fc', '#d7dcf0'],
  ['Ocean blue', '#0c4a6e → #082035', '#0c4a6e → #0b3557', '#0369a1', '#ffffff', '#0369a1', '#7dd3fc', '#d4e6f2'],
  ['Emerald', '#065f46 → #03261f', '#065f46 → #064236', '#047857', '#ffffff', '#047857', '#6ee7b7', '#d3ebe2'],
  ['Royal plum', '#4a1d6b → #1c0f3a', '#4a1d6b → #33145c', '#7e22ce', '#ffffff', '#7e22ce', '#d8b4fe', '#e4dbf2'],
  ['Graphite', '#273142 → #111827', '#273142 → #1a2230', '#475569', '#ffffff', '#475569', '#93c5fd', '#d1d7e0'],
  ['Brand colour', 'company colour, darkened', 'company colour 85% → 65%', 'company colour (#397db9)', '#ffffff', 'company colour', '#7c95ff', '#e8eef6'],
  ['Frost (light)', '#ffffff → #e9eef7', '#ffffff → #f3f6fb (text #1e293b)', '#397db9', '#ffffff', '#397db9', '#7c95ff', '#283344'],
]

export type EditKey = 'top' | 'bottom' | 'bar' | 'btn' | 'menu' | 'dark'
export const EDIT_FIELDS: Array<[EditKey, string]> = [
  ['top', 'Sidebar top'],
  ['bottom', 'Sidebar bottom'],
  ['bar', 'Top bar'],
  ['btn', 'Buttons and accents'],
  ['menu', 'Menu text'],
  ['dark', 'Accent in dark mode'],
]

// The built-in colours of each theme the "Edit theme colours" form starts from (the page's script data, minus this entity's edits; Midnight indigo's
// button is the table's #4f46e5). Brand colour is derived from the company colour; these are the values the page printed for #397db9.
export const BUILT_IN: Record<Exclude<Skin, 'standard'>, Record<EditKey, string>> = {
  indigo: { top: '#1e1b4b', bottom: '#0f172a', bar: '#1e1b4b', btn: '#4f46e5', menu: '#d7dcf0', dark: '#a5b4fc' },
  ocean: { top: '#0c4a6e', bottom: '#082035', bar: '#0c4a6e', btn: '#0369a1', menu: '#d4e6f2', dark: '#7dd3fc' },
  emerald: { top: '#065f46', bottom: '#03261f', bar: '#065f46', btn: '#047857', menu: '#d3ebe2', dark: '#6ee7b7' },
  plum: { top: '#4a1d6b', bottom: '#1c0f3a', bar: '#4a1d6b', btn: '#7e22ce', menu: '#e4dbf2', dark: '#d8b4fe' },
  graphite: { top: '#273142', bottom: '#111827', bar: '#273142', btn: '#475569', menu: '#d1d7e0', dark: '#93c5fd' },
  brand: { top: '#2f6599', bottom: '#1c3655', bar: '#356fa5', btn: '#397db9', menu: '#e8eef6', dark: '#7c95ff' },
  frost: { top: '#ffffff', bottom: '#e9eef7', bar: '#ffffff', btn: '#397db9', menu: '#283344', dark: '#7c95ff' },
}

export const FONTS: Array<[string, string]> = [
  ['instrument', 'Instrument Sans (default)'],
  ['inter', 'Inter'],
  ['roboto', 'Roboto'],
  ['opensans', 'Open Sans'],
  ['lato', 'Lato'],
  ['poppins', 'Poppins'],
  ['nunito', 'Nunito Sans'],
  ['system', 'System (Segoe UI / San Francisco)'],
]
export const FONT_FAMILY: Record<string, string> = {
  instrument: '"Instrument Sans", "Segoe UI", sans-serif',
  inter: '"Inter", "Segoe UI", sans-serif',
  roboto: '"Roboto", "Segoe UI", sans-serif',
  opensans: '"Open Sans", "Segoe UI", sans-serif',
  lato: '"Lato", "Segoe UI", sans-serif',
  poppins: '"Poppins", "Segoe UI", sans-serif',
  nunito: '"Nunito Sans", "Segoe UI", sans-serif',
  system: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
}

export type CustomKey = 'btn' | 'btn_text' | 'accent' | 'text'
// "Customise colours and font": a ticked colour is stored in ECUENTA_THEME_CUSTOM under its key. The page fills an unticked field with these
// (button text #ffffff and page text #1f2937 seen on newecuenta); for button and accent it was not seen what an unticked field shows.
export const CUSTOM_FIELDS: Array<[CustomKey, string, string | null]> = [
  ['btn', 'Button colour', null],
  ['btn_text', 'Button text colour', '#ffffff'],
  ['accent', 'Links and accents', null],
  ['text', 'Page text colour (light mode)', '#1f2937'],
]

// The module lists of the two profile cards, with the page's own short labels.
export const LITE_MODULES = 'modAccounting (Settings, General Ledger) · modHRM (Employees) · modSociete (Purchases, Sales) · modFournisseur (Purchases) · modFacture (Sales) · modBanque (Banking) · modLoan (Banking) · modPrelevement (Banking) · modProduct (Products) · modStock (Warehouses)'
export const LITE_CLASSES = ['modAccounting', 'modHRM', 'modSociete', 'modFournisseur', 'modFacture', 'modBanque', 'modLoan', 'modPrelevement', 'modProduct', 'modStock']
export const PAYROLL_APP_MODULES: Array<[string, string]> = [
  ['modUser', 'Users'],
  ['modPayrollV2', 'Payroll V2'],
  ['modProjet', 'Projects'],
  ['modMailbox', 'Mailbox'],
  ['modChat', 'Chat'],
  ['modBanque', 'Banking'],
  ['modExpenseReport', 'Expense reports'],
  ['modAgenda', 'Agenda'],
]

const HEX = /^#[0-9a-fA-F]{6}$/

// ECUENTA_THEME_SKIN_EDIT = {"indigo":{"btn":"#312d7b"}}: the edited colours per theme (only valid #rrggbb values are kept).
export function parseSkinEdits(raw: string | null): Partial<Record<Skin, Partial<Record<EditKey, string>>>> {
  try {
    const d = raw ? (JSON.parse(raw) as Record<string, Record<string, unknown>>) : {}
    const out: Partial<Record<Skin, Partial<Record<EditKey, string>>>> = {}
    for (const [skin, cols] of Object.entries(d ?? {})) {
      if (!(skin in BUILT_IN) || !cols || typeof cols !== 'object') continue
      const kept = Object.fromEntries(Object.entries(cols).filter(([k, v]) => EDIT_FIELDS.some(([e]) => e === k) && typeof v === 'string' && HEX.test(v)))
      if (Object.keys(kept).length) out[skin as Skin] = kept as Partial<Record<EditKey, string>>
    }
    return out
  } catch {
    return {}
  }
}

// ECUENTA_THEME_CUSTOM = {"btn":"#282475","accent":"#262367","font":"system"}: a colour present is a ticked field.
export function parseCustom(raw: string | null): { colours: Partial<Record<CustomKey, string>>; font: string } {
  try {
    const d = raw ? (JSON.parse(raw) as Record<string, unknown>) : {}
    const colours = Object.fromEntries(CUSTOM_FIELDS.map(([k]) => [k, d?.[k]]).filter(([, v]) => typeof v === 'string' && HEX.test(v as string))) as Partial<Record<CustomKey, string>>
    const font = typeof d?.font === 'string' && FONTS.some(([f]) => f === d.font) ? (d.font as string) : 'instrument'
    return { colours, font }
  } catch {
    return { colours: {}, font: 'instrument' }
  }
}
