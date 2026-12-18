/** The live list's filters that the app's API can apply (ticket/fapi/ticket_list.php). */
export interface TicketFilterFields {
  ref: string
  subject: string
  typeCode: string
  societe: string
  createdByUserId: string
  assignedToUserId: string
  dateFrom: string
  dateTo: string
}

export const DEFAULT_TICKET_FILTERS: TicketFilterFields = { ref: '', subject: '', typeCode: '', societe: '', createdByUserId: '', assignedToUserId: '', dateFrom: '', dateTo: '' }

export function hasTicketFilters(fields: TicketFilterFields): boolean {
  return (Object.keys(fields) as Array<keyof TicketFilterFields>).some((k) => fields[k] !== '')
}

// The API applies the date range only when both ends are given, so a single end is completed with "today" or with a date before any ticket.
export function ticketDateRange(fields: TicketFilterFields, today = new Date().toISOString().slice(0, 10)): { dateFrom?: string; dateTo?: string } {
  if (!fields.dateFrom && !fields.dateTo) return {}
  return { dateFrom: fields.dateFrom || '1970-01-01', dateTo: fields.dateTo || today }
}

// Every filter of the live panel, in its order; `ready` = the API has a parameter for it.
export const TICKET_FILTER_FIELDS: Array<{ key: string; label: string; type: 'text' | 'select' | 'date' | 'number'; ready: boolean }> = [
  { key: 'ref', label: 'Ref', type: 'text', ready: true },
  { key: 'trackId', label: 'Track ID', type: 'text', ready: false },
  { key: 'subject', label: 'Subject', type: 'text', ready: true },
  { key: 'typeCode', label: 'Type', type: 'select', ready: true },
  { key: 'category', label: 'Category', type: 'select', ready: false },
  { key: 'severity', label: 'Severity', type: 'select', ready: false },
  { key: 'societe', label: 'Third party', type: 'text', ready: true },
  { key: 'project', label: 'Project', type: 'text', ready: false },
  { key: 'originEmail', label: 'Origin email', type: 'text', ready: false },
  { key: 'createdByUserId', label: 'Author', type: 'select', ready: true },
  { key: 'assignedToUserId', label: 'Assigned to', type: 'select', ready: true },
  { key: 'tag', label: 'Tag', type: 'select', ready: false },
  { key: 'sla', label: 'SLA', type: 'select', ready: false },
  { key: 'dateFrom', label: 'Created from', type: 'date', ready: true },
  { key: 'dateTo', label: 'Created to', type: 'date', ready: true },
  { key: 'readFrom', label: 'Read from', type: 'date', ready: false },
  { key: 'readTo', label: 'Read to', type: 'date', ready: false },
  { key: 'closeFrom', label: 'Closed from', type: 'date', ready: false },
  { key: 'closeTo', label: 'Closed to', type: 'date', ready: false },
  { key: 'progressMin', label: 'Progress ≥ %', type: 'number', ready: false },
  { key: 'progressMax', label: 'Progress ≤ %', type: 'number', ready: false },
]
