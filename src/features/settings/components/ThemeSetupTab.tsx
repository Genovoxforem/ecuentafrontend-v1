import { useState } from 'react'
import { useDeleteConstant, useSaveConstant } from '../adminSetup.data'
import { Building2, ChevronRight, Feather, Palette, Wallet } from 'lucide-react'
import { useSettingConstants } from '../settingConstants.data'
import { useAdminModules, useSetThemeProfile, useThemeProfiles, type ThemeProfileName } from '../adminSetup.data'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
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
  type CustomKey,
  type EditKey,
  type Skin,
} from '../themeSetup.data'

// The Theme tab of the live Modules/Application setup page (admin/modules.php?mode=theme). The theme colour, "Edit theme colours" and "Customise colours
// and font" are saved with the key API admin/fapi/const_save.php / const_delete.php into the three constants the live page itself stores
// (ECUENTA_SINGLE_SIDEBAR_SKIN, ECUENTA_THEME_SKIN_EDIT, ECUENTA_THEME_CUSTOM: type chaine, note "Setup > Modules > Theme", not listed; read on newecuenta
// 18 Dec 2026). A reset deletes the constant (after a reset on live ECUENTA_THEME_CUSTOM was gone). The two application profiles stay read-only: they
// are not a constant (Lite also hides menu entries), see BUG-211. Their state and the Lite counts are read from admin/fapi/theme.php (round 17); a
// switch posts {action, value} to that file (useSetThemeProfile). The save format is not documented, so the server's refusal is shown if it differs.
const THEME_NOTE = 'Setup > Modules > Theme'
const SKIN_NAMES = ['ECUENTA_SINGLE_SIDEBAR_SKIN', 'ECUENTA_THEME_SKIN_EDIT', 'ECUENTA_THEME_CUSTOM']
const NO_FILTERS = { keyword: '', nature: '', version: '', status: '' }

const card = 'rounded-xl border border-border bg-surface p-5'
const note = 'text-sm text-text-muted'
const btnPrimary = 'rounded-md bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-50'
const btnPlain = 'rounded-md border border-border bg-surface-2 px-4 py-2 text-sm text-text disabled:opacity-50'

const HEX = /^#[0-9a-fA-F]{6}$/

function ColourField({ label, value, showLabel = true, onChange }: { label: string; value: string | null; showLabel?: boolean; onChange?: (v: string) => void }) {
  return (
    <div>
      {showLabel && <span className="mb-1 block text-sm text-text">{label}</span>}
      <div className="flex items-center gap-2">
        {onChange ? (
          <input type="color" value={value && HEX.test(value) ? value : '#000000'} onChange={(e) => onChange(e.target.value)} aria-label={label} className="h-9 w-12 cursor-pointer rounded border border-input-border bg-transparent" />
        ) : (
          // a swatch, not a disabled colour picker (browsers draw a disabled picker empty)
          <span role="img" aria-label={label} className="h-9 w-12 rounded border border-input-border" style={{ background: value ?? 'transparent' }} />
        )}
        <input
          type="text"
          value={value ?? ''}
          placeholder="theme colour"
          readOnly={!onChange}
          onChange={(e) => onChange?.(e.target.value.trim())}
          aria-label={`${label} code`}
          className="h-9 w-28 rounded-md border border-input-border bg-input-bg px-2 text-sm text-text"
        />
      </div>
    </div>
  )
}

function ProfileCard({ icon: Icon, title, text, on, busy, onToggle, children }: { icon: typeof Feather; title: string; text: string; on: boolean | undefined; busy: boolean; onToggle: () => void; children: React.ReactNode }) {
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
        <button
          type="button"
          role="switch"
          aria-checked={on === undefined ? 'mixed' : on}
          aria-label={title}
          disabled={on === undefined || busy}
          onClick={onToggle}
          className={`relative mt-1 inline-block h-[22px] w-[42px] shrink-0 cursor-pointer rounded-full disabled:cursor-not-allowed disabled:opacity-60 ${on ? 'bg-brand' : 'bg-neutral-300 dark:bg-neutral-600'}`}
        >
          <span className={`absolute top-[3px] h-4 w-4 rounded-full bg-white shadow transition-all ${on ? 'left-[23px]' : 'left-[3px]'}`} />
        </button>
      </div>
      <p className="mt-3 inline-block rounded-full border border-border px-2 py-0.5 text-xs text-text-muted" data-profile-state>
        {on === undefined ? 'Loading…' : on ? '● On' : '○ Off'}
      </p>
      {children}
    </section>
  )
}

