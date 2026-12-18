import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, LoaderCircle } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { MultiSelectDropdown } from '../../reports/components/ReportWidgets'
import { useCustomerLookups } from '../../customers/thirdPartyOptions.queries'
import { useCategories } from '../../customers/categories.queries'
import { useCreateWarehouseReal, useWarehouses } from '../warehouseExtras.queries'

const inputCls = 'w-full h-9 px-3 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30'
const areaCls = 'w-full min-h-9 px-3 py-1.5 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30'
// llx_c_country id of Zambia: the live form's default country.
const ZAMBIA = '239'

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1 block text-sm text-text-muted">
        {label}
        {required && <span className="text-danger">*</span>}
      </label>
      {children}
    </div>
  )
}

// The "New warehouse" screen of the live Warehouse Workspace (product/stock/workspace/index.php#/warehouses/new): Ref*, short name, parent
// ("— None —" unless chosen), description and status on the left; address, zip and town, country (Zambia unless changed), phone and fax,
// and tags on the right. Saved through product/stock/fapi/warehouse.php (warehouseExtras.queries.ts).
export function WarehouseCreateForm() {
  const navigate = useNavigate()
  const createWarehouse = useCreateWarehouseReal()
  const { data: lookups } = useCustomerLookups()
  const { data: tagData } = useCategories(0)
  const existingWarehouses = useWarehouses()

  const [ref, setRef] = useState('')
  const [shortName, setShortName] = useState('')
  const [fkParent, setFkParent] = useState('')
  const [zip, setZip] = useState('')
  const [description, setDescription] = useState('')
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('')
  const [countryId, setCountryId] = useState(ZAMBIA)
  const [phone, setPhone] = useState('')
  const [fax, setFax] = useState('')
  const [status, setStatus] = useState<'Open' | 'Closed'>('Open')
  const [tags, setTags] = useState<string[]>([])
  const [error, setError] = useState('')

  function handleCreate(e: React.SubmitEvent) {
    e.preventDefault()
    if (!ref.trim()) return setError('Ref is required.')
    setError('')
    createWarehouse.mutate(
      {
        ref: ref.trim(),
        shortName,
        fkParent,
        description,
        address,
        zip,
        city,
        countryId,
        phone,
        fax,
        status,
        categories: tags.map(Number),
      },
      {
        onSuccess: (r) => navigate(r.id ? ROUTES.warehouseDetail.replace(':id', String(r.id)) : ROUTES.warehouseList),
        onError: (err) => setError(err instanceof Error ? err.message : 'Failed to create warehouse.'),
      },
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <Link to={ROUTES.warehouseList} data-banner-keep className="inline-flex w-fit items-center gap-1.5 text-sm text-brand hover:underline">
        <ArrowLeft size={14} /> Back
      </Link>
      <form onSubmit={handleCreate} className="rounded-xl border border-border bg-surface-alt p-4">
        <h3 className="mb-3 text-sm font-bold text-text">New warehouse</h3>
        {error && <p role="alert" className="mb-3 text-sm font-medium text-danger">{error}</p>}
        <div className="grid grid-cols-1 gap-x-4 gap-y-3 md:grid-cols-2">
          <div className="flex flex-col gap-3">
            <Field label="Ref" required>
              <input value={ref} onChange={(e) => setRef(e.target.value)} autoFocus className={inputCls} />
            </Field>
            <Field label="Short name of location">
              <input value={shortName} onChange={(e) => setShortName(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Parent warehouse">
              <select value={fkParent} onChange={(e) => setFkParent(e.target.value)} className={inputCls}>
                <option value="">— None —</option>
                {existingWarehouses.map((w) => (
                  <option key={w.id} value={w.id}>{w.ref}</option>
                ))}
              </select>
            </Field>
            <Field label="Description">
              <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4} className={areaCls} />
            </Field>
            <Field label="Status">
              <select value={status} onChange={(e) => setStatus(e.target.value as 'Open' | 'Closed')} className={inputCls}>
                <option value="Open">Open</option>
                <option value="Closed">Closed</option>
              </select>
            </Field>
          </div>
          <div className="flex flex-col gap-3">
            <Field label="Address">
              <textarea value={address} onChange={(e) => setAddress(e.target.value)} rows={2} className={areaCls} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Zip">
                <input value={zip} onChange={(e) => setZip(e.target.value)} autoComplete="off" className={inputCls} />
              </Field>
              <Field label="Town">
                <input value={city} onChange={(e) => setCity(e.target.value)} autoComplete="off" className={inputCls} />
              </Field>
            </div>
            <Field label="Country">
              <select value={countryId} onChange={(e) => setCountryId(e.target.value)} className={inputCls}>
                {(lookups?.countries ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Phone">
                <input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} />
              </Field>
              <Field label="Fax">
                <input value={fax} onChange={(e) => setFax(e.target.value)} className={inputCls} />
              </Field>
            </div>
            {/* Not a Field: its <label> would pass every click in the list to the button. */}
            <div className="text-sm text-text-muted">
              <span className="mb-1 block">Tags / categories</span>
              <MultiSelectDropdown label="Tags / categories" allLabel="Select tags" minWidth="w-full" value={tags} onChange={setTags} options={(tagData?.items ?? []).map((t) => ({ value: String(t.id), label: t.label }))} />
            </div>
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Link to={ROUTES.warehouseList} className="rounded-lg border border-input-border px-4 py-2 text-sm font-medium text-text-muted hover:bg-surface-hover">Cancel</Link>
          <button type="submit" disabled={createWarehouse.isPending} className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60">
            {createWarehouse.isPending && <LoaderCircle size={14} className="animate-spin" />} Create warehouse
          </button>
        </div>
      </form>
    </div>
  )
}
