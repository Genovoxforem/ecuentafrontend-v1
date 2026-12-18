import { inputClasses } from '../../../shared/components/forms/FormField'
import type { TicketFormOptions } from '../tickets.queries'
import { TICKET_FILTER_FIELDS, type TicketFilterFields } from '../ticketFilters'

// The live list's "Filters" panel: every filter it has, in its order. The ones ticket_list.php has no parameter for stay greyed out.
export function TicketFilterPanel({ value, options, onChange }: { value: TicketFilterFields; options: TicketFormOptions | undefined; onChange: (key: keyof TicketFilterFields, next: string) => void }) {
  const users = (options?.assignable_users ?? []).map((u) => ({ value: String(u.id), label: u.name || u.login }))
  const choices: Partial<Record<string, Array<{ value: string; label: string }>>> = {
    typeCode: (options?.types ?? []).map((t) => ({ value: t.code, label: t.label })),
    category: (options?.categories ?? []).map((t) => ({ value: t.code, label: t.label })),
    severity: (options?.severities ?? []).map((t) => ({ value: t.code, label: t.label })),
    createdByUserId: users,
    assignedToUserId: users,
  }

  return (
    <div className="space-y-2 rounded-lg border border-border bg-surface p-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
        {TICKET_FILTER_FIELDS.map((f) => {
          const key = f.ready ? (f.key as keyof TicketFilterFields) : null
          const shared = {
            'aria-label': f.label,
            disabled: !key,
            title: key ? undefined : 'Not available yet: the ticket API has no such filter',
            value: key ? value[key] : '',
            className: `${inputClasses} disabled:cursor-not-allowed disabled:opacity-50`,
          }
          return (
            <label key={f.key} className="min-w-0">
              <span className="mb-1 block text-xs font-medium text-text-muted">{f.label}</span>
              {f.type === 'select' ? (
                <select {...shared} onChange={(e) => key && onChange(key, e.target.value)}>
                  <option value="">All</option>
                  {(choices[f.key] ?? []).map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : (
                <input {...shared} type={f.type} onChange={(e) => key && onChange(key, e.target.value)} />
              )}
            </label>
          )
        })}
      </div>
      <p className="text-xs text-text-faint">Greyed-out filters are not available yet.</p>
    </div>
  )
}
