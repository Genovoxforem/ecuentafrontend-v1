import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { useCustomerLookups } from '../../customers/thirdPartyOptions.queries'
import { useCategories } from '../../customers/categories.queries'
import { useCreateWarehouseReal, useWarehouses } from '../warehouseExtras.queries'
import { Card } from '../../../shared/components/dashboard/DashboardKit'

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

// The live "New warehouse / Stock Location" page (product/stock/card.php?action=create) is one page: Ref.*, Short name
// location, Add in | Zip Code, Description, Address | City, Country, Phone | Fax, Status | Tags/categories, then Create
// and Cancel. "Add in" offers "Select a warehouse" and the warehouses, with the first warehouse chosen, as the live
// select does; Country starts on Zambia. The tag choices are the product tags, the list the live form shows. Saved
// through product/stock/fapi/warehouse.php (warehouseExtras.queries.ts).
export function WarehouseCreateForm() {
  const navigate = useNavigate()
  const createWarehouse = useCreateWarehouseReal()
  const { data: lookups } = useCustomerLookups()
  const { data: tagData } = useCategories(0)
  const existingWarehouses = useWarehouses()

  const [ref, setRef] = useState('')
  const [shortName, setShortName] = useState('')
  const [fkParent, setFkParent] = useState<string | null>(null)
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

  useEffect(() => {
    if (fkParent === null && existingWarehouses.length) setFkParent(String(existingWarehouses[0].id))
  }, [existingWarehouses, fkParent])

  function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!ref.trim()) return setError('Ref. is required!')
    setError('')
    createWarehouse.mutate(
      {
        ref: ref.trim(),
        shortName,
        fkParent: fkParent && fkParent !== '-1' ? fkParent : '',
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
    <form onSubmit={handleCreate} className="space-y-3">
      {error && <p className="text-sm font-medium text-danger">{error}</p>}
      <Card>
        <div className="grid grid-cols-1 gap-x-4 gap-y-3 md:grid-cols-3">
          <Field label="Ref." required>
            <input value={ref} onChange={(e) => setRef(e.target.value)} autoFocus className={inputCls} />
          </Field>
          <Field label="Short name location">
            <input value={shortName} onChange={(e) => setShortName(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Add in">
            <select value={fkParent ?? '-1'} onChange={(e) => setFkParent(e.target.value)} className={inputCls}>
              <option value="-1">Select a warehouse</option>
              {existingWarehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.ref}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Zip Code">
            <input value={zip} onChange={(e) => setZip(e.target.value)} autoComplete="off" className={inputCls} />
          </Field>
          <Field label="Description">
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={1} className={areaCls} />
          </Field>
          <Field label="Address">
            <textarea value={address} onChange={(e) => setAddress(e.target.value)} rows={1} className={areaCls} />
          </Field>
          <Field label="City">
            <input value={city} onChange={(e) => setCity(e.target.value)} autoComplete="off" className={inputCls} />
          </Field>
          <Field label="Country">
            <select value={countryId} onChange={(e) => setCountryId(e.target.value)} className={inputCls}>
              {(lookups?.countries ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code ? `${c.label} (${c.code})` : c.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Phone">
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Fax">
            <input value={fax} onChange={(e) => setFax(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Status">
            <select value={status} onChange={(e) => setStatus(e.target.value as 'Open' | 'Closed')} className={inputCls}>
              <option value="Closed">Closed</option>
              <option value="Open">Open</option>
            </select>
          </Field>
          <div className="hidden md:block" />
          <Field label="Tags/categories">
            <select
              multiple
              value={tags}
              onChange={(e) => setTags(Array.from(e.target.selectedOptions, (o) => o.value))}
              className={`${areaCls} h-24`}
            >
              {(tagData?.items ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </Card>
      <div className="flex justify-end gap-2">
        <button type="submit" disabled={createWarehouse.isPending} className="flex items-center gap-1.5 rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60">
          {createWarehouse.isPending && <LoaderCircle size={14} className="animate-spin" />} Create
        </button>
        <button type="button" onClick={() => navigate(-1)} className="rounded-md bg-danger px-4 py-2 text-sm font-medium text-white hover:opacity-90">
          Cancel
        </button>
      </div>
    </form>
  )
}
