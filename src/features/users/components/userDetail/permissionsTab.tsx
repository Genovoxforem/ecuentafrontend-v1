import { useState } from 'react'
import { CheckCheck, KeyRound, Layers, Loader2, Save, ShieldCheck, TriangleAlert, X } from 'lucide-react'
import { useUserPermissions, useToggleUserPermission } from '../../userPermissions.queries'
import { LegacyLoadingCard, LegacyErrorCard } from '../../../products/components/LegacyReportStates'

// Real per-module/per-right permission state from userprofile/fapi/permissions.php, laid out as the live userprofile page (read 21 Dec 2026, user 1):
// the admin Security banner, a "Permissions" card ("Choose a module to review access. Group permissions are inherited and cannot be changed here.",
// "All changes saved" / "Save changes"), a "Modules" list with its "Find a module or permission" search and granted / total per module, and the open
// module's rights as switches with "Grant visible" / "Remove visible". Changes are held until "Save changes", which sends them one by one with the
// same add_right / del_right call as before. Rights a user only has through a group are locked, as live says they cannot be changed here.
// Live no longer shows the "associate this user with a group" warning for a user with no group (user 1, 21 Dec 2026), so it is gone.

function Switch({ on, disabled, label, onChange }: { on: boolean; disabled?: boolean; label: string; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:cursor-default disabled:opacity-50 ${on ? 'bg-brand' : 'bg-neutral-bg'}`}
    >
      <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-4' : 'translate-x-0.5'}`} />
    </button>
  )
}

