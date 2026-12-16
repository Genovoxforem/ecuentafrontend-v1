import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { DateRangeButton, type DateRangeState } from '../../../shared/components/DateRangeFilter'
import { TICKET_STATUS_FILTERS, type TicketFormOptions } from '../tickets.queries'
import { DEFAULT_TICKET_FILTERS, type TicketFilterFields } from '../ticketFilters'

const FIELD = 'h-9 w-full rounded-md border border-input-border bg-input-bg px-2 text-sm text-text outline-none focus:ring-2 focus:ring-brand/30'

export function TicketFiltersDialog({
  applied,
  options,
  dateRange,
  onApply,
  onClear,
  onClose,
}: {
  applied: TicketFilterFields
  options: TicketFormOptions | undefined
  dateRange: DateRangeState
  onApply: (next: TicketFilterFields) => void
  onClear: () => void
  onClose: () => void
}) {
  const [draft, setDraft] = useState(applied)
  const set = (key: keyof TicketFilterFields, value: string) => setDraft((d) => ({ ...d, [key]: value }))

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const text = (key: keyof TicketFilterFields, label: string) => <input aria-label={label} placeholder={label} value={draft[key]} onChange={(e) => set(key, e.target.value)} className={FIELD} />
  const users = (key: 'createdByUserId' | 'assignedToUserId', label: string) => (
    <select aria-label={label} value={draft[key]} onChange={(e) => set(key, e.target.value)} className={FIELD}>
      <option value="">{label}</option>
      {(options?.assignable_users ?? []).map((u) => (
        <option key={u.id} value={u.id}>
          {u.name}
        </option>
      ))}
    </select>
  )

  // drawn on the body so the page banner cannot lie on top of it
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/20 p-4 pt-24" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        role="dialog"
        aria-label="Filters"
        onSubmit={(e) => {
          e.preventDefault()
          onApply(draft)
        }}
        className="w-full max-w-3xl rounded-xl border border-border bg-white shadow-xl dark:bg-gray-900"
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h3 className="text-sm font-semibold text-text!">Filters</h3>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded p-1 text-text-muted hover:bg-surface-hover">
            <X size={15} />
          </button>
        </div>
        <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
          {text('ref', 'Ref.')}
          {users('createdByUserId', 'Author')}
          {text('subject', 'Subject')}
          <select aria-label="Request Type" value={draft.typeCode} onChange={(e) => set('typeCode', e.target.value)} className={FIELD}>
            <option value="">Request Type</option>
            {(options?.types ?? []).map((t) => (
              <option key={t.code} value={t.code}>
                {t.label}
              </option>
            ))}
          </select>
          {text('societe', 'Third-party')}
          <DateRangeButton state={dateRange} className="" />
          {users('assignedToUserId', 'Assigned To')}
          <select aria-label="Status" value={draft.status} onChange={(e) => set('status', e.target.value)} className={FIELD}>
            {TICKET_STATUS_FILTERS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex justify-end gap-2 px-4 pb-4">
          <button
            type="button"
            onClick={() => {
              setDraft(DEFAULT_TICKET_FILTERS)
              onClear()
            }}
            className="rounded-md border border-border px-4 py-1.5 text-sm font-medium text-danger hover:bg-surface-hover"
          >
            Clear
          </button>
          <button type="submit" className="rounded-md bg-brand px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-hover">
            Apply
          </button>
        </div>
      </form>
    </div>,
    document.body,
  )
}
