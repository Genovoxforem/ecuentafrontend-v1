import { Loader2, AlertCircle, RefreshCw } from 'lucide-react'
import { useAuth } from '../../features/auth/AuthContext'
import { useFapiHomeDashboard, withFapiHome, type FapiHomeDashboard } from '../../features/home/home.queries'
import { useComputedHomeDashboard } from '../../features/home/homeDashboardFallback'
import { HomeOverview } from '../../features/home/components/HomeOverview'
import { useBankAccountsFirstPage, type BankAccountRow } from '../../features/banking/banking.queries'
import { NOT_SIGNED_IN_MESSAGE } from '../../shared/legacyHtmlFetch'
import { LegacySessionExpiredCard } from '../../shared/components/BackendUnavailable'

function Loading() {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-3">
      <Loader2 size={32} className="animate-spin text-brand" />
      <p className="text-sm text-text-faint">Loading dashboard…</p>
    </div>
  )
}

function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { logout } = useAuth()
  if (error instanceof Error && error.message === NOT_SIGNED_IN_MESSAGE) return <LegacySessionExpiredCard feature="The dashboard" onLogout={logout} />
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-3 text-center">
      <span className="w-12 h-12 rounded-full grid place-items-center bg-danger-bg text-danger-fg">
        <AlertCircle size={24} />
      </span>
      <p className="text-sm font-medium text-danger">Could not load the dashboard</p>
      <p className="text-xs text-text-faint max-w-md">{error instanceof Error ? error.message : 'Please check your connection and try again.'}</p>
      <button type="button" onClick={onRetry} className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-hover">
        <RefreshCw size={12} /> Try again
      </button>
    </div>
  )
}

// For a user index.php shows no dashboard to: the same widgets, worked out from the invoice lists.
function ComputedDashboard({ username, accounts, fapi }: { username: string; accounts: BankAccountRow[] | undefined; fapi: FapiHomeDashboard | undefined }) {
  const { data, isError, error } = useComputedHomeDashboard(accounts)
  if (isError) return <LoadError error={error} onRetry={() => window.location.reload()} />
  if (!data) return <Loading />
  return <HomeOverview username={username} dashboard={withFapiHome(data, fapi)} />
}

export function DashboardModule() {
  const { user } = useAuth()
  const username = user?.login || 'User'
  // Built from JSON only (API key, no session cookie): the invoice lists and core/fapi/home_dashboard.php. The classic page
  // index.php?mainmenu=home is no longer read (it answered HTML and needed the legacy session; 26 Nov 2026). What that page alone
  // showed (quotation tiles, ZRA warnings, low stock, the purchase-country map) waits on home_dashboard.php carrying it.
  const accounts = useBankAccountsFirstPage()
  const fapi = useFapiHomeDashboard()
  return <ComputedDashboard username={username} accounts={accounts.data} fapi={fapi.data} />
}
