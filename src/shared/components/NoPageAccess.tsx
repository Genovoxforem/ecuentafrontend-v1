import { Link } from 'react-router-dom'
import { Lock } from 'lucide-react'
import { ROUTES } from '../../routes'

// Shown instead of a page whose menu section the backend menu does not give the signed-in user (BUG-111, shared/nav/pageAccess.ts):
// the module is off on this server or the user has no right to it, so the classic menu does not offer it either.
export function NoPageAccess() {
  return (
    <div className="flex flex-1 items-center justify-center py-16">
      <div role="alert" className="max-w-md rounded-lg border border-border bg-surface p-6 text-center">
        <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-surface-hover text-text-faint">
          <Lock size={22} />
        </span>
        <h2 className="mb-1 text-lg font-semibold text-text!">You do not have access to this page</h2>
        <p className="mb-4 text-sm text-text-muted">Its module is not enabled on this server, or your account has no right to it. Ask an administrator if you need it.</p>
        <Link to={ROUTES.home} className="inline-flex items-center rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover">
          Back to Home
        </Link>
      </div>
    </div>
  )
}
