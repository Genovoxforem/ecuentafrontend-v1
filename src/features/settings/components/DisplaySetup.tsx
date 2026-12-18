import { useEffect, useState, type ReactNode } from 'react'
import { Monitor, Pipette } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { useLanguageOptions } from '../../users/users.queries'
import { LanguageSelect } from '../../../shared/components/forms/LanguageSelect'
import { RealToggle } from './RealToggle'
import { useSettingConstants } from '../settingConstants.data'
import { SetupShell } from './SetupShell'

function Row({ label, hint, caption, children }: { label: string; hint?: string; caption?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6 py-3 border-b border-border last:border-0">
      <div className="sm:w-2/5 shrink-0">
        <p className="text-sm text-text-muted">
          {label}
          {hint && <span className="ml-1 text-xs font-normal text-text-faint italic">({hint})</span>}
        </p>
        {caption && <p className="text-xs text-text-faint mt-0.5">{caption}</p>}
      </div>
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  )
}

const inputCls = 'w-full h-9 px-3 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30'
const selectCls = inputCls + ' appearance-none max-w-sm'

function SectionPill({ children }: { children: ReactNode }) {
  return <div className="inline-block rounded-md bg-brand/10 text-brand text-sm font-semibold px-4 py-2 mb-2">{children}</div>
}

