import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ROUTES } from '../../../routes'
import { ModulesPasswordGate } from './ModulesPasswordGate'
import { isModulesUnlocked } from '../modulesPassword.data'
import { Cog } from 'lucide-react'
import { SetupShell } from './SetupShell'
import { OtherSetupConstants } from './OtherSetupConstants'
import { MenuEntriesAdmin } from './MenuEntries'
import { OtherSetupModules } from './OtherSetupModules'
import { ThemeSetupTab } from './ThemeSetupTab'

// "Available App/Modules" reads admin/fapi/modules.php, "Const" admin/fapi/consts.php and "Menu Setup" the admin/menus list (MenuEntries.tsx).
// The tab bar is the one the live admin/modules.php, admin/const.php and admin/menus/index.php share (newecuenta, 12 Dec 2026): Available
// app/modules, Theme, Const, Menu Setup. Theme (admin/modules.php?mode=theme) is ThemeSetupTab (colours saved as constants, profiles read-only). The
// Find External / Deploy / Develop modes are no longer tabs on the live page, so they are not shown (ExternalModulesTabs.tsx is kept unused).
const TABS = ['Available App/Modules', 'Theme', 'Const', 'Menu Setup'] as const
type Tab = (typeof TABS)[number]

// The live titles: the module list is "Modules/Application setup" with no line under it; admin/const.php is "Other Setup" with its line;
// admin/menus/index.php has neither a heading nor that line (browser title "Menus"), so Menu Setup keeps the "Other Setup" banner without the line.
const TITLE: Record<Tab, string> = { 'Available App/Modules': 'Modules/Application setup', Theme: 'Modules/Application setup', Const: 'Other Setup', 'Menu Setup': 'Other Setup' }
// The two tabs that are modes of the live admin/modules.php, which asks for the modules password first (Theme = mode=theme).
const MODULE_PAGE_TABS: readonly Tab[] = ['Available App/Modules', 'Theme']
const CONST_LINE = 'This page allows you to edit (override) parameters not available in other pages. These are mostly reserved parameters for developers/advanced troubleshooting only.'

export function OtherSetup() {
  // ?tab=modules opens the module list (the target of the "back to module list" button on the module setup pages).
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [tab, setTab] = useState<Tab>(params.get('tab') === 'modules' ? 'Available App/Modules' : 'Const')
  // The classic module page asks for a password first ("Login for Modules") and keeps the unlock for the session; here for the current sign-in.
  const [modulesUnlocked, setModulesUnlocked] = useState(isModulesUnlocked)
  // the live module page asks for the modules password before the list and the Theme tab; Const and Menu Setup are other pages with no password
  const locked = MODULE_PAGE_TABS.includes(tab) && !modulesUnlocked

  return (
    <SetupShell
      icon={Cog}
      title={TITLE[tab]}
      description={tab === 'Const' ? CONST_LINE : undefined}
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

      {locked && <ModulesPasswordGate onUnlock={() => setModulesUnlocked(true)} onBack={() => navigate(ROUTES.home)} />}

      {!locked && tab === 'Available App/Modules' && <OtherSetupModules />}

      {!locked && tab === 'Theme' && <ThemeSetupTab />}

      {tab === 'Const' && <OtherSetupConstants />}

      {tab === 'Menu Setup' && <MenuEntriesAdmin />}
    </SetupShell>
  )
}
