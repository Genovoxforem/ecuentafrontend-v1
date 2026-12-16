import { useState } from 'react'
import { Building2, ChevronRight, Feather, Palette, Wallet } from 'lucide-react'
import { useSettingConstants } from '../settingConstants.data'
import { useAdminModules } from '../adminSetup.data'
import {
  BUILT_IN,
  COLOUR_CODES,
  CUSTOM_FIELDS,
  EDIT_FIELDS,
  FONT_FAMILY,
  FONTS,
  LITE_CLASSES,
  LITE_MODULES,
  PAYROLL_APP_MODULES,
  SKINS,
  parseCustom,
  parseSkinEdits,
  type EditKey,
  type Skin,
} from '../themeSetup.data'

// The Theme tab of the live Modules/Application setup page (admin/modules.php?mode=theme), read-only: see themeSetup.data.ts for what is read
// and why nothing can be saved yet.
const NO_SAVE = 'Saving is not available yet: no API saves the theme settings (the live page posts its own form).'
const NO_STATE = 'Not available: no API gives the state of this profile.'
const SKIN_NAMES = ['ECUENTA_SINGLE_SIDEBAR_SKIN', 'ECUENTA_THEME_SKIN_EDIT', 'ECUENTA_THEME_CUSTOM']
const NO_FILTERS = { keyword: '', nature: '', version: '', status: '' }

const card = 'rounded-xl border border-border bg-surface p-5'
const note = 'text-sm text-text-muted'
const btnPrimary = 'rounded-md bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-50'
const btnPlain = 'rounded-md border border-border bg-surface-2 px-4 py-2 text-sm text-text disabled:opacity-50'

function ColourField({ label, value, showLabel = true }: { label: string; value: string | null; showLabel?: boolean }) {
  return (
    <div>
      {showLabel && <span className="mb-1 block text-sm text-text">{label}</span>}
      <div className="flex items-center gap-2">
        {/* a swatch, not a disabled colour picker (browsers draw a disabled picker empty) */}
        <span role="img" aria-label={label} className="h-9 w-12 rounded border border-input-border" style={{ background: value ?? 'transparent' }} />
        <input type="text" value={value ?? ''} placeholder="theme colour" readOnly aria-label={`${label} code`} className="h-9 w-28 rounded-md border border-input-border bg-input-bg px-2 text-sm text-text" />
      </div>
    </div>
  )
}

function ProfileCard({ icon: Icon, title, text, children }: { icon: typeof Feather; title: string; text: string; children: React.ReactNode }) {
  return (
    <section className={card}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand">
            <Icon size={18} />
          </span>
          <div>
            <h3 className="text-base font-semibold text-text!">{title}</h3>
            <p className={`mt-1 ${note}`}>{text}</p>
          </div>
        </div>
        <span role="switch" aria-checked="mixed" aria-disabled="true" aria-label={title} title={NO_STATE} className="relative mt-1 inline-block h-6 w-11 shrink-0 cursor-not-allowed rounded-full bg-neutral-300 opacity-60 dark:bg-neutral-600" />
      </div>
      <p className="mt-3 inline-block rounded-full border border-border px-2 py-0.5 text-xs text-text-muted">{NO_STATE}</p>
      {children}
    </section>
  )
}

