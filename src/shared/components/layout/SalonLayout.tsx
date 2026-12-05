import { useEffect } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, Calendar, LogOut, ShieldAlert, Sparkles } from 'lucide-react'
import { SALON_NAV, SALON_PAGE_BY_PATH, canSeeSalonItem } from '../../../features/salon/salonNav'
import { useSalonBoot } from '../../../features/salon/salon.queries'
import { useAuth } from '../../../features/auth/AuthContext'
import { ROUTES } from '../../../routes'

// Own full-screen frame for the Salon & Spa workspace (custom/salon/app.php), mounted outside AppLayout like the Hotel Suite: the classic app's
// left menu (Operations / Directory / Reports / Setup, filtered by the user's rights from action=boot), a header with the page title and today's date,
// and the user at the bottom. Until boot answers nothing is hidden; if it fails the header says the service is offline.
export function SalonLayout() {
  const { logout, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const { data: boot, isError, error } = useSalonBoot()

  const groups = SALON_NAV.map((g) => ({ ...g, items: g.items.filter((i) => canSeeSalonItem(boot?.rights, i)) })).filter((g) => g.items.length > 0)
  const firstAllowed = groups[0]?.items[0]?.path
  const page = SALON_PAGE_BY_PATH[location.pathname]
  const blocked = !!page && !!boot && !canSeeSalonItem(boot.rights, page)
  const today = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
  const name = boot?.user.name || user?.login || ''

  useEffect(() => {
    if (blocked && firstAllowed && firstAllowed !== location.pathname) navigate(firstAllowed, { replace: true })
  }, [blocked, firstAllowed, location.pathname, navigate])

  if (location.pathname === '/salon' || location.pathname === '/salon/') return <Navigate to={ROUTES.salonDashboard} replace />

  return (
    <div className="h-screen flex overflow-hidden bg-surface">
      <aside className="w-60 shrink-0 border-r border-border bg-surface-alt h-full flex flex-col">
        <div className="flex items-center gap-3 px-4 py-5">
          <span className="shrink-0 w-10 h-10 rounded-xl grid place-items-center bg-brand text-white shadow">
            <Sparkles size={18} />
          </span>
          <div className="leading-tight">
            <p className="text-base font-bold text-text!">Salon &amp; Spa</p>
            <p className="text-xs text-text-faint">Ecuenta workspace</p>
          </div>
        </div>
        <nav className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-2 pb-3 space-y-4">
          {groups.map((group) => (
            <div key={group.label}>
              <p className="px-3 mb-1 text-[10px] font-semibold text-text-faint uppercase tracking-[0.18em]">{group.label}</p>
              <div className="space-y-0.5">
                {group.items.map((i) => (
                  <NavLink
                    key={i.path}
                    to={i.path}
                    className={({ isActive }) => `flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium ${isActive ? 'bg-brand text-white shadow-sm' : 'text-text-muted hover:bg-surface-hover hover:text-text!'}`}
                  >
                    <i.icon size={16} className="shrink-0" />
                    <span className="truncate">{i.label}</span>
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="shrink-0 p-2 border-t border-border space-y-0.5">
          <Link to={ROUTES.home} className="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium text-text-muted hover:bg-surface-hover hover:text-text!">
            <ArrowLeft size={16} className="shrink-0" /> <span className="truncate">Back to app</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              logout()
              navigate(ROUTES.login)
            }}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium text-text-muted hover:bg-surface-hover hover:text-text!"
          >
            <LogOut size={16} className="shrink-0" />
            <span className="truncate">Log Out</span>
          </button>
        </div>
        {name && (
          <div className="shrink-0 border-t border-border px-4 py-3 text-xs text-text-faint truncate" title={name}>
            <b className="text-text!">{name}</b>
          </div>
        )}
      </aside>
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <header className="shrink-0 flex items-center gap-4 px-6 py-3 border-b border-border bg-surface">
          <h1 className="text-xl font-bold text-text! truncate">{page?.title ?? 'Salon'}</h1>
          <div className="ml-auto flex items-center gap-2">
            {isError && (
              <span className="text-xs text-danger-fg" title={error instanceof Error ? error.message : undefined}>
                Offline
              </span>
            )}
            <span className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-xs font-medium text-text-muted">
              <Calendar size={13} /> {today}
            </span>
          </div>
        </header>
        <div className="flex-1 min-h-0 flex flex-col overflow-y-auto no-scrollbar p-6">
          {groups.length === 0 && boot ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 py-16">
              <ShieldAlert size={28} className="text-text-faint mb-1" />
              <p className="text-base font-semibold text-text!">No salon access</p>
              <p className="text-sm text-text-faint max-w-sm">You have no Salon &amp; Spa permissions. Ask an administrator to grant them.</p>
            </div>
          ) : blocked ? null : (
            <Outlet />
          )}
        </div>
      </div>
    </div>
  )
}