function ColorField({ label, value, onChange, defaultLabel }: { label: string; value: string; onChange: (v: string) => void; defaultLabel: string }) {
  const asHex = /^[0-9a-fA-F]{6}$/.test(value) ? `#${value}` : '#ffffff'
  return (
    <Row label={label} caption={`Default: ${defaultLabel}`}>
      <div className="flex items-stretch gap-2 max-w-md">
        <input value={value} onChange={(e) => onChange(e.target.value.replace(/^#/, ''))} className={inputCls} />
        <label className="flex items-center justify-center w-9 h-9 shrink-0 rounded-md border border-input-border bg-input-bg cursor-pointer hover:bg-surface-hover" title="Pick a color">
          <Pipette size={14} className="text-text-muted pointer-events-none" />
          <input type="color" value={asHex} onChange={(e) => onChange(e.target.value.slice(1))} className="sr-only" />
        </label>
      </div>
    </Row>
  )
}

// constName = the classic form's input name for the colour (admin/ihm.php), which is also the stored constant.
const COLOR_FIELDS = [
  { key: 'bg', constName: 'THEME_ELDY_BACKBODY', label: 'Background Color', defaultLabel: 'Ffffff' },
  { key: 'bgTopMenu', constName: 'THEME_ELDY_TOPMENU_BACK1', label: 'Background Color For Top Menu', defaultLabel: 'Unknown' },
  { key: 'bgLeftMenu', constName: 'THEME_ELDY_VERMENU_BACK1', label: 'Background Color For Left Menu', defaultLabel: 'Unknown' },
  { key: 'textPageTitle', constName: 'THEME_ELDY_TEXTTITLENOTAB', label: 'Text Color Of Page Title', defaultLabel: 'Unknown' },
  { key: 'bgTableTitle', constName: 'THEME_ELDY_BACKTITLE1', label: 'Background Color For Table Title Line', defaultLabel: 'Unknown' },
  { key: 'textTableTitle', constName: 'THEME_ELDY_TEXTTITLE', label: 'Text Color For Table Title Line', defaultLabel: 'Unknown' },
  { key: 'textTableTitleLink', constName: 'THEME_ELDY_TEXTTITLELINK', label: 'Text Color For Table Title Link Line', defaultLabel: 'Unknown' },
  { key: 'bgOddLines', constName: 'THEME_ELDY_LINEIMPAIR1', label: 'Background Color For Odd Table Lines', defaultLabel: 'Unknown' },
  { key: 'bgEvenLines', constName: 'THEME_ELDY_LINEPAIR1', label: 'Background Color For Even Table Lines', defaultLabel: 'Unknown' },
  { key: 'links', constName: 'THEME_ELDY_TEXTLINK', label: 'Color Of Links', defaultLabel: 'Unknown' },
  { key: 'highlightHover', constName: 'THEME_ELDY_USE_HOVER', label: "Highlight Color Of The Line When The Mouse Passes Over (Use 'Ffffff' For No Highlight)", defaultLabel: 'Unknown' },
  { key: 'highlightChecked', constName: 'THEME_ELDY_USE_CHECKED', label: "Highlight Color Of The Line When It Is Checked (Use 'Ffffff' For No Highlight)", defaultLabel: 'Unknown' },
] as const

const COLOR_CONSTS = Object.fromEntries(COLOR_FIELDS.map((f) => [f.key, f.constName])) as Record<(typeof COLOR_FIELDS)[number]['key'], string>

// The switches of this screen and the position it used to assume (kept only as the fallback when the constants cannot be read).
const DISPLAY_SWITCHES = {
  MAIN_MULTILANGS: true,
  MAIN_DISABLE_JAVASCRIPT: false,
  MAIN_MENU_HIDE_UNAUTHORIZED: true,
  MAIN_BUTTON_HIDE_UNAUTHORIZED: true,
  MAIN_BUGTRACK_ENABLELINK: false,
  MAIN_HELP_DISABLELINK: false,
  MAIN_CONSOLE_LOGGING_ENABLED: true,
  // Checked live on newecuenta 16 Nov 2026 against admin/ihm.php: logo on, images in the top menu shown, login-page help link hidden.
  MAIN_SHOW_LOGO: true,
  THEME_TOPMENU_DISABLE_IMAGE: false,
  MAIN_HELPCENTER_DISABLELINK: true,
  // the classic "Dark Mode" card's switch (not set on newecuenta, so off)
  THEME_DARKMODEENABLED: false,
}

// Constants shown as text/select values. Checked on newecuenta 12 Dec 2026 against admin/ihm.php: MAIN_LANG_DEFAULT "auto" = Autodetect,
// MAIN_SIZE_LISTE_LIMIT 250, MAIN_SIZE_SHORTLIST_LIMIT 3, MAIN_START_WEEK 1 = Monday, MAIN_FIRSTNAME_NAME_POSITION 0 = "First name Last name",
// MAIN_DEFAULT_WORKING_DAYS "5-Jan", MAIN_DEFAULT_WORKING_HOURS "18-Sep"; the colours, MAIN_MOTD, MAIN_HOME and MAIN_LOGIN_LOGO_SOURCE are not set
// (the classic logo-source select then shows "Product logo and name").
const DISPLAY_VALUES = [
  'MAIN_LANG_DEFAULT',
  'MAIN_SIZE_LISTE_LIMIT',
  'MAIN_SIZE_SHORTLIST_LIMIT',
  'MAIN_START_WEEK',
  'MAIN_DEFAULT_WORKING_DAYS',
  'MAIN_DEFAULT_WORKING_HOURS',
  'MAIN_FIRSTNAME_NAME_POSITION',
  'MAIN_MOTD',
  'MAIN_HOME',
  'MAIN_LOGIN_LOGO_SOURCE',
  ...Object.values(COLOR_CONSTS),
]

const WEEK_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export function DisplaySetup() {
  const consts = useSettingConstants(DISPLAY_SWITCHES, DISPLAY_VALUES)

  // core/fapi/languages.php (users.queries.ts): the locales the classic select lists.
  const { data: languages, isLoading: languagesLoading } = useLanguageOptions()

  // Every field below starts at the stored constant (core/fapi/constants.php). Only the switches save (RealToggle writes through
  // core/ajax/constantonoff.php as you flip them); the text fields and selects have no save wired yet, so Save says so and sends nothing.
  const [form, setForm] = useState<Record<string, string>>({})
  const [filled, setFilled] = useState(false)
  useEffect(() => {
    if (filled || !consts.ready) return
    const next: Record<string, string> = {}
    for (const name of DISPLAY_VALUES) next[name] = consts.value(name) ?? ''
    if (!next.MAIN_LANG_DEFAULT) next.MAIN_LANG_DEFAULT = 'auto'
    if (!next.MAIN_LOGIN_LOGO_SOURCE) next.MAIN_LOGIN_LOGO_SOURCE = 'product'
    setForm(next)
    setFilled(true)
  }, [consts, filled])
  const v = (name: string) => form[name] ?? ''
  const set = (name: string, value: string) => setForm((cur) => ({ ...cur, [name]: value }))
  const [languageSaved, setLanguageSaved] = useState(false)

  const [bgImagePreview, setBgImagePreview] = useState<string | null>(null)

  const [consoleLoggingOpen, setConsoleLoggingOpen] = useState(true)

  const [saved, setSaved] = useState(false)
  function handleSave() {
    setSaved(true)
    setTimeout(() => setSaved(false), 2500)
  }

  return (
    <SetupShell
      icon={Monitor}
      title="Display"
      description="Parameters affecting the look and behaviour of Ecuenta can be modified here."
      onSave={handleSave}
      saved={saved ? 'Not saved to the server: only the switches save (as you flip them); saving the other fields is not wired yet.' : undefined}
    >
      <Card className="!h-auto">
        <SectionPill>Language</SectionPill>
        <Row label="Default Language">
          <div className="flex items-center gap-2 max-w-md">
            <LanguageSelect
              className="flex-1"
              ariaLabel="Default Language"
              value={v('MAIN_LANG_DEFAULT')}
              onChange={(code) => set('MAIN_LANG_DEFAULT', code)}
              disabled={languagesLoading || !filled}
              first={{ value: 'auto', label: 'Autodetect (browser language)' }}
              languages={(languages ?? []).map((l) => ({ value: l.code, label: l.label }))}
            />
            <button
              type="button"
              onClick={() => {
                setLanguageSaved(true)
                setTimeout(() => setLanguageSaved(false), 2000)
              }}
              className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover shrink-0"
            >
              {languageSaved ? 'Not saved: not wired yet' : 'Save'}
            </button>
          </div>
        </Row>
        <Row label="Enable Multilanguage Support For Customer Or Vendor Relationships">
          <RealToggle constName="MAIN_MULTILANGS" initial={consts.on('MAIN_MULTILANGS')} loading={!consts.ready} />
        </Row>
      </Card>

      <Card className="!h-auto">
        <div className="flex items-center justify-between mb-2">
          <p className="text-sm font-bold text-text!">Default Skin Theme</p>
          <span className="text-sm text-brand cursor-default">More Skins To Download</span>
        </div>
        <Row label="Show The Company Logo In The Menu">
          <RealToggle constName="MAIN_SHOW_LOGO" initial={consts.on('MAIN_SHOW_LOGO')} loading={!consts.ready} />
        </Row>
        <Row label="Hide Images In Top Menu" caption="Default: No">
          <RealToggle constName="THEME_TOPMENU_DISABLE_IMAGE" initial={consts.on('THEME_TOPMENU_DISABLE_IMAGE')} loading={!consts.ready} />
        </Row>
        {COLOR_FIELDS.map((f) => (
          <ColorField key={f.key} label={f.label} value={v(f.constName)} onChange={(value) => set(f.constName, value)} defaultLabel={f.defaultLabel} />
        ))}
      </Card>

      <Card className="!h-auto">
        <SectionPill>Dark Mode</SectionPill>
        <Row label="Enable Dark Mode" caption="Switch to a dark color scheme for reduced eye strain in low-light environments">
          <RealToggle constName="THEME_DARKMODEENABLED" initial={consts.on('THEME_DARKMODEENABLED')} loading={!consts.ready} />
        </Row>
      </Card>

      <Card className="!h-auto">
        <SectionPill>Miscellaneous</SectionPill>
        <Row
          label="Disable JavaScript And Ajax Functions"
          caption="Note: for test or debug purpose. For optimization for blind person or text browsers, you may prefer to use the setup on the profile of user"
        >
          <RealToggle constName="MAIN_DISABLE_JAVASCRIPT" initial={consts.on('MAIN_DISABLE_JAVASCRIPT')} loading={!consts.ready} />
        </Row>
        <Row label="Default Max Length For Lists">
          <input value={v('MAIN_SIZE_LISTE_LIMIT')} onChange={(e) => set('MAIN_SIZE_LISTE_LIMIT', e.target.value)} className={inputCls + ' max-w-xs'} />
        </Row>
        <Row label="Default Max Length For Short Lists (i.e. in customer card)">
          <input value={v('MAIN_SIZE_SHORTLIST_LIMIT')} onChange={(e) => set('MAIN_SIZE_SHORTLIST_LIMIT', e.target.value)} className={inputCls + ' max-w-xs'} />
        </Row>
        <Row label="First Day Of The Week">
          <select value={v('MAIN_START_WEEK') || '1'} onChange={(e) => set('MAIN_START_WEEK', e.target.value)} className={selectCls}>
            {WEEK_DAYS.map((d, i) => (
              <option key={d} value={String(i)}>
                {d}
              </option>
            ))}
          </select>
        </Row>
        <Row label="Default Working Days Range In Week (example: 1-5, 1-6)">
          <input value={v('MAIN_DEFAULT_WORKING_DAYS')} onChange={(e) => set('MAIN_DEFAULT_WORKING_DAYS', e.target.value)} className={inputCls + ' max-w-xs'} />
        </Row>
        <Row label="Default Working Hours In Day (example: 9-18)">
          <input value={v('MAIN_DEFAULT_WORKING_HOURS')} onChange={(e) => set('MAIN_DEFAULT_WORKING_HOURS', e.target.value)} className={inputCls + ' max-w-xs'} />
        </Row>
        <Row label="Position Of Name/Lastname">
          <select value={v('MAIN_FIRSTNAME_NAME_POSITION') || '0'} onChange={(e) => set('MAIN_FIRSTNAME_NAME_POSITION', e.target.value)} className={selectCls}>
            <option value="0">First name Last name</option>
            <option value="1">Last name First name</option>
          </select>
        </Row>
        <Row label="Hide Unauthorized Menus Also For Internal Users (just greyed otherwise)">
          <RealToggle constName="MAIN_MENU_HIDE_UNAUTHORIZED" initial={consts.on('MAIN_MENU_HIDE_UNAUTHORIZED')} loading={!consts.ready} />
        </Row>
        <Row label="Hide Unauthorized Action Buttons Also For Internal Users (just greyed otherwise)">
          <RealToggle constName="MAIN_BUTTON_HIDE_UNAUTHORIZED" initial={consts.on('MAIN_BUTTON_HIDE_UNAUTHORIZED')} loading={!consts.ready} />
        </Row>
        <Row label='Show Link "Report A Bug"'>
          <RealToggle constName="MAIN_BUGTRACK_ENABLELINK" initial={consts.on('MAIN_BUGTRACK_ENABLELINK')} loading={!consts.ready} />
        </Row>
        <Row label='Hide Link To Online Help "?"'>
          <RealToggle constName="MAIN_HELP_DISABLELINK" initial={consts.on('MAIN_HELP_DISABLELINK')} loading={!consts.ready} />
        </Row>
        <Row label="Message Of The Day">
          <textarea value={v('MAIN_MOTD')} onChange={(e) => set('MAIN_MOTD', e.target.value)} rows={2} className={inputCls + ' h-auto py-2'} />
        </Row>
      </Card>

      <Card className="!h-auto">
        <p className="text-sm font-bold text-text! mb-2">Login Page</p>
        <Row label='Hide Link "Need Help Or Support" On Login Page'>
          <RealToggle constName="MAIN_HELPCENTER_DISABLELINK" initial={consts.on('MAIN_HELPCENTER_DISABLELINK')} loading={!consts.ready} />
        </Row>
        <Row label="Login Page Message">
          <textarea value={v('MAIN_HOME')} onChange={(e) => set('MAIN_HOME', e.target.value)} rows={2} className={inputCls + ' h-auto py-2'} />
        </Row>
        <Row label="Login Page Logo Source">
          <select value={v('MAIN_LOGIN_LOGO_SOURCE') || 'product'} onChange={(e) => set('MAIN_LOGIN_LOGO_SOURCE', e.target.value)} className={selectCls}>
            <option value="product">Product logo and name</option>
            <option value="company">Company logo and name</option>
          </select>
        </Row>
        <Row label="Background Image (png, jpg)">
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-1.5 w-fit text-sm text-text-muted border border-input-border rounded px-3 py-2 cursor-pointer hover:bg-surface-hover">
              Choose File
              <input type="file" accept="image/png,image/jpeg" className="hidden" onChange={(e) => e.target.files?.[0] && setBgImagePreview(URL.createObjectURL(e.target.files[0]))} />
            </label>
            <div className="w-28 h-20 rounded-md border border-dashed border-border flex items-center justify-center bg-surface overflow-hidden shrink-0">
              {bgImagePreview ? <img src={bgImagePreview} alt="Login background preview" className="max-w-full max-h-full object-contain" /> : <span className="text-xs text-text-faint text-center px-2">No image available</span>}
            </div>
          </div>
        </Row>
      </Card>

      <Card className="!h-auto">
        <button type="button" onClick={() => setConsoleLoggingOpen((v) => !v)} className="flex items-center gap-2 text-sm font-semibold text-text! w-full text-left">
          <span className="text-text-faint">{consoleLoggingOpen ? '⌄' : '›'}</span> ConsoleLogging
        </button>
        {consoleLoggingOpen && (
          <div className="mt-3">
            <Row
              label="EnableConsoleLogging"
              caption="Enable console.log, console.warn, and console.info in browser. Disabling improves performance in Chrome/Edge (V8 engine) by 10-20%."
            >
              <RealToggle constName="MAIN_CONSOLE_LOGGING_ENABLED" initial={consts.on('MAIN_CONSOLE_LOGGING_ENABLED')} loading={!consts.ready} />
            </Row>
          </div>
        )}
      </Card>
    </SetupShell>
  )
}
