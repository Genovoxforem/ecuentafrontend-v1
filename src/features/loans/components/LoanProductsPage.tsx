import { useState } from 'react'
import { PackageSearch, Plus, X, Check, LoaderCircle, Pencil, Trash2 } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { Field, inputClasses } from '../../../shared/components/forms/FormField'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { LegacyLoadingCard, LegacyErrorCard } from '../../products/components/LegacyReportStates'
import {
  LOAN_INTEREST_TYPES,
  LOAN_PRODUCT_TERM_PERIODS,
  useDeleteLoanProduct,
  useLoanProducts,
  useLoanTagOptions,
  useSaveLoanProduct,
  type LoanProductRow,
} from '../loans.queries'

// The list, create, edit and delete all go through custom/loanmanagement/fapi/products.php (the POST create / update / delete replaces
// loan_product.php save_loan_product / update_plan_product and ajax.php remove_loan, L-1). Interest Type is shown as the API prints it
// (for example "flat").
export function LoanProductsPage() {
  const [editing, setEditing] = useState<LoanProductRow | 'new' | null>(null)
  const { data: products, isLoading, isError, error, refetch } = useLoanProducts()
  const deleteProduct = useDeleteLoanProduct()
  const confirm = useConfirm()
  const [actionError, setActionError] = useState<string | null>(null)

  async function handleDelete(p: LoanProductRow) {
    const ok = await confirm({ title: 'Delete loan product', message: `Are you sure you want to delete ${p.name}?` })
    if (!ok) return
    setActionError(null)
    try {
      await deleteProduct.mutateAsync(p.id)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not delete this loan product.')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
          <PackageSearch size={20} className="text-brand" /> Loan Product
        </h2>
        <button type="button" onClick={() => setEditing('new')} className="flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-sm font-medium text-white hover:bg-brand-hover">
          <Plus size={14} /> Add New
        </button>
      </div>

      {editing && <LoanProductModal product={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}

      {isLoading && <LegacyLoadingCard label="Loading…" />}
      {isError && <LegacyErrorCard title="Couldn't load loan products" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />}
      {actionError && <Card className="!h-auto !bg-danger-bg border-danger/40 text-danger-fg text-sm font-medium">{actionError}</Card>}

      {!isLoading && (
      <Card className="!h-auto !p-0 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border bg-surface">
              <th className="font-medium px-4 py-2.5">Name</th>
              <th className="font-medium px-4 py-2.5">Interest Rate</th>
              <th className="font-medium px-4 py-2.5">Interest Type</th>
              <th className="font-medium px-4 py-2.5">Max Term</th>
              <th className="font-medium px-4 py-2.5">Term Period</th>
              <th className="font-medium px-4 py-2.5">Action</th>
            </tr>
          </thead>
          <tbody>
            {products && products.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-text-faint italic text-center">
                  No loan products found.
                </td>
              </tr>
            )}
            {(products ?? []).map((p) => (
              <tr key={p.id} className="border-b border-border last:border-0">
                <td className="px-4 py-2 text-text!">{p.name}</td>
                <td className="px-4 py-2 text-text-muted">{p.interestRate}%</td>
                <td className="px-4 py-2 text-text-muted">{p.interestType}</td>
                <td className="px-4 py-2 text-text-muted">{p.term}</td>
                <td className="px-4 py-2 text-text-muted">{p.termPeriod}</td>
                <td className="px-4 py-2">
                  <div className="flex items-center gap-1">
                    <button type="button" aria-label={`Edit ${p.name}`} onClick={() => setEditing(p)} className="p-1.5 rounded-md text-text-faint hover:bg-surface-hover hover:text-text">
                      <Pencil size={14} />
                    </button>
                    <button type="button" aria-label={`Delete ${p.name}`} onClick={() => handleDelete(p)} className="p-1.5 rounded-md text-text-faint hover:bg-surface-hover hover:text-danger">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      )}
    </div>
  )
}

// The New Loan Product / Edit form. The product term_period is stored the way the classic form stores it ("+1 month"), and the list prints it as the API gives it.
function LoanProductModal({ product, onClose }: { product: LoanProductRow | null; onClose: () => void }) {
  const { data: tags } = useLoanTagOptions()
  const save = useSaveLoanProduct()
  const [name, setName] = useState(product?.name ?? '')
  const [loanType, setLoanType] = useState(product?.loanTypeId ? String(product.loanTypeId) : '')
  const [subtype, setSubtype] = useState(product?.loanSubtypeId ? String(product.loanSubtypeId) : '')
  const [minimum, setMinimum] = useState(product ? String(product.minimumAmount) : '')
  const [maximum, setMaximum] = useState(product ? String(product.maximumAmount) : '')
  const [rate, setRate] = useState(product ? String(product.interestRate) : '')
  const [interestType, setInterestType] = useState(product?.interestType ?? '')
  const [term, setTerm] = useState(product ? String(product.term) : '')
  const [termPeriod, setTermPeriod] = useState(product ? termPeriodValue(product.termPeriod) : '')
  const [penalties, setPenalties] = useState(product ? String(product.latePenalties) : '')
  const [status, setStatus] = useState(product ? String(product.status) : '1')
  const [description, setDescription] = useState(product?.description ?? '')
  const [error, setError] = useState<string | null>(null)

  const subtypes = tags?.find((t) => t.value === loanType)?.subtypes ?? []

  async function handleSubmit() {
    const missing = [
      !name.trim() && 'Name',
      !loanType && 'Loan Type',
      minimum === '' && 'Minimum Amount',
      maximum === '' && 'Maximum Amount',
      rate === '' && 'Interest Rate',
      !interestType && 'Interest Type',
      term === '' && 'Max Term',
      !termPeriod && 'Term Period',
      penalties === '' && 'Late Payment Penalties',
    ].filter(Boolean)
    if (missing.length) {
      setError(`Required: ${missing.join(', ')}.`)
      return
    }
    setError(null)
    try {
      await save.mutateAsync({
        id: product?.id,
        name: name.trim(),
        loan_type: Number(loanType),
        ...(subtype ? { loan_subtype: Number(subtype) } : {}),
        minimum_amount: Number(minimum),
        maximum_amount: Number(maximum),
        interest_rate: Number(rate),
        interest_type: interestType,
        term: Number(term),
        term_period: termPeriod,
        late_payment_penalties: Number(penalties),
        status: Number(status),
        description,
      })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save this loan product.')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div className="w-full max-w-2xl rounded-lg bg-surface border border-border shadow-xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b border-border">
          <h3 className="flex items-center gap-2 text-base font-semibold text-text!">
            <PackageSearch size={18} className="text-brand" /> {product ? 'Edit Loan Product' : 'New Loan Product'}
          </h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-md text-text-faint hover:bg-surface-hover hover:text-text">
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Name" required>
              <input value={name} onChange={(e) => setName(e.target.value)} className={inputClasses} />
            </Field>
            <Field label="Loan Type" required>
              <select
                value={loanType}
                onChange={(e) => {
                  setLoanType(e.target.value)
                  setSubtype('')
                }}
                className={inputClasses}
              >
                <option value="">Select an option</option>
                {(tags ?? []).map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Loan Sub Type">
              <select value={subtype} onChange={(e) => setSubtype(e.target.value)} className={inputClasses}>
                <option value="">Select an option</option>
                {subtypes.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Minimum Amount" required>
              <input type="number" min={0} value={minimum} onChange={(e) => setMinimum(e.target.value)} className={inputClasses} />
            </Field>
            <Field label="Maximum Amount" required>
              <input type="number" min={0} value={maximum} onChange={(e) => setMaximum(e.target.value)} className={inputClasses} />
            </Field>
            <Field label="Interest Rate Per Year (%)" required>
              <input type="number" min={0} step="any" value={rate} onChange={(e) => setRate(e.target.value)} className={inputClasses} />
            </Field>
            <Field label="Interest Type" required>
              <select value={interestType} onChange={(e) => setInterestType(e.target.value)} className={inputClasses}>
                <option value="">Select an option</option>
                {LOAN_INTEREST_TYPES.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Max Term" required>
              <input type="number" min={1} value={term} onChange={(e) => setTerm(e.target.value)} className={inputClasses} />
            </Field>
            <Field label="Term Period" required>
              <select value={termPeriod} onChange={(e) => setTermPeriod(e.target.value)} className={inputClasses}>
                <option value="">Select an option</option>
                {LOAN_PRODUCT_TERM_PERIODS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Late Payment Penalties In %" required>
              <input type="number" min={0} step="any" value={penalties} onChange={(e) => setPenalties(e.target.value)} className={inputClasses} />
            </Field>
            <Field label="Status">
              <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputClasses}>
                <option value="1">Active</option>
                <option value="0">Deactivate</option>
              </select>
            </Field>
          </div>
          <Field label="Description">
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className={inputClasses} />
          </Field>
          {error && <p className="text-sm text-danger-fg">{error}</p>}
        </div>

        <div className="flex justify-end gap-2 p-4 border-t border-border">
          <button type="button" onClick={onClose} className="rounded-lg border border-border px-3 py-2 text-sm text-text hover:bg-surface-hover">
            Cancel
          </button>
          <button type="button" onClick={handleSubmit} disabled={save.isPending} className="flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60">
            {save.isPending ? <LoaderCircle size={14} className="animate-spin" /> : <Check size={14} />} Save
          </button>
        </div>
      </div>
    </div>
  )
}

// The list answers the period as stored ("+1 month", or "month" in the API sample); the select holds the "+1 month" form.
function termPeriodValue(period: string) {
  const known = LOAN_PRODUCT_TERM_PERIODS.find((o) => o.value === period || o.label.toLowerCase() === period.toLowerCase() || o.value === `+1 ${period.toLowerCase()}`)
  return known?.value ?? ''
}
