import { useState } from 'react'
import { ListTree } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { SetupShell } from './SetupShell'
import { MenuEntriesAdmin, MenuEntryForm } from './MenuEntries'
import { useSettingConstants } from '../settingConstants.data'

// Built from reading admin/menus.php (MenuHandlers tab, writes MAIN_MENU_STANDARD/MAIN_MENU_SMARTPHONE consts, no JSON API: still disabled) and
// admin/menus/index.php (Menu Admin tab, llx_menu CRUD): the Menu Admin and Add Menu Entry tabs run on admin/menus/fapi (menus.php, menu_save.php,
// menu_delete.php, menu_move.php), see MenuEntries.tsx.
const TABS = ['Menu Handlers', 'Menu Admin', 'Add Menu Entry'] as const
type Tab = (typeof TABS)[number]

// The four stored menu-manager constants (core/fapi/constants.php): standard / smartphone, internal / external users. On newecuenta all four hold
// eldy_menu.php (17 Nov 2026) while the classic admin/menus.php shows its four selects empty and disabled, so this shows the stored text, read only.
const MENU_ROWS = [
  { label: 'Default Menu Manager', internal: 'MAIN_MENU_STANDARD', external: 'MAIN_MENUFRONT_STANDARD' },
  { label: 'Default Menu Manager For Smartphone', internal: 'MAIN_MENU_SMARTPHONE', external: 'MAIN_MENUFRONT_SMARTPHONE' },
]

export function MenusSetup() {
  const [tab, setTab] = useState<Tab>('Menu Handlers')
  const consts = useSettingConstants({}, MENU_ROWS.flatMap((r) => [r.internal, r.external]))

  return (
    <SetupShell
      icon={ListTree}
      title="Menus"
      tabs={TABS.map((t) => (
        <button
          key={t}
          type="button"
          onClick={() => setTab(t)}
          className={`px-4 py-2 text-sm font-semibold uppercase tracking-wide border-b-2 ${
            tab === t ? 'border-brand text-brand' : 'border-transparent text-text-muted hover:text-text'
          }`}
        >
          {t}
        </button>
      ))}
    >

      {tab === 'Menu Handlers' && (
        <>
          <p className="text-sm text-text-muted">Choose here the menu manager to use for standard usage, and for smartphone usage.</p>
          <Card className="!h-auto !p-0 overflow-hidden">
            <div className="grid grid-cols-[1fr_120px_120px] px-4 py-2.5 border-b border-border text-sm font-semibold text-text!">
              <span>Menu</span>
              <span>Internal Users</span>
              <span>External Users</span>
            </div>
            {MENU_ROWS.map((row, i) => (
              <div key={row.label} className={`grid grid-cols-[1fr_120px_120px] px-4 py-3 items-center ${i === 0 ? 'border-b border-border' : ''}`}>
                <span className="text-sm text-brand">{row.label}</span>
                {[row.internal, row.external].map((name) => (
                  <span key={name} className="text-sm text-text-muted" title={`Stored constant ${name}`}>
                    {consts.value(name) ?? (consts.ready ? 'Not set' : '…')}
                  </span>
                ))}
              </div>
            ))}
          </Card>
          <div>
            <button type="button" disabled title="No real API exists for this page — see the module's other Setup pages" className="rounded-lg bg-neutral-bg px-6 py-2.5 text-sm font-medium text-text-faint cursor-default">
              Save
            </button>
          </div>
        </>
      )}

      {tab === 'Menu Admin' && (
        <>
          <p className="text-sm text-text-muted">Add, remove, or reorder custom top/left menu entries (llx_menu).</p>
          <MenuEntriesAdmin />
        </>
      )}

      {tab === 'Add Menu Entry' && (
        <>
          <p className="text-sm text-text-muted">Add a new custom top or left menu entry.</p>
          <MenuEntryForm handlers={['all']} onDone={() => setTab('Menu Admin')} />
        </>
      )}
    </SetupShell>
  )
}
