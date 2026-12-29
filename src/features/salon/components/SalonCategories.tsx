import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { salonPost } from '../salon.api'
import { Field, SALON_BTN, SALON_BTN_PRIMARY, SALON_INPUT, SalonModal } from './SalonUi'

// The "Categories" window of Services and Products (live CategoryManager): add a category with a colour, rename it, delete one that has no services left.
// serviceCategorySave {id, name, color} and serviceCategoryDelete {id}; the category list is action=serviceCategoryList / the menu of Services.
export interface ServiceCategory {
  id: number
  name: string
  color: string
  service_count: number
}
const BLANK = { id: 0, name: '', color: '#6d3beb' }

export function SalonCategoryManager({ categories, onClose }: { categories: ServiceCategory[]; onClose: () => void }) {
  const qc = useQueryClient()
  const [f, setF] = useState(BLANK)
  const [busy, setBusy] = useState(false)
  const [confirmId, setConfirmId] = useState<number | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const changed = () => qc.invalidateQueries({ queryKey: ['salon'] })
  const run = async (action: string, params: Record<string, string | number>, done: string) => {
    setBusy(true)
    setMsg(null)
    try {
      await salonPost(action, params)
      setMsg({ ok: true, text: done })
      await changed()
      return true
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not save.' })
      return false
    } finally {
      setBusy(false)
    }
  }
  const save = async () => {
    if (!f.name.trim()) return setMsg({ ok: false, text: 'Type a category name.' })
    if (await run('serviceCategorySave', { id: f.id, name: f.name, color: f.color }, f.id ? 'Category updated' : 'Category added')) setF(BLANK)
  }
  const del = async (c: ServiceCategory) => {
    await run('serviceCategoryDelete', { id: c.id }, 'Category deleted')
    setConfirmId(null)
  }
  return (
    <SalonModal title="Categories" onClose={onClose} footer={<><span className="mr-auto self-center text-xs text-text-muted">Changes apply wherever these categories are used.</span><button type="button" className={SALON_BTN} onClick={onClose}>Done</button></>}>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1">
          <Field label={f.id ? 'Rename category' : 'New category'}>
            <input className={`${SALON_INPUT} w-full`} maxLength={96} placeholder="e.g. Braiding" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && void save()} />
          </Field>
        </div>
        <Field label="Colour">
          <input type="color" aria-label="Category colour" className="h-9 w-14 rounded-lg border border-input-border bg-input-bg p-1" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} />
        </Field>
        <div className="flex gap-2">
          {f.id ? (
            <button type="button" className={SALON_BTN} onClick={() => setF(BLANK)}>
              Cancel
            </button>
          ) : null}
          <button type="button" className={SALON_BTN_PRIMARY} disabled={busy || !f.name.trim()} onClick={() => void save()}>
            {f.id ? 'Save' : <><Plus size={14} /> Add</>}
          </button>
        </div>
      </div>
      {msg && (
        <p role={msg.ok ? 'status' : 'alert'} className={`mt-3 rounded-lg px-3 py-2 text-sm ${msg.ok ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg'}`}>
          {msg.text}
        </p>
      )}
      <ul className="mt-4 divide-y divide-border rounded-xl border border-border">
        {categories.map((c) => (
          <li key={c.id} className={`flex items-center gap-3 px-3 py-2.5 text-sm ${f.id === c.id ? 'bg-surface-hover' : ''}`}>
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: c.color }} aria-hidden="true" />
            <span className="font-medium">{c.name}</span>
            <span className="text-xs text-text-muted">
              {c.service_count} service{c.service_count === 1 ? '' : 's'}
            </span>
            <span className="ml-auto flex gap-1">
              <button type="button" className="rounded-lg px-2 py-1 text-sm hover:bg-surface-hover" onClick={() => setF({ id: c.id, name: c.name, color: c.color })}>
                Rename
              </button>
              {confirmId === c.id ? (
                <>
                  <button type="button" disabled={busy} className="rounded-lg px-2 py-1 text-sm font-medium text-danger-fg hover:bg-danger-bg" onClick={() => void del(c)}>
                    Confirm delete
                  </button>
                  <button type="button" className="rounded-lg px-2 py-1 text-sm hover:bg-surface-hover" onClick={() => setConfirmId(null)}>
                    Keep
                  </button>
                </>
              ) : (
                <button type="button" disabled={c.service_count > 0} title={c.service_count > 0 ? 'Move its services to another category first' : 'Delete this category'} className="rounded-lg px-2 py-1 text-sm hover:bg-surface-hover disabled:opacity-40" onClick={() => setConfirmId(c.id)}>
                  Delete
                </button>
              )}
            </span>
          </li>
        ))}
        {!categories.length && <li className="px-3 py-4 text-sm text-text-muted">No categories yet.</li>}
      </ul>
    </SalonModal>
  )
}
