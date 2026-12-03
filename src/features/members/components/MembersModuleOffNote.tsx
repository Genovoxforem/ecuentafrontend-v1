import { Info } from 'lucide-react'

// Shown when an adherents/fapi answer says module_enabled false: the lists are then empty and every save is refused (409) by the backend.
export function MembersModuleOffNote({ off }: { off: boolean }) {
  if (!off) return null
  return (
    <div role="status" className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning-bg/50 px-4 py-3 text-sm text-warning-fg">
      <Info size={16} className="mt-0.5 shrink-0" />
      <p>The Members module is switched off on this server: the lists are empty and nothing can be saved until an administrator switches it on.</p>
    </div>
  )
}