export function ThemeSetupTab() {
  const consts = useSettingConstants({}, SKIN_NAMES)
  const { data: modules } = useAdminModules(NO_FILTERS)
  const enabled = (cls: string) => modules?.find((m) => m.className === cls)?.enabled
  const inUse = (consts.value('ECUENTA_SINGLE_SIDEBAR_SKIN') ?? '') as Skin | ''
  const edits = parseSkinEdits(consts.value('ECUENTA_THEME_SKIN_EDIT'))
  const custom = parseCustom(consts.value('ECUENTA_THEME_CUSTOM'))
  const editable = SKINS.filter((s) => s.key !== 'standard')
  const [editSkin, setEditSkin] = useState<Exclude<Skin, 'standard'> | ''>('')
  const shownSkin = (editSkin || (inUse && inUse !== 'standard' ? inUse : 'indigo')) as Exclude<Skin, 'standard'>
  const colours: Record<EditKey, string> = { ...BUILT_IN[shownSkin], ...(edits[shownSkin] ?? {}) }
  const liteAllOn = modules && LITE_CLASSES.every((c) => enabled(c))
  const payOff = PAYROLL_APP_MODULES.filter(([c]) => modules && enabled(c) === false).map(([, l]) => l)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface-2 px-4 py-2.5 text-sm">
        <Building2 size={16} className="text-text-muted" />
        <b className="text-text">{consts.entity === 1 ? 'Master entity' : 'Entity'}</b>
        <span className="text-text-muted">{consts.entity != null ? `Entity #${consts.entity} — ` : ''}these settings apply to this entity only; other entities keep their own.</span>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 xl:max-w-5xl">
        <ProfileCard
          icon={Feather}
          title="Load Default Modules of Lite Version"
          text="Show the menu of the Lite version for this entity: the Lite entries stay, the other entries are hidden. User management, multi-company and setup always stay available. Nothing is deleted — switching it off restores the menu as it was."
        >
          <p className={`mt-3 ${note}`}>Lite entries kept, protected, entries to hide and modules to activate: not available (no API gives these counts).</p>
          <p className={`mt-3 ${note}`}>
            Modules of the Lite top menus: <b className="text-text">{LITE_MODULES}</b>.{liteAllOn ? ' Their modules are already active.' : ''} No module is ever deactivated.
          </p>
        </ProfileCard>

        <ProfileCard
          icon={Wallet}
          title="Payroll application"
          text="Use Ecuenta as a payroll application for this entity: the home page opens the Payroll dashboard and Home lists only the payroll-related dashboards (payroll, users, projects, banking, expenses, agenda, mailbox, chat). Switching it off brings everything back; modules stay active."
        >
          <div className="mt-3 grid grid-cols-2 gap-2">
            {PAYROLL_APP_MODULES.map(([cls, label]) => {
              const on = enabled(cls)
              return (
                <div key={cls} data-module={cls} className="rounded-lg border border-border px-3 py-2">
                  <b className="block text-sm text-text">{label}</b>
                  <span className="text-xs text-text-muted">{on === undefined ? '—' : on ? '✓ active' : 'off — activated when you switch on'}</span>
                </div>
              )
            })}
          </div>
          {payOff.length > 0 && (
            <p className={`mt-3 ${note}`}>
              Activated in this entity when you switch on: <b className="text-text">{payOff.join(', ')}</b>. No module is ever deactivated.
            </p>
          )}
        </ProfileCard>
      </div>

      <section className={card}>
        <div className="flex gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand">
            <Palette size={18} />
          </span>
          <div>
            <h3 className="text-base font-semibold text-text!">Theme colour</h3>
            <p className={`mt-1 ${note}`}>One colour for this entity: the sidebar, the top bar, buttons, links, tabs, checkboxes and badges. Dark mode uses a lighter tone of the same colour.</p>
          </div>
        </div>
        <fieldset className="mt-4" disabled title={NO_SAVE}>
          <legend className="mb-2 text-sm font-semibold text-text">Choose a colour</legend>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
            {SKINS.map((s) => (
              <label key={s.key} data-skin={s.key} className={`flex cursor-not-allowed flex-col gap-2 rounded-lg border p-2 ${inUse === s.key ? 'border-brand ring-2 ring-brand/40' : 'border-border'}`}>
                <input type="radio" name="ecxSkin" value={s.key} checked={inUse === s.key} readOnly className="sr-only" aria-label={s.label} />
                <span className="h-14 rounded-md" style={{ background: s.swatch }} aria-hidden="true" />
                <span className="text-center text-xs font-semibold text-text">{s.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <p className={`mt-2 ${note}`}>Colours both menu layouts of this entity: the classic icon rail + panel and the single sidebar. Standard keeps the built-in colours.</p>

        <details className="mt-3">
          <summary className="flex cursor-pointer items-center gap-1 text-sm font-semibold text-text">
            <ChevronRight size={14} /> Colour codes and font of each theme
          </summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  {['Theme', 'Sidebar', 'Top bar', 'Button', 'Button text', 'Links / accents', 'Accent (dark mode)', 'Menu text'].map((h) => (
                    <th key={h} className="px-2 py-1.5 font-semibold text-text">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {COLOUR_CODES.map((row) => (
                  <tr key={row[0]} className="border-b border-border last:border-0">
                    {row.map((c, i) => (
                      <td key={i} className={`px-2 py-1.5 ${i === 0 ? 'font-medium text-text' : 'text-text-muted'}`}>{c}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className={`mt-2 ${note}`}>
              Font (every theme): <b className="text-text">Instrument Sans</b>, fallback Segoe UI / sans-serif. Body text 14px; labels 13px; drawer name 15px semibold; buttons 14px medium. Text on buttons is white; dark mode keeps the button colour and uses the lighter accent for links.
            </p>
          </div>
        </details>

        <div className="mt-5 border-t border-border pt-4">
          <h4 className="text-sm font-semibold text-text">Edit theme colours</h4>
          <p className={`mt-1 ${note}`}>Change the colours of a theme for this entity. Edited themes are marked; "Restore built-in" puts the original colours back.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="theme-edit-skin" className="mb-1 block text-sm text-text">Theme</label>
              <select id="theme-edit-skin" value={shownSkin} onChange={(e) => setEditSkin(e.target.value as Exclude<Skin, 'standard'>)} className="h-9 w-full rounded-md border border-input-border bg-input-bg px-2 text-sm text-text">
                {editable.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                    {edits[s.key] ? ' (edited)' : ''}
                    {inUse === s.key ? ' (in use)' : ''}
                  </option>
                ))}
              </select>
            </div>
            {EDIT_FIELDS.map(([k, label]) => (
              <ColourField key={k} label={label} value={colours[k]} />
            ))}
          </div>
          <div className="mt-3 flex h-28 overflow-hidden rounded-lg border border-border" aria-label="Preview">
            <div className="flex w-16 flex-col gap-2 px-2 py-3" style={{ background: `linear-gradient(180deg, ${colours.top}, ${colours.bottom})` }}>
              {[0, 1, 2].map((i) => (
                <i key={i} className="block h-1.5 rounded opacity-85" style={{ background: colours.menu }} />
              ))}
            </div>
            <div className="flex flex-1 flex-col bg-surface">
              <div className="h-7" style={{ background: colours.bar }} />
              <div className="flex flex-1 items-center gap-4 px-4">
                <span className="rounded-lg px-3.5 py-1.5 text-sm font-semibold text-white" style={{ background: colours.btn }}>Button</span>
                <span className="text-sm font-semibold" style={{ color: colours.btn }}>Link / accent</span>
              </div>
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            <button type="button" disabled title={NO_SAVE} className={btnPrimary}>Save theme colours</button>
            <button type="button" disabled title={NO_SAVE} className={btnPlain}>Restore built-in</button>
          </div>
        </div>

        <div className="mt-5 border-t border-border pt-4">
          <h4 className="text-sm font-semibold text-text">Customise colours and font</h4>
          <p className={`mt-1 ${note}`}>Tick a colour to use your own instead of the theme's. Saved for this entity; Reset goes back to the theme colours.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {CUSTOM_FIELDS.map(([k, label, fallback]) => (
              <div key={k}>
                <label className="mb-1 flex items-center gap-1.5 text-sm text-text">
                  <input type="checkbox" checked={k in custom.colours} disabled readOnly aria-label={`Use ${label}`} /> {label}
                </label>
                <ColourField label={label} value={custom.colours[k] ?? fallback} showLabel={false} />
              </div>
            ))}
            <div>
              <label htmlFor="theme-font" className="mb-1 block text-sm text-text">Font</label>
              <select id="theme-font" value={custom.font} disabled className="h-9 w-full rounded-md border border-input-border bg-input-bg px-2 text-sm text-text">
                {FONTS.map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-4 rounded-lg border border-border px-4 py-3" aria-label="Preview" style={{ fontFamily: FONT_FAMILY[custom.font] }}>
            <span className="rounded-lg px-3.5 py-1.5 text-sm font-semibold" style={{ background: custom.colours.btn ?? colours.btn, color: custom.colours.btn_text ?? '#ffffff' }}>Save invoice</span>
            <span className="text-sm font-semibold" style={{ color: custom.colours.accent ?? colours.btn }}>A link</span>
            <span className="text-sm" style={{ color: custom.colours.text ?? undefined }}>Page text sample 123</span>
          </div>
          <div className="mt-3 flex gap-2">
            <button type="button" disabled title={NO_SAVE} className={btnPrimary}>Save colours and font</button>
            <button type="button" disabled title={NO_SAVE} className={btnPlain}>Reset to theme</button>
          </div>
        </div>
        <p className="mt-4 text-xs text-text-faint">{NO_SAVE}</p>
      </section>
    </div>
  )
}
