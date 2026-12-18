import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertCircle, Loader2 } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { Field, inputClasses } from '../../../shared/components/forms/FormField'
import { SearchableSelect } from '../../../shared/components/forms/SearchableSelect'
import { LegacyErrorCard, LegacyLoadingCard } from '../../products/components/LegacyReportStates'
import { useCustomerOptions } from '../../customers/customerOptions'
import { useCreateTicket, useTicketCreateContext } from '../ticketCreate.queries'
import { TicketTabs } from './TicketTabs'

const NOT_YET = 'Not available yet: the ticket API does not accept this field'
const off = `${inputClasses} cursor-not-allowed opacity-50`
const Section = ({ children }: { children: string }) => (
  <p data-banner-keep className="text-sm font-semibold text-text!">
    {children}
  </p>
)

// New Ticket, laid out as the live #create tab (one page, "Request" and "Requester & routing"). The dictionaries come from form_options.php and the
// ticket is created by create.php (ticketCreate.queries.ts). Required, as the API checks them: Type, Subject and Message; the ref is given by the
// backend. The live fields create.php does not take (attachments, contact and role, notification, project, ref) are shown greyed out.
export function TicketCreateForm() {
  const navigate = useNavigate()
  const { data: context, isLoading, isError, error, refetch } = useTicketCreateContext()
  const { data: customers } = useCustomerOptions()
  const create = useCreateTicket()

  const [typeCode, setTypeCode] = useState('')
  const [categoryCode, setCategoryCode] = useState('')
  const [severityCode, setSeverityCode] = useState('')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [thirdPartyId, setThirdPartyId] = useState('')
  const [assignedTo, setAssignedTo] = useState('')
  const [formError, setFormError] = useState<string | null>(null)

  const thirdParties = useMemo(() => (customers ?? []).map((c) => ({ value: c.id, label: c.ref ? `${c.name} (${c.ref})` : c.name })), [customers])

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const missing = [!typeCode && 'Type', !subject.trim() && 'Subject', !message.trim() && 'Message'].filter(Boolean)
    if (missing.length) {
      setFormError(`Required: ${missing.join(', ')}.`)
      return
    }
    setFormError(null)
    create.mutate(
      { typeCode, categoryCode, severityCode, subject: subject.trim(), message, socid: thirdPartyId, assignedTo },
      {
        onSuccess: ({ id }) => navigate(id ? ROUTES.ticketDetail.replace(':id', String(id)) : ROUTES.ticketList),
        onError: (err) => setFormError(err instanceof Error ? err.message : 'The ticket could not be created.'),
      },
    )
  }

  const select = (label: string, value: string, onChange: (v: string) => void, options: Array<{ value: string; label: string }>, empty: string) => (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={inputClasses} aria-label={label}>
      <option value="">{empty}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )

  return (
    <div className="space-y-4">
      <TicketTabs view="create" />
      {isLoading && <LegacyLoadingCard label="Loading the ticket form…" />}
      {isError && <LegacyErrorCard title="Couldn't load the ticket form" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />}

      {context && (
        <form onSubmit={submit} noValidate autoComplete="off">
          <Card className="!h-auto">
            <div className="grid grid-cols-1 gap-x-6 gap-y-4 lg:grid-cols-2">
              <div className="space-y-3">
                <Section>Request</Section>
                <Field label="Type" required>
                  {select('Type', typeCode, setTypeCode, context.typeCodes, '— Select —')}
                </Field>
                <Field label="Category">{select('Category', categoryCode, setCategoryCode, context.categories, '—')}</Field>
                <Field label="Severity">{select('Severity', severityCode, setSeverityCode, context.severities, '—')}</Field>
                <Field label="Subject" required>
                  <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={255} className={inputClasses} aria-label="Subject" />
                </Field>
                <Field label="Message" required>
                  <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={8} className={`${inputClasses} resize-y`} placeholder="Describe the request…" aria-label="Message" />
                </Field>
                <Field label="Attachments">
                  <input type="file" multiple disabled title={NOT_YET} aria-label="Attachments" className={off} />
                </Field>
              </div>
              <div className="space-y-3">
                <Section>Requester &amp; routing</Section>
                <Field label="Third party">
                  <SearchableSelect value={thirdPartyId} onChange={setThirdPartyId} options={thirdParties} placeholder="Search third party…" />
                </Field>
                <Field label="Contact">
                  <select disabled title={NOT_YET} aria-label="Contact" className={off}>
                    <option>— Not available yet —</option>
                  </select>
                </Field>
                <Field label="Contact role">
                  <select disabled title={NOT_YET} aria-label="Contact role" className={off}>
                    <option>— Not available yet —</option>
                  </select>
                </Field>
                <label className="flex cursor-not-allowed items-center gap-2 text-sm text-text-muted opacity-50" title={NOT_YET}>
                  <input type="checkbox" disabled /> Notify the third party at creation
                </label>
                <Field label="Project">
                  <select disabled title={NOT_YET} aria-label="Project" className={off}>
                    <option>— Not available yet —</option>
                  </select>
                </Field>
                <Field label="Assigned to">{select('Assigned to', assignedTo, setAssignedTo, context.users, '— Not assigned —')}</Field>
                <details>
                  <summary className="cursor-pointer text-sm text-text-muted">Advanced</summary>
                  <div className="mt-2">
                    <Field label="Ref (leave empty for automatic)">
                      <input disabled title={NOT_YET} aria-label="Ref" className={off} />
                    </Field>
                  </div>
                </details>
              </div>
            </div>
            {formError && (
              <p role="alert" className="mt-4 flex items-start gap-2 rounded-md border border-danger-bg bg-danger-bg/40 px-3 py-2 text-sm text-danger-fg">
                <AlertCircle size={15} className="mt-0.5 shrink-0" /> {formError}
              </p>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <Link to={ROUTES.ticketList} className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-text hover:bg-surface-hover">
                Cancel
              </Link>
              <button type="submit" disabled={create.isPending} className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50">
                {create.isPending && <Loader2 size={14} className="animate-spin" />} Create ticket
              </button>
            </div>
          </Card>
        </form>
      )}
    </div>
  )
}
