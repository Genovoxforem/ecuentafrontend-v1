import { useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, Calendar, ChevronLeft, LogOut, ShieldAlert, Sparkles } from 'lucide-react'
import { SALON_NAV, SALON_PAGE_BY_PATH, canSeeSalonItem } from '../../../features/salon/salonNav'
import { useSalonBoot } from '../../../features/salon/salon.queries'
import { SalonAlertBell } from '../../../features/salon/components/SalonAlertBell'
import { prefetchSalonScreens } from '../../../features/salon/salonScreenChunks'
import { SalonStaleReview } from '../../../features/salon/components/SalonStaleReview'
import { SalonCloseBanner } from '../../../features/salon/components/SalonCloseBanner'
import { SalonFooterSlot } from '../../../features/salon/components/SalonUi'
import { useAuth } from '../../../features/auth/AuthContext'
import { ROUTES } from '../../../routes'
import '../../../features/salon/salon.css'

// Own full-screen frame for the Salon & Spa workspace (custom/salon/app.php), mounted outside AppLayout like the Hotel Suite: the classic app's
// left menu (Operations / Directory / Reports / Setup, filtered by the user's rights from action=boot), a header like the classic top bar (page title,
// alert bell, today's date, the user's name),
// and the user at the bottom. Until boot answers nothing is hidden; if it fails the header says the service is offline.
// The classic app's top bar shows a "‹ Settings" link on the three pages that open from Settings > More setup.
const BACK_TO_SETTINGS = ['/salon/company', '/salon/invoicesetup', '/salon/adminsetup']