export function ThemeSetupTab() {
  const consts = useSettingConstants({}, SKIN_NAMES)
  const { data: modules } = useAdminModules(NO_FILTERS)
  const { data: profiles } = useThemeProfiles()
  const setProfile = useSetThemeProfile()
  const confirm = useConfirm()
  const enabled = (cls: string) => modules?.find((m) => m.className === cls)?.enabled
  const inUse = (consts.value('ECUENTA_SINGLE_SIDEBAR_SKIN') ?? '') as Skin | ''
  const edits = parseSkinEdits(consts.value('ECUENTA_THEME_SKIN_EDIT'))
  const custom = parseCustom(consts.value('ECUENTA_THEME_CUSTOM'))
  const editable = SKINS.filter((s) => s.key !== 'standard')
  const [editSkin, setEditSkin] = useState<Exclude<Skin, 'standard'> | ''>('')
  const shownSkin = (editSkin || (inUse && inUse !== 'standard' ? inUse : 'indigo')) as Exclude<Skin, 'standard'>
  const stored: Record<EditKey, string> = { ...BUILT_IN[shownSkin], ...(edits[shownSkin] ?? {}) }
  // colours typed in the Edit theme colours form, per theme, until saved
  const [draftEdits, setDraftEdits] = useState<Partial<Record<Skin, Partial<Record<EditKey, string>>>>>({})
  const colours: Record<EditKey, string> = { ...stored, ...(draftEdits[shownSkin] ?? {}) }
  // the Customise form: null = not touched yet (shows the stored values)
  const [draftCustom, setDraftCustom] = useState<{ colours: Partial<Record<CustomKey, string>>; font: string } | null>(null)
  const customShown = draftCustom ?? custom
  const save = useSaveConstant()
  const remove = useDeleteConstant()
  const busy = save.isPending || remove.isPending
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const run = async (fn: () => Promise<unknown>, done: string) => {
    setMessage(null)
    try {
      await fn()
      setMessage({ ok: true, text: done })
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : 'Could not save.' })
    }
  }
  const put = (name: string, value: string) => save.mutateAsync({ name, value, note: THEME_NOTE, type: 'chaine', visible: 0 })

  const chooseSkin = (key: Skin) => {
    if (busy || key === inUse) return
    void run(() => put('ECUENTA_SINGLE_SIDEBAR_SKIN', key), `Theme colour saved: ${SKINS.find((s) => s.key === key)?.label ?? key}.`)
  }
  // only the colours that differ from the built-in theme are stored, as live stores {"indigo":{"btn":"#312d7b"}}
  const saveSkinEdit = () => {
    const changed: Partial<Record<EditKey, string>> = {}
    for (const [k] of EDIT_FIELDS) if (colours[k].toLowerCase() !== BUILT_IN[shownSkin][k].toLowerCase()) changed[k] = colours[k]
    if (Object.values(changed).some((v) => !HEX.test(v))) return setMessage({ ok: false, text: 'Each colour must be a #rrggbb code.' })
    const next = { ...edits } as Record<string, Partial<Record<EditKey, string>>>
    if (Object.keys(changed).length) next[shownSkin] = changed
    else delete next[shownSkin]
    void run(async () => {
      if (Object.keys(next).length) await put('ECUENTA_THEME_SKIN_EDIT', JSON.stringify(next))
      else await remove.mutateAsync('ECUENTA_THEME_SKIN_EDIT')
      setDraftEdits((d) => ({ ...d, [shownSkin]: undefined }))
    }, 'Theme colours saved.')
  }
  const restoreSkin = () => {
    const next = { ...edits } as Record<string, Partial<Record<EditKey, string>>>
    delete next[shownSkin]
    void run(async () => {
      if (Object.keys(next).length) await put('ECUENTA_THEME_SKIN_EDIT', JSON.stringify(next))
      else await remove.mutateAsync('ECUENTA_THEME_SKIN_EDIT')
      setDraftEdits((d) => ({ ...d, [shownSkin]: undefined }))
    }, 'Built-in colours restored.')
  }
  const saveCustom = () => {
    if (Object.values(customShown.colours).some((v) => !v || !HEX.test(v))) return setMessage({ ok: false, text: 'Each ticked colour must be a #rrggbb code.' })
    void run(async () => {
      await put('ECUENTA_THEME_CUSTOM', JSON.stringify({ ...customShown.colours, font: customShown.font }))
      setDraftCustom(null)
    }, 'Colours and font saved.')
  }
  const resetCustom = () =>
    void run(async () => {
      await remove.mutateAsync('ECUENTA_THEME_CUSTOM')
      setDraftCustom(null)
    }, 'Back to the theme colours.')
  const editCustom = (patch: Partial<{ colours: Partial<Record<CustomKey, string>>; font: string }>) => setDraftCustom({ ...customShown, ...patch })
  const toggleProfile = async (profile: ThemeProfileName, on: boolean) => {
    const label = profile === 'lite' ? 'the Lite version menu' : 'the Payroll application'
    const effect =
      profile === 'lite'
        ? on
          ? `This hides ${profiles?.lite.toHide ?? 'many'} menu entries for this entity (nothing is deleted).`
          : 'This restores the full menu.'
        : on
          ? 'The home page opens the Payroll dashboard and the modules of this profile are activated.'
          : 'This brings the normal home page back; modules stay active.'
    if (!(await confirm({ title: on ? 'Switch on?' : 'Switch off?', message: `Switch ${on ? 'on' : 'off'} ${label} for this entity? ${effect}`, variant: 'default' }))) return
    await run(() => setProfile.mutateAsync({ profile, on }), `${profile === 'lite' ? 'Lite version' : 'Payroll application'} switched ${on ? 'on' : 'off'}. Reload the page to see the menu change.`)
  }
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
          on={profiles?.lite.on}
          busy={setProfile.isPending}
          onToggle={() => profiles && void toggleProfile('lite', !profiles.lite.on)}
        >
          {profiles && (
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" data-lite-counts>
              {(
                [
                  [profiles.lite.kept, 'Lite entries kept'],
                  [profiles.lite.protected, 'protected'],
                  [profiles.lite.toHide, 'entries to hide'],
                  [profiles.lite.toActivate.length, 'modules to activate'],
                ] as const
              ).map(([n, l]) => (
                <div key={l} className="rounded-lg border border-border px-3 py-2">
                  <b className="block text-lg text-text">{n}</b>
                  <span className="text-xs text-text-muted">{l}</span>
                </div>
              ))}
            </div>
          )}
          <p className={`mt-3 ${note}`}>
            Modules of the Lite top menus: <b className="text-text">{LITE_MODULES}</b>.{liteAllOn ? ' Their modules are already active.' : ''} No module is ever deactivated.
          </p>
        </ProfileCard>

        <ProfileCard
          icon={Wallet}
          title="Payroll application"
          text="Use Ecuenta as a payroll application for this entity: the home page opens the Payroll dashboard and Home lists only the payroll-related dashboards (payroll, users, projects, banking, expenses, agenda, mailbox, chat). Switching it off brings everything back; modules stay active."
          on={profiles?.payapp.on}
          busy={setProfile.isPending}
          onToggle={() => profiles && void toggleProfile('payapp', !profiles.payapp.on)}
        >
          <div className="mt-3 grid grid-cols-2 gap-2">
            {PAYROLL_APP_MODULES.map(([cls, label]) => {
              // the state the theme API gives for this entity's profile, else the module list
              const on = profiles?.payapp.modules.find((m) => m.cls === cls)?.active ?? enabled(cls)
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
        <fieldset className="mt-4" disabled={busy}>
          <legend className="mb-2 text-sm font-semibold text-text">Choose a colour</legend>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
            {SKINS.map((s) => (
              <label key={s.key} data-skin={s.key} className={`flex cursor-pointer flex-col gap-2 rounded-lg border p-2 hover:border-brand/60 ${inUse === s.key ? 'border-brand ring-2 ring-brand/40' : 'border-border'}`}>
                <input type="radio" name="ecxSkin" value={s.key} checked={inUse === s.key} onChange={() => chooseSkin(s.key)} className="sr-only" aria-label={s.label} />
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
              <ColourField key={k} label={label} value={colours[k]} onChange={(v) => setDraftEdits((d) => ({ ...d, [shownSkin]: { ...(d[shownSkin] ?? {}), [k]: v } }))} />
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
            <button type="button" disabled={busy} onClick={saveSkinEdit} className={btnPrimary}>Save theme colours</button>
            <button type="button" disabled={busy || !edits[shownSkin]} onClick={restoreSkin} className={btnPlain}>Restore built-in</button>
          </div>
        </div>

        <div className="mt-5 border-t border-border pt-4">
          <h4 className="text-sm font-semibold text-text">Customise colours and font</h4>
          <p className={`mt-1 ${note}`}>Tick a colour to use your own instead of the theme's. Saved for this entity; Reset goes back to the theme colours.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {CUSTOM_FIELDS.map(([k, label, fallback]) => (
              <div key={k}>
                <label className="mb-1 flex items-center gap-1.5 text-sm text-text">
                  <input
                    type="checkbox"
                    checked={k in customShown.colours}
                    onChange={(e) => {
                      const next = { ...customShown.colours }
                      if (e.target.checked) next[k] = customShown.colours[k] ?? fallback ?? colours.btn
                      else delete next[k]
                      editCustom({ colours: next })
                    }}
                    aria-label={`Use ${label}`}
                  />{' '}
                  {label}
                </label>
                <ColourField label={label} value={customShown.colours[k] ?? fallback} showLabel={false} onChange={k in customShown.colours ? (v) => editCustom({ colours: { ...customShown.colours, [k]: v } }) : undefined} />
              </div>
            ))}
            <div>
              <label htmlFor="theme-font" className="mb-1 block text-sm text-text">Font</label>
              <select id="theme-font" value={customShown.font} onChange={(e) => editCustom({ font: e.target.value })} className="h-9 w-full rounded-md border border-input-border bg-input-bg px-2 text-sm text-text">
                {FONTS.map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-4 rounded-lg border border-border px-4 py-3" aria-label="Preview" style={{ fontFamily: FONT_FAMILY[customShown.font] }}>
            <span className="rounded-lg px-3.5 py-1.5 text-sm font-semibold" style={{ background: customShown.colours.btn ?? colours.btn, color: customShown.colours.btn_text ?? '#ffffff' }}>Save invoice</span>
            <span className="text-sm font-semibold" style={{ color: customShown.colours.accent ?? colours.btn }}>A link</span>
            <span className="text-sm" style={{ color: customShown.colours.text ?? undefined }}>Page text sample 123</span>
          </div>
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={busy} onClick={saveCustom} className={btnPrimary}>Save colours and font</button>
            <button type="button" disabled={busy || consts.value('ECUENTA_THEME_CUSTOM') == null} onClick={resetCustom} className={btnPlain}>Reset to theme</button>
          </div>
        </div>
        {message && (
          <p role={message.ok ? 'status' : 'alert'} className={`mt-4 text-sm ${message.ok ? 'text-success-fg' : 'text-danger'}`}>
            {message.text}
          </p>
        )}
      </section>
    </div>
  )
}
