import { useEffect, useState } from 'react'
import { Camera } from 'lucide-react'

// "Company logo" of the server's New Customer wizard (societe-wizard.js): an image picker with a preview and, when the third party already has a logo,
// "Remove current logo". The file is sent to societe/fapi/logo.php after the third party is saved (ThirdPartyCreateForm).
export function CompanyLogoField({
  file,
  onFile,
  currentUrl,
  remove,
  onRemove,
  hint,
}: {
  file: File | null
  onFile: (f: File | null) => void
  currentUrl: string
  remove: boolean
  onRemove: (v: boolean) => void
  // the line under the picker (live: "PNG or JPG, shown on documents")
  hint?: string
}) {
  const [preview, setPreview] = useState('')
  useEffect(() => {
    if (!file) {
      setPreview('')
      return
    }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  const shown = preview || (remove ? '' : currentUrl)
  return (
    <div className="max-w-md">
      <label className="mb-1 block text-xs font-medium text-text-muted" htmlFor="tp-logo">
        Company logo
      </label>
      <div className="flex items-center gap-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-md border border-border bg-surface">
          {shown ? <img src={shown} alt="Company logo" className="h-full w-full object-contain" /> : <Camera size={18} className="text-text-faint" />}
        </span>
        <input
          id="tp-logo"
          type="file"
          accept="image/*"
          aria-label="Company logo"
          onChange={(e) => onFile(e.target.files?.[0] ?? null)}
          className="min-w-0 flex-1 text-sm text-text file:mr-3 file:rounded-md file:border file:border-border file:bg-surface file:px-3 file:py-1.5 file:text-sm file:text-text"
        />
      </div>
      {hint && <span className="mt-1 block text-xs text-text-faint">{hint}</span>}
      {currentUrl && !file && (
        <label className="mt-2 flex items-center gap-2 text-xs text-text-muted">
          <input type="checkbox" checked={remove} onChange={(e) => onRemove(e.target.checked)} /> Remove current logo
        </label>
      )}
    </div>
  )
}
