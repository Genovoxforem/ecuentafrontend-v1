import { useState } from 'react'
import { CheckCheck, ShieldCheck, TriangleAlert, UsersRound, X } from 'lucide-react'
import { useUserPermissions, useToggleUserPermission } from '../../userPermissions.queries'
import { LegacyLoadingCard, LegacyErrorCard } from '../../../products/components/LegacyReportStates'

// Real per-module/per-right permission state from userprofile/fapi/permissions.php. Laid out as the live userprofile page (read 18 Dec 2026): a Security banner
// for an admin, "Find a module or permission" search, each module with granted / total (green when all are granted), and "Grant visible" / "Remove visible"
// for the rights shown. Not the same as live: it saves each tick at once (live has a "Save changes" button) and keeps checkboxes, not switches.
export function PermissionsTab({
  userId,
  permModule,
  setPermModule,
  hasGroups,
  isAdmin = false,
}: {
  userId: string | undefined
  permModule: string | null
  setPermModule: (key: string) => void
  hasGroups: boolean
  isAdmin?: boolean
}) {
  const { data, isLoading, isError, error, refetch } = useUserPermissions(userId)
  const toggle = useToggleUserPermission(userId)
  const [selectAllPending, setSelectAllPending] = useState(false)
  const [needle, setNeedle] = useState('')

  if (isLoading) return <LegacyLoadingCard label="Loading permissions…" />
  if (isError || !data) return <LegacyErrorCard title="Couldn't load permissions" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />

  const q = needle.trim().toLowerCase()
  // a module stays in the list when its name or one of its rights matches the search
  const modules = q ? data.modules.filter((m) => m.label.toLowerCase().includes(q) || m.perms.some((r) => r.label.toLowerCase().includes(q))) : data.modules
  const activeModuleKey = permModule && modules.some((m) => m.id === permModule) ? permModule : (modules[0]?.id ?? null)
  const activeModule = modules.find((m) => m.id === activeModuleKey)
  // the rights shown in the open module: all of them, or those whose text matches when the search names a right and not the module
  const shown = activeModule ? (q && !activeModule.label.toLowerCase().includes(q) ? activeModule.perms.filter((r) => r.label.toLowerCase().includes(q)) : activeModule.perms) : []

  // The "you must associate user with a group and one or more entities"
  // warning — the condition the reference page's own multicompany-module
  // banner is keyed on (userprofile/index.php?id=X#permissions shows it for
  // a user with 0 groups), reproduced here rather than a generic message.
  // Grant visible / Remove visible: the same one-right-at-a-time writes as a tick, for the rights shown
  async function setVisible(grant: boolean) {
    setSelectAllPending(true)
    try {
      for (const right of shown.filter((r) => r.granted !== grant)) await toggle.mutateAsync({ rightId: right.id, grant })
    } finally {
      setSelectAllPending(false)
    }
  }

  return (
    <div>
      {isAdmin && (
        <div className="mb-3 flex items-start gap-2 rounded-md border border-border bg-surface-alt px-3 py-2 text-sm text-text">
          <TriangleAlert size={14} className="mt-0.5 shrink-0" />
          <p>
            This user&apos;s Security level is <b>Admin</b>. That grants broad Dolibarr access but does <b>not</b> bypass Payroll V2 permissions — grant Payrollv2 rights explicitly (directly or via a group).
          </p>
        </div>
      )}
      {!hasGroups && (
        <div className="flex items-start gap-2 mb-3 rounded-md border border-warning-bg bg-warning-bg/40 px-3 py-2 text-xs text-warning-fg">
          <ShieldCheck size={14} className="shrink-0 mt-0.5" />
          You must associate this user with a group and one or more entities in order to define permissions.
        </div>
      )}
      <div className="flex items-center justify-between mb-2 px-1">
        <p className="text-xs text-text-faint">{data.nbRights} right(s) granted</p>
        <input value={needle} onChange={(e) => setNeedle(e.target.value)} placeholder="Find a module or permission" aria-label="Find a module or permission" className="h-8 w-64 rounded-md border border-input-border bg-input-bg px-2 text-xs text-text outline-none focus:ring-2 focus:ring-brand/30" />
        {!data.canEdit && <p className="text-xs text-text-faint italic">Read-only — your account can't edit this user's permissions.</p>}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-[220px_1fr] gap-0 border border-border rounded-lg overflow-hidden">
        <div className="border-b sm:border-b-0 sm:border-r border-border max-h-96 overflow-y-auto">
          {modules.length === 0 && <p className="px-3 py-2 text-xs text-text-faint">No module matches.</p>}
          {modules.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setPermModule(m.id)}
              className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm border-b border-border last:border-0 ${
                activeModuleKey === m.id ? 'bg-brand text-white' : 'text-text-muted hover:bg-surface-hover'
              }`}
            >
              <span className="flex-1 truncate">{m.label}</span>
              {(() => {
                const granted = m.perms.filter((r) => r.granted).length
                return (
                  <span className={`text-xs rounded px-1.5 tabular-nums ${activeModuleKey === m.id ? 'bg-white/20' : granted === m.perms.length && granted > 0 ? 'bg-surface text-success-fg' : 'bg-surface text-text-faint'}`}>
                    {granted}/{m.perms.length}
                  </span>
                )
              })()}
            </button>
          ))}
        </div>

        <div className="flex flex-col max-h-96">
          {activeModule ? (
            <>
              <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-border bg-surface sticky top-0 z-10 shrink-0">
                <div>
                  <p className="flex items-center gap-2 font-semibold text-text!">
                    <UsersRound size={14} className="text-brand" /> {activeModule.label}
                  </p>
                  <p className="text-xs text-text-faint">{shown.length} permissions</p>
                </div>
                {data.canEdit && (
                  <div className="flex shrink-0 items-center gap-2">
                    <button type="button" disabled={selectAllPending || toggle.isPending} onClick={() => void setVisible(true)} className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs text-text hover:bg-surface-hover disabled:opacity-50">
                      <CheckCheck size={13} /> Grant visible
                    </button>
                    <button type="button" disabled={selectAllPending || toggle.isPending} onClick={() => void setVisible(false)} className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs text-text hover:bg-surface-hover disabled:opacity-50">
                      <X size={13} /> Remove visible
                    </button>
                  </div>
                )}
              </div>
              <div className="flex-1 overflow-y-auto p-4">
                <div className="space-y-1">
                  {shown.map((right) => (
                    <label key={right.id} className={`flex items-center gap-2 py-1.5 text-sm ${right.granted ? 'text-text!' : 'text-text-muted'}`}>
                      <input
                        type="checkbox"
                        checked={right.granted}
                        disabled={!data.canEdit || toggle.isPending || selectAllPending}
                        onChange={(e) => toggle.mutate({ rightId: right.id, grant: e.target.checked })}
                        className="rounded border-input-border"
                      />
                      {right.label}
                      {right.inherited && !right.direct && <span className="text-xs text-text-faint italic">(via group)</span>}
                    </label>
                  ))}
                </div>
                {toggle.isError && <p className="text-sm text-danger mt-2">{toggle.error instanceof Error ? toggle.error.message : 'Failed to update permission.'}</p>}
              </div>
            </>
          ) : (
            <p className="text-sm text-text-faint italic p-4">No permission modules found.</p>
          )}
        </div>
      </div>
    </div>
  )
}
