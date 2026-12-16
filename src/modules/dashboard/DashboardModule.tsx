import { Loader2, AlertCircle, RefreshCw } from 'lucide-react'
import { useAuth } from '../../features/auth/AuthContext'
import { useFapiHomeDashboard, withFapiHome, type FapiHomeDashboard } from '../../features/home/home.queries'
import { useComputedHomeDashboard } from '../../features/home/homeDashboardFallback'
import { HomeOverview } from '../../features/home/components/HomeOverview'
import { useBankAccountsFirstPage } from '../../features/banking/banking.queries'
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

function ComputedDashboard({ username, fapi }: { username: string; fapi: FapiHomeDashboard | undefined }) {
  const accounts = useBankAccountsFirstPage()
  const { data, isError, error } = useComputedHomeDashboard(accounts.data)
  if (isError) return <LoadError error={error} onRetry={() => window.location.reload()} />
  if (!data) return <Loading />
  return <HomeOverview username={username} dashboard={withFapiHome(data, fapi)} />
}

export function DashboardModule() {
  const { user } = useAuth()
  const username = user?.login || 'User'
  const fapi = useFapiHomeDashboard()
  return <ComputedDashboard username={username} fapi={fapi.data} />
}
