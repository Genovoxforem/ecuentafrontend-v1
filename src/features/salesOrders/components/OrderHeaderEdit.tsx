import { useState } from 'react'
import { Check, Pencil, X } from 'lucide-react'
import { useProjectOptions } from '../../../api/lookups'
import { useSetOrderField, type OrderHeaderField } from '../orderDetail.queries'

// The pencil next to Ref., Ref. customer and Project on the sales order card (as on the classic card), saved through commande/fapi/order.php
// (set_ref / set_ref_client / set_project). The backend's refusal (409 / 422 with its reason) is shown under the field.
export function OrderHeaderEdit({ orderId, field, value, title }: { orderId: string; field: OrderHeaderField; value: string; title: string }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const save = useSetOrderField(orderId)
  const projects = useProjectOptions()

  if (!editing) {
    return (
      <button
        type="button"
        title={title}
        aria-label={title}
        onClick={() => {
          setDraft(value)
          save.reset()
          setEditing(true)
        }}
        className="text-text-faint hover:text-brand"
      >
        <Pencil size={11} />
      </button>
    )
  }

  const inputCls = 'h-7 rounded-md border border-input-border bg-input-bg px-2 text-xs text-text outline-none focus:ring-2 focus:ring-brand/30'
  return (
    <span className="inline-flex flex-col gap-1">
      <span className="inline-flex items-center gap-1">
        {field === 'project' ? (
          <select value={draft} onChange={(e) => setDraft(e.target.value)} className={inputCls} aria-label={title}>
            <option value="0">— None —</option>
            {(projects.data ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.ref}
                {p.title ? ` - ${p.title}` : ''}
              </option>
            ))}
          </select>
        ) : (
          <input value={draft} onChange={(e) => setDraft(e.target.value)} className={inputCls} aria-label={title} autoFocus />
        )}
        <button
          type="button"
          aria-label="Save"
          disabled={save.isPending || (field === 'ref' && draft.trim() === '')}
          onClick={() => save.mutate({ field, value: draft }, { onSuccess: () => setEditing(false) })}
          className="rounded p-1 text-success-fg hover:bg-surface-hover disabled:opacity-40"
        >
          <Check size={13} />
        </button>
        <button type="button" aria-label="Cancel" onClick={() => setEditing(false)} className="rounded p-1 text-text-faint hover:bg-surface-hover">
          <X size={13} />
        </button>
      </span>
      {save.isError && (
        <span role="alert" className="text-xs text-danger-fg">
          {save.error instanceof Error ? save.error.message : 'The order was not changed.'}
        </span>
      )}
    </span>
  )
}