export function PermissionsTab({
  userId,
  permModule,
  setPermModule,
  isAdmin = false,
}: {
  userId: string | undefined
  permModule: string | null
  setPermModule: (key: string) => void
  hasGroups?: boolean
  isAdmin?: boolean
}) {
  const { data, isLoading, isError, error, refetch } = useUserPermissions(userId)
  const toggle = useToggleUserPermission(userId)
  const [needle, setNeedle] = useState('')
  // right id -> the state the user switched it to, not saved yet
  const [pending, setPending] = useState<Record<number, boolean>>({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  if (isLoading) return <LegacyLoadingCard label="Loading permissions…" />
  if (isError || !data) return <LegacyErrorCard title="Couldn't load permissions" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />

  const isOn = (r: { id: number; granted: boolean }) => pending[r.id] ?? r.granted
  const locked = (r: { inherited: boolean; direct: boolean }) => r.inherited && !r.direct
  const q = needle.trim().toLowerCase()
  // a module stays in the list when its name or one of its rights matches the search
  const modules = q ? data.modules.filter((m) => m.label.toLowerCase().includes(q) || m.perms.some((r) => r.label.toLowerCase().includes(q))) : data.modules
  const activeModuleKey = permModule && modules.some((m) => m.id === permModule) ? permModule : (modules[0]?.id ?? null)
  const activeModule = modules.find((m) => m.id === activeModuleKey)
  // the rights shown in the open module: all of them, or those whose text matches when the search names a right and not the module
  const shown = activeModule ? (q && !activeModule.label.toLowerCase().includes(q) ? activeModule.perms.filter((r) => r.label.toLowerCase().includes(q)) : activeModule.perms) : []

  const allRights = data.modules.flatMap((m) => m.perms)
  const changes = allRights.filter((r) => pending[r.id] !== undefined && pending[r.id] !== r.granted)
  const busy = saving || toggle.isPending
  const editable = data.canEdit && !busy

  function setRight(id: number, on: boolean) {
    setSaveError('')
    setPending((p) => ({ ...p, [id]: on }))
  }

  function setVisible(on: boolean) {
    setSaveError('')
    setPending((p) => {
      const next = { ...p }
      for (const r of shown) if (!locked(r)) next[r.id] = on
      return next
    })
  }

  async function saveChanges() {
    setSaving(true)
    setSaveError('')
    try {
      for (const r of changes) await toggle.mutateAsync({ rightId: r.id, grant: !!pending[r.id] })
      setPending({})
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Failed to save the permissions.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      {isAdmin && (
        <div className="flex items-start gap-2 rounded-md border border-border bg-surface-alt px-3 py-2 text-sm text-text">
          <TriangleAlert size={14} className="mt-0.5 shrink-0" />
          <p>
            This user&apos;s Security level is <b>Admin</b>. That grants broad Dolibarr access but does <b>not</b> bypass Payroll V2 permissions — grant Payrollv2 rights explicitly (directly or via a group).
          </p>
        </div>
      )}

      <section className="rounded-xl border border-border bg-surface-alt">
        <header className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-text!">
              <ShieldCheck size={16} className="text-brand" /> Permissions
            </h2>
            <p className="text-xs text-text-faint">Choose a module to review access. Group permissions are inherited and cannot be changed here.</p>
          </div>
          {data.canEdit ? (
            <div className="flex items-center gap-3">
              <span className="text-xs text-text-faint">{changes.length === 0 ? 'All changes saved' : `${changes.length} unsaved change${changes.length === 1 ? '' : 's'}`}</span>
              <button
                type="button"
                disabled={changes.length === 0 || busy}
                onClick={() => void saveChanges()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
              >
                {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />} Save changes
              </button>
            </div>
          ) : (
            <p className="text-xs italic text-text-faint">Read-only — your account can&apos;t edit this user&apos;s permissions.</p>
          )}
        </header>
        {saveError && <p className="px-5 pb-2 text-sm text-danger">{saveError}</p>}

        <div className="grid grid-cols-1 gap-4 px-5 pb-5 md:grid-cols-[240px_1fr]">
          <div className="rounded-lg border border-border">
            <div className="border-b border-border px-3 py-3">
              <p className="flex items-center gap-2 text-sm font-semibold text-text!">
                <Layers size={14} className="text-brand" /> Modules
              </p>
              <label className="mt-2 block text-xs text-text-faint">
                Find a module or permission
                <input
                  value={needle}
                  onChange={(e) => setNeedle(e.target.value)}
                  placeholder="Search permissions…"
                  className="mt-1 h-8 w-full rounded-md border border-input-border bg-input-bg px-2 text-xs text-text outline-none focus:ring-2 focus:ring-brand/30"
                />
              </label>
            </div>
            <div className="max-h-[28rem] overflow-y-auto">
              {modules.length === 0 && <p className="px-3 py-2 text-xs text-text-faint">No module matches.</p>}
              {modules.map((m) => {
                const granted = m.perms.filter(isOn).length
                const active = activeModuleKey === m.id
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPermModule(m.id)}
                    className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm ${active ? 'bg-brand/10 font-semibold text-brand' : 'text-text-muted hover:bg-surface-hover'}`}
                  >
                    <span className="flex-1 truncate">{m.label}</span>
                    <span className={`text-xs tabular-nums ${granted === m.perms.length && granted > 0 ? 'text-success-fg' : 'text-text-faint'}`}>
                      {granted}/{m.perms.length}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="rounded-lg border border-border">
            {activeModule ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
                  <div>
                    <p className="flex items-center gap-2 font-semibold text-text!">
                      <KeyRound size={14} className="text-brand" /> {activeModule.label}
                    </p>
                    <p className="text-xs text-text-faint">{shown.length} permissions</p>
                  </div>
                  {data.canEdit && (
                    <div className="flex shrink-0 items-center gap-2">
                      <button type="button" disabled={!editable} onClick={() => setVisible(true)} className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs text-text hover:bg-surface-hover disabled:opacity-50">
                        <CheckCheck size={13} /> Grant visible
                      </button>
                      <button type="button" disabled={!editable} onClick={() => setVisible(false)} className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs text-text hover:bg-surface-hover disabled:opacity-50">
                        <X size={13} /> Remove visible
                      </button>
                    </div>
                  )}
                </div>
                <ul className="max-h-[28rem] divide-y divide-border overflow-y-auto px-4">
                  {shown.map((right) => (
                    <li key={right.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <span className={isOn(right) ? 'text-text!' : 'text-text-muted'}>
                        {right.label}
                        {locked(right) && <span className="ml-1 text-xs italic text-text-faint">(via group)</span>}
                      </span>
                      <Switch on={isOn(right)} label={right.label} disabled={!editable || locked(right)} onChange={(on) => setRight(right.id, on)} />
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="p-4 text-sm italic text-text-faint">No permission modules found.</p>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}
