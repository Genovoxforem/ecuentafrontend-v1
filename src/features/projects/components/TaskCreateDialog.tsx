import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../../api/fapiEnvelope'
import { useProjectBoot, useProjectTasksForGantt } from '../projectApp.data'

const inputCls = 'h-9 w-full rounded-md border border-input-border bg-input-bg px-3 text-sm text-text outline-none focus:ring-2 focus:ring-brand/30'
const labelCls = 'mb-1 block text-xs font-medium text-text-faint'
const PROGRESS = Array.from({ length: 21 }, (_, i) => i * 5)
const NO_SAVE = 'Not switched on yet: an untested write on the live server (see the bug list)'

// The live "New task" dialog (projet/js/app-tasks.js PA.taskDialog, drawn by PA.formDialog): opened from the Tasks tab's "+ New task" for the project
// picked in its filter, 820 px wide, two columns: Ref * (the next number, action=next_task_ref), Label *, Child of (that project's tasks,
// action=tasks&id=, "— Project (top level) —"), Assigned to (the signed-in user by default, "— Nobody —"), Start date / time, End date / time,
// Planned workload hours / minutes, Declared progress (%) in steps of 5 ("—"), Description on the full width; the task extra fields of the boot
// answer follow (none on newecuenta). Footer: Cancel and "Create task". The live save is a POST task_save on the live server: not switched on yet.
export function TaskCreateDialog({ projectId, onClose }: { projectId: number; onClose: () => void }) {
  const boot = useProjectBoot().data
  const nextRef = useQuery({ queryKey: ['projects', 'app', 'next_task_ref'], queryFn: () => fapiGet<{ ref: string }>('/projet/fapi/app.php', { action: 'next_task_ref' }) })
  const parents = useProjectTasksForGantt(projectId).data?.items ?? []

  // null until typed in: the box shows the next task number, as live
  const [ref, setRef] = useState<string | null>(null)
  const [label, setLabel] = useState('')
  const [parent, setParent] = useState('')
  const [assigned, setAssigned] = useState<string | undefined>(undefined)
  const [startDate, setStartDate] = useState('')
  const [startTime, setStartTime] = useState('')
  const [endDate, setEndDate] = useState('')
  const [endTime, setEndTime] = useState('')
  const [hours, setHours] = useState('')
  const [minutes, setMinutes] = useState('')
  const [progress, setProgress] = useState('')
  const [description, setDescription] = useState('')
  const assignedTo = assigned ?? (boot ? String(boot.user.id) : '')

  // as live: Escape closes, the first box gets the focus
  const first = useRef<HTMLInputElement>(null)
  useEffect(() => first.current?.focus(), [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [onClose])

  // on document.body, above the app's top bar (z-70), like live's overlay
  return createPortal(
    <div className="fixed inset-0 z-[100] grid place-items-center bg-black/50 p-4">
      <div role="dialog" aria-modal="true" aria-label="New task" className="flex max-h-full w-[min(820px,100%)] flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-xl">
        <div className="border-b border-border px-5 py-3 font-semibold text-text!">New task</div>
        <div className="min-h-0 overflow-y-auto px-5 py-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label>
              <span className={labelCls}>Ref *</span>
              <input ref={first} value={ref ?? nextRef.data?.ref ?? ''} onChange={(e) => setRef(e.target.value)} className={inputCls} />
            </label>
            <label>
              <span className={labelCls}>Label *</span>
              <input value={label} onChange={(e) => setLabel(e.target.value)} className={inputCls} />
            </label>
            <label>
              <span className={labelCls}>Child of</span>
              <select value={parent} onChange={(e) => setParent(e.target.value)} className={inputCls}>
                <option value="">— Project (top level) —</option>
                {parents.map((t) => (
                  <option key={t.id} value={t.id}>
                    {[t.ref, t.label].filter(Boolean).join(' ')}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className={labelCls}>Assigned to</span>
              <select value={assignedTo} onChange={(e) => setAssigned(e.target.value)} className={inputCls}>
                <option value="">— Nobody —</option>
                {(boot?.users ?? []).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className={labelCls}>Start date</span>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={inputCls} />
            </label>
            <label>
              <span className={labelCls}>Start time</span>
              <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className={inputCls} />
            </label>
            <label>
              <span className={labelCls}>End date</span>
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className={inputCls} />
            </label>
            <label>
              <span className={labelCls}>End time</span>
              <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className={inputCls} />
            </label>
            <label>
              <span className={labelCls}>Planned workload — hours</span>
              <input type="number" min={0} value={hours} onChange={(e) => setHours(e.target.value)} className={inputCls} />
            </label>
            <label>
              <span className={labelCls}>Planned workload — minutes</span>
              <input type="number" min={0} value={minutes} onChange={(e) => setMinutes(e.target.value)} className={inputCls} />
            </label>
            <label>
              <span className={labelCls}>Declared progress (%)</span>
              <select value={progress} onChange={(e) => setProgress(e.target.value)} className={inputCls}>
                <option value="">—</option>
                {PROGRESS.map((p) => (
                  <option key={p} value={p}>
                    {p} %
                  </option>
                ))}
              </select>
            </label>
            <div className="hidden sm:block" />
            <label className="sm:col-span-2">
              <span className={labelCls}>Description</span>
              <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4} className="w-full rounded-md border border-input-border bg-input-bg px-3 py-2 text-sm text-text outline-none focus:ring-2 focus:ring-brand/30" />
            </label>
          </div>
          <p className="mt-3 text-xs text-text-muted">Create task is not switched on yet: it writes on the live server and has not been tested there.</p>
        </div>
        <div className="flex justify-end gap-2 border-t border-border px-5 py-3">
          <button type="button" onClick={onClose} aria-label="Cancel" className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-text hover:bg-surface-hover">
            Cancel
          </button>
          <button type="button" disabled title={NO_SAVE} aria-label="Create task" className="rounded-lg bg-brand/100 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-60">
            Create task
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
