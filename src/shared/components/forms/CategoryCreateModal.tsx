import { useState } from 'react'
import type { QueryKey } from '@tanstack/react-query'
import { Tags, X, Check, LoaderCircle } from 'lucide-react'
import { Field, inputClasses } from './FormField'
import { useCategoryCreateForm, useCreateCategory } from '../../categoryCardService'

// The classic "New tag" form (categories/card.php?action=create&type=...) for one tag type: Label, Color, Parent Category, Description,
// saved through categories/fapi/card.php (see categoryCardService.ts).
export function CategoryCreateModal({ type, listKey, onClose }: { type: string; listKey: QueryKey; onClose: () => void }) {
  const form = useCategoryCreateForm(type)
  const create = useCreateCategory(type, listKey)
  const [label, setLabel] = useState('')
  const [color, setColor] = useState('')
  const [parent, setParent] = useState('-1')
  const [description, setDescription] = useState('')
  const [submitError, setSubmitError] = useState<string | null>(null)
  const loadError = form.isError ? (form.error instanceof Error ? form.error.message : "Couldn't load this form.") : null

  async function handleSubmit() {
    if (!label.trim()) {
      setSubmitError('Label is required.')
      return
    }
    setSubmitError(null)
    try {
      await create.mutateAsync({ label: label.trim(), description, color: color.replace(/^#/, ''), parent })
      onClose()
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not create this tag.')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div role="dialog" aria-label="Add Tag" className="w-full max-w-xl rounded-lg bg-surface border border-border shadow-xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b border-border">
          <h3 className="flex items-center gap-2 text-base font-semibold text-text!">
            <Tags size={18} className="text-brand" /> Add Tag
          </h3>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-md text-text-faint hover:bg-surface-hover hover:text-text">
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {form.isLoading && <p className="text-sm text-text-faint italic">Loading…</p>}
          {(submitError || loadError) && <p className="text-sm text-danger">{submitError || loadError}</p>}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Label" required>
              <input value={label} onChange={(e) => setLabel(e.target.value)} className={inputClasses} autoFocus />
            </Field>
            <Field label="Color">
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={color ? `#${color.replace(/^#/, '')}` : '#397db9'}
                  onChange={(e) => setColor(e.target.value.replace(/^#/, ''))}
                  className="h-9 w-10 rounded-md border border-input-border bg-input-bg cursor-pointer"
                />
                <input value={color} onChange={(e) => setColor(e.target.value)} placeholder="397db9" className={inputClasses} />
              </div>
            </Field>
            <Field label="Parent Category">
              <select value={parent} onChange={(e) => setParent(e.target.value)} className={inputClasses}>
                <option value="-1">None</option>
                {(form.data?.parentOptions ?? []).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
            <div className="sm:col-span-2">
              <Field label="Description">
                <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4} className={inputClasses} />
              </Field>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 p-4 border-t border-border bg-surface-alt rounded-b-lg">
          <button type="button" onClick={onClose} className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-text hover:bg-surface-hover">
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={create.isPending || form.isLoading}
            className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60"
          >
            {create.isPending ? <LoaderCircle size={14} className="animate-spin" /> : <Check size={14} />} Add Tag
          </button>
        </div>
      </div>
    </div>
  )
}
