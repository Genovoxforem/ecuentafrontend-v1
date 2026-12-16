/** The fields of the classic list's "Filters" dialog (the date range is kept by the shared date picker). */
export interface TicketFilterFields {
  ref: string
  createdByUserId: string
  subject: string
  typeCode: string
  societe: string
  assignedToUserId: string
  status: string
}

export const DEFAULT_TICKET_FILTERS: TicketFilterFields = { ref: '', createdByUserId: '', subject: '', typeCode: '', societe: '', assignedToUserId: '', status: 'openall' }

/** The number on the Filter button, counted as the classic page does: every filled field, and the status when it is not "Open (All)". */
export function ticketFilterCount(fields: TicketFilterFields, hasDates: boolean): number {
  return (Object.keys(fields) as Array<keyof TicketFilterFields>).filter((k) => fields[k] !== DEFAULT_TICKET_FILTERS[k]).length + (hasDates ? 1 : 0)
}
