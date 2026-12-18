import { useDeferredValue, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { createQuotationIntervention, fetchQuotations } from '../../../api/quotations'
import { Box } from '../../../shared/components/dashboard/PanelKit'
import { Field, inputClasses } from '../../../shared/components/forms/FormField'
import { SearchableSelect } from '../../../shared/components/forms/SearchableSelect'

// The live "From a quotation" tab of #create (#create/propal). The quotations come from comm/propal/fapi/list.php and the card is made by
// fichinter/fapi/create_from_propal.php. The live form's Ref. field is not here: that endpoint is not documented to take one.
export function JobCardFromQuotation() {
  const [search, setSearch] = useState('')
  const q = useDeferredValue(search.trim())
  const [propalId, setPropalId] = useState('')
  const [picked, setPicked] = useState('')
  const [date, setDate] = useState('')
  const [description, setDescription] = useState('')
  const [copy, setCopy] = useState(false)
  const [hours, setHours] = useState('0')
  const [error, setError] = useState('')

  const quotations = useQuery({
    queryKey: ['interventions', 'quotations', q],
    queryFn: async () => (await fetchQuotations({ search: q || undefined, limit: 50 })).items.map((p) => ({ value: String(p.id), label: `${p.ref} — ${p.third_party_name}` })),
  })
  const create = useMutation({ mutationFn: createQuotationIntervention })
  // the chosen row stays listed while the search box asks the server for others
  const options = quotations.data ?? []
  const shown = propalId && !options.some((o) => o.value === propalId) ? [{ value: propalId, label: picked }, ...options] : options

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!propalId) return setError('Pick a quotation.')
    setError('')
    create.mutate(
      { propal_id: Number(propalId), date_intervention: date ? date.replace('T', ' ') : undefined, description: description.trim() || undefined, copy_lines: copy, duration: Math.round((Number(hours) || 0) * 3600) },
      { onError: (err) => setError(err instanceof Error ? err.message : 'Failed to create job card.') },
    )
  }

  if (create.data) {
    return (
      <Box title="Create a job card from a quotation">
        <p className="text-sm font-medium text-success-fg">Job card {create.data.ref} created</p>
      </Box>
    )
  }

  return (
    <Box title="Create a job card from a quotation">
      <form onSubmit={submit} className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
        <Field label="Search quotation">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Quotation ref or customer" className={inputClasses} />
        </Field>
        <Field label="Quotation" required>
          <SearchableSelect
            ariaLabel="Quotation"
            value={propalId}
            onChange={(v) => {
              setPropalId(v)
              setPicked(shown.find((o) => o.value === v)?.label ?? '')
            }}
            options={shown}
            placeholder={quotations.isLoading ? 'Loading…' : '— pick —'}
          />
        </Field>
        <Field label="Intervention date">
          <input type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} className={inputClasses} />
        </Field>
        <Field label="Description">
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="Defaults to the quotation ref" className={inputClasses} />
        </Field>
        <Field label="Copy quotation lines as time entries">
          <select value={copy ? '1' : '0'} onChange={(e) => setCopy(e.target.value === '1')} className={inputClasses}>
            <option value="0">No</option>
            <option value="1">Yes</option>
          </select>
        </Field>
        <Field label="Hours per copied line">
          <input type="number" min={0} step={0.25} value={hours} onChange={(e) => setHours(e.target.value)} className={inputClasses} />
        </Field>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button type="submit" disabled={create.isPending} className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60">
            Create job card
          </button>
          {error && <p className="text-sm font-medium text-danger">{error}</p>}
        </div>
      </form>
    </Box>
  )
}
