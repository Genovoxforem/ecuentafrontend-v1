import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Tag, X, Check } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { StickyFormShell } from '../../../shared/components/layout/StickyFormShell'
import { useProjectCategoryCreateForm, useCreateProjectCategory } from '../projectCategories.queries'
import { ROUTES } from '../../../routes'

const inputCls = 'h-9 px-3 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30 w-full'

// The live New tag/category (categories/card.php?action=create&type=6): Ref.* | Description (a text area) | Color (text box with a colour
// picker), then Add in (blank = top level), Create / Cancel.
export function ProjectCategoryCreateForm() {
  const navigate = useNavigate()
  const { data: form, isLoading, isError, error } = useProjectCategoryCreateForm()
  const createCategory = useCreateProjectCategory()

  const [label, setLabel] = useState('')
  const [description, setDescription] = useState('')
  const [color, setColor] = useState('')
  const [parent, setParent] = useState('-1')
  const [formError, setFormError] = useState('')
  const [saved, setSaved] = useState(false)

  function handleSubmit() {
    setFormError('')
    if (!label.trim()) return setFormError('Ref. is required!')
    createCategory.mutate(
      { label: label.trim(), description, color, parent },
      {
        onSuccess: () => {
          setSaved(true)
          setLabel('')
          setDescription('')
          setColor('')
        },
        onError: (err) => setFormError(err instanceof Error ? err.message : 'Failed to create category.'),
      },
    )
  }

  return (
    <StickyFormShell
      header={
        <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
          <Tag size={20} className="text-brand" /> Create tag/category
        </h2>
      }
      footerLeft={
        <button type="button" onClick={() => navigate(ROUTES.projectCategoryList)} className="flex items-center gap-1.5 rounded-lg border border-border px-4 py-2 text-sm font-medium text-text hover:bg-surface-hover">
          <X size={14} /> Cancel
        </button>
      }
      footerRight={
        <button
          type="button"
          onClick={handleSubmit}
          disabled={createCategory.isPending || isLoading}
          className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Check size={14} /> {createCategory.isPending ? 'Creating…' : 'Create'}
        </button>
      }
    >
      {isError && (
        <Card className="!h-auto !bg-danger-bg border-danger/40 text-danger-fg text-sm font-medium">{error instanceof Error ? error.message : 'Failed to load this form.'}</Card>
      )}
      {saved && <Card className="!h-auto !bg-success-bg border-success/40 text-success-fg text-sm font-medium">Category created.</Card>}

      <Card className="!h-auto">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-text-faint mb-1">Ref.*</label>
            <input value={label} onChange={(e) => setLabel(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className="block text-xs font-medium text-text-faint mb-1">Description</label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={1} className="!min-h-9 w-full resize-y rounded-md border border-input-border bg-input-bg px-3 py-1.5 text-sm text-text outline-none focus:ring-2 focus:ring-brand/30" />
          </div>
          <div>
            <label className="block text-xs font-medium text-text-faint mb-1">Color</label>
            <div className="flex items-center gap-1.5">
              <input value={color} onChange={(e) => setColor(e.target.value)} className={inputCls} aria-label="Color" />
              <input type="color" value={/^#[0-9a-f]{6}$/i.test(color) ? color : '#000000'} onChange={(e) => setColor(e.target.value)} aria-label="Pick a color" className="h-9 w-10 shrink-0 cursor-pointer rounded-md border border-input-border bg-input-bg" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-text-faint mb-1">Add in</label>
            <select value={parent} onChange={(e) => setParent(e.target.value)} className={inputCls + ' appearance-none'} disabled={isLoading}>
              <option value="-1"></option>
              {form?.parentOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {formError && <p className="text-sm font-medium text-danger mt-3">{formError}</p>}
      </Card>
    </StickyFormShell>
  )
}