export function SalonLayout() {
  const { logout, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [footer, setFooter] = useState<HTMLElement | null>(null)
  const { data: boot, isError, error } = useSalonBoot()

  const isAdmin = !!boot?.user.admin
  // Live (hideIf 'settings'): "Rosters & hours" is in the menu only for someone without Settings; with Settings it opens from Settings > Working hours and time off.
  const settingsItem = SALON_NAV.flatMap((g) => g.items).find((i) => i.id === 'settings')
  const hasSettings = !!settingsItem && canSeeSalonItem(boot?.rights, settingsItem, isAdmin) && !!boot
  const groups = SALON_NAV.map((g) => ({ ...g, items: g.items.filter((i) => canSeeSalonItem(boot?.rights, i, isAdmin) && !(i.id === 'rosters' && hasSettings)) })).filter((g) => g.items.length > 0)
  const page = SALON_PAGE_BY_PATH[location.pathname]
  const blocked = !!page && !!boot && !canSeeSalonItem(boot.rights, page, isAdmin)
  // The classic app prints this chip in the browser's own date format (prettyDate), so this does too.
  const today = new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
  const name = boot?.user.name || user?.login || ''

  useEffect(() => prefetchSalonScreens(), [])

  if (location.pathname === '/salon' || location.pathname === '/salon/') return <Navigate to={ROUTES.salonDashboard} replace />

  return (
    <div className="salon-suite h-screen flex overflow-hidden bg-surface">
      <aside className="w-64 shrink-0 border-r border-border bg-surface-alt h-full flex flex-col">
        <div className="flex items-center gap-3 px-4 py-4 border-b border-border bg-gradient-to-b from-brand/10 to-transparent">
          <span className="shrink-0 w-10 h-10 rounded-xl grid place-items-center bg-brand text-white shadow-md shadow-brand/30">
            <Sparkles size={18} />
          </span>
          <div className="min-w-0 leading-tight">
            <p className="text-base font-bold text-text! truncate">Salon &amp; Spa</p>
            <p className="text-xs text-text-faint truncate">Ecuenta workspace</p>
          </div>
        </div>
        <nav aria-label="Salon menu" className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-3 py-3 space-y-4">
          {groups.map((group) => (
            <div key={group.label}>
              <p className="flex items-center gap-2 px-2 mb-1.5 text-[11px] font-semibold text-text-faint uppercase tracking-[0.16em]">
                <span className="shrink-0">{group.label}</span>
                <span className="h-px flex-1 bg-border" aria-hidden />
              </p>
              <div className="space-y-0.5">
                {group.items.map((i) => (
                  <NavLink
                    key={i.path}
                    to={i.path}
                    title={i.label}
                    className={({ isActive }) =>
                      `group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                        isActive ? 'bg-brand/15 text-text! before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-full before:bg-brand' : 'text-text-muted hover:bg-surface-hover hover:text-text!'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <i.icon size={17} className={`shrink-0 transition-colors ${isActive ? 'text-brand' : 'text-text-faint group-hover:text-text-muted'}`} />
                        <span className="truncate">{i.label}</span>
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="shrink-0 p-3 border-t border-border space-y-0.5">
          <Link to={ROUTES.home} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-text-muted transition-colors hover:bg-surface-hover hover:text-text!">
            <ArrowLeft size={17} className="shrink-0 text-text-faint" /> <span className="truncate">Back to app</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              logout()
              navigate(ROUTES.login)
            }}
            className="w-full flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-text-muted transition-colors hover:bg-danger-bg hover:text-danger-fg"
          >
            <LogOut size={17} className="shrink-0" />
            <span className="truncate">Log Out</span>
          </button>
        </div>
        {name && (
          <div className="shrink-0 flex items-center gap-2.5 border-t border-border px-4 py-3" title={name}>
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand/20 text-xs font-bold uppercase text-brand">{name.trim().slice(0, 1)}</span>
            <b className="min-w-0 truncate text-xs text-text!">{name}</b>
          </div>
        )}
      </aside>
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <header className="relative z-30 shrink-0 flex items-center gap-3.5 px-7 py-4 border-b border-border bg-surface/85 backdrop-blur">
          {BACK_TO_SETTINGS.includes(location.pathname) && (
            <Link to="/salon/settings" aria-label="Back to Settings" title="Back to Settings" className="flex min-h-[34px] items-center gap-1 rounded-full border border-border bg-surface py-1.5 pl-1.5 pr-3 text-[13px] font-semibold text-text-muted transition-colors hover:bg-surface-hover hover:text-text!">
              <ChevronLeft size={16} /> <span>Settings</span>
            </Link>
          )}
          <h1 className="min-w-0 truncate text-[22px] font-semibold leading-tight tracking-[0.005em] text-text!">{page?.title ?? 'Salon'}</h1>
          <div className="ml-auto flex items-center gap-3.5">
            {isError && (
              <span className="text-xs text-danger-fg" title={error instanceof Error ? error.message : undefined}>
                Offline
              </span>
            )}
            {boot && <SalonAlertBell />}
            <span className="flex items-center gap-[7px] rounded-full border border-border bg-surface px-3 py-[7px] text-[13px] font-medium text-text-muted">
              <Calendar size={15} className="text-brand" /> {today}
            </span>
            {name && <span className="inline-flex items-center rounded-full bg-warning-bg px-2.5 py-[3px] text-[11.5px] font-semibold leading-normal text-warning-fg">{name}</span>}
          </div>
        </header>
        {boot && location.pathname !== '/salon/checkout' && (
          <div className="flex shrink-0 flex-col gap-3 px-6 pt-4 empty:hidden">
            <SalonCloseBanner />
            {(location.pathname === '/salon/calendar' || location.pathname === '/salon/reception') && <SalonStaleReview />}
          </div>
        )}
        <div className="salon-main flex-1 min-h-0 flex flex-col overflow-y-auto no-scrollbar p-6">
          {groups.length === 0 && boot ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 py-16">
              <ShieldAlert size={28} className="text-text-faint mb-1" />
              <p className="text-base font-semibold text-text!">No salon access</p>
              <p className="text-sm text-text-faint max-w-sm">You have no Salon &amp; Spa permissions. Ask an administrator to grant them.</p>
            </div>
          ) : blocked ? (
            <div className="py-16 text-center text-sm text-text-muted">You do not have permission for this section.</div>
          ) : (
            <SalonFooterSlot.Provider value={footer}>
              <Outlet />
            </SalonFooterSlot.Provider>
          )}
        </div>
        {/* The pager of every list screen is drawn here (SalonPager), under the scrolling content. */}
        <div ref={setFooter} className="shrink-0 bg-surface px-2 empty:hidden" />
      </div>
    </div>
  )
}
