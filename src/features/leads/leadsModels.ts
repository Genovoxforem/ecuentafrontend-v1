// Shapes of the Lead Management answers on newecuenta (leads/*_ajax.php), copied from real answers of 3 Dec 2026.

export interface IdLabel {
  id: number
  label: string
}

export interface LeadStatus {
  id: number
  code: string
  label: string
  position: number
  color: string
  is_closed: number
  requires_reason: number
}

export interface LeadDicts {
  statuses: LeadStatus[]
  sources: Array<IdLabel & { position?: number }>
  users: Array<{ id: number; name: string }>
  industries: IdLabel[]
  campaigns: IdLabel[]
  teams: IdLabel[]
  sizes: IdLabel[]
  countries: Array<IdLabel & { code: string }>
  products: IdLabel[]
  currencies: Array<{ id: string; label: string }>
  priorities: Array<{ id: string; label: string }>
  default_status_id: number
}

export interface LeadRow {
  id: number
  ref: string
  name: string
  company: string
  email: string
  phone: string | null
  value: number
  score: number
  tags: string
  priority: string
  expected_close: string | null
  status_id: number
  status: string
  status_code: string
  status_color: string
  is_closed: number
  source: string | null
  source_id: number
  campaign: string | null
  owner: string | null
  owner_id: number
  date_contact: string | null
  datec: string
  converted: boolean
  deal_id: number
  soc_id: number
}

export interface ListTotals {
  count?: number
  total?: number
  sum_value?: number
  sum_value_all?: number
  sum_amount_all?: number
  avg_score?: number
}

export interface RowsAnswer<R> {
  rows: R[]
  count?: number
  page?: number
  per?: number
  pages?: number
  filtered?: number
  total?: number
  sum_value?: number
  sum_value_all?: number
  sum_amount_all?: number
  avg_score?: number
  totals?: ListTotals
}

export interface LeadAssignment {
  from: string | null
  to: string | null
  by: string | null
  method: string
  reason: string | null
  date: string
}

export interface Lead {
  id: number
  ref: string
  name: string
  firstname: string | null
  lastname: string | null
  company: string | null
  email: string | null
  phone: string | null
  phone_mobile: string | null
  phone_alt: string | null
  value: number
  currency: string | null
  score: number
  tags: string | null
  position: string | null
  address: string | null
  zip: string | null
  town: string | null
  country_id: number
  country: string | null
  state_id: number
  state: string | null
  url: string | null
  note: string | null
  industry_id: number
  industry: string | null
  size_id: number
  size: string | null
  campaign_id: number
  campaign: string | null
  product_id: number
  product: string | null
  service_interest: string | null
  priority: string
  expected_close: string | null
  team_id: number
  team: string | null
  status_id: number
  status: string
  status_code: string
  status_color: string
  lost_reason: string | null
  source_id: number
  source: string | null
  external_source: string | null
  external_id: string | null
  owner_id: number
  owner: string | null
  creator: string | null
  date_contact: string | null
  datec: string
  date_assigned: string | null
  date_first_response: string | null
  date_status: string | null
  archived: number
  date_archived: string | null
  converted: boolean
  deal_id: number
  deal_ref: string | null
  soc_id: number
  soc_nom: string | null
  assignments: LeadAssignment[]
}

export interface DealStage {
  id: number
  code: string
  label: string
  position: number
  color: string
  probability: number
  pipeline?: number
  is_won: number
  is_lost: number
}

export interface DealRow {
  id: number
  ref: string
  title: string
  soc_id: number
  company: string | null
  amount: number
  stage_id: number
  stage: string
  stage_color: string | null
  status: 'open' | 'won' | 'lost' | string
  owner: string | null
  owner_id?: number
  expected_close: string | null
}

export interface Deal extends DealRow {
  datec: string
  lost_reason: string | null
  note: string | null
  fk_propal: number | null
  lead: { id: number; ref: string; name: string } | null
}

export interface KanbanCard {
  id: number
  ref?: string
  name?: string
  title?: string
  company?: string | null
  value?: number
  amount?: number
  score?: number
  converted?: boolean
  owner?: string | null
  date_contact?: string | null
  days_in_stage?: number | null
  status?: string
}

export interface KanbanColumn {
  id: number
  code?: string
  label: string
  color: string
  count: number
  sum: number
  weighted_sum?: number
  rotting_count?: number
  leads?: KanbanCard[]
  deals?: KanbanCard[]
}

export interface LeadStats {
  by_status: Array<{ id: number; label: string; color: string; is_closed: number; count: number; sum: number }>
  total_leads: number
  total_value: number
  converted: number
  unassigned: number
  conversion_rate: number
  open_deals: number
  pipeline_value: number
  won_deals: number
  won_value: number
  by_stage: Array<{ id: number; label: string; color: string; is_won: number; is_lost: number; count: number; sum: number }>
  overdue: number
  open_tasks: number
  weighted_pipeline: number
  forecast: Array<{ month: string; sum: number; weighted: number }>
  leaderboard: Array<{ user: string; open: number; open_value: number; won: number; won_value: number; win_rate: number }>
  by_source: Array<{ id: number; label: string; count: number; converted: number; rate: number }>
}

export type ActivityKind = 'call' | 'meeting' | 'task' | 'email' | 'whatsapp' | 'note' | 'status' | 'system'

export interface ActivityType {
  id: number
  code: string
  label: string
  kind: ActivityKind
  color: string
  active: number
}

export interface ActivityMeta {
  types: ActivityType[]
  statuses: Array<{ id: string; label: string }>
  priorities: Array<{ id: string; label: string }>
  call_results: Array<{ id: string; label: string }>
  meeting_results: Array<{ id: string; label: string }>
  call_purposes: Array<{ id: string; label: string }>
  directions: Array<{ id: string; label: string }>
  users: Array<{ id: number; name: string }>
  teams: IdLabel[]
  timezones: string[]
  timezone: string
  overlap_rule: string
  reminder_default: number | string | null
  me: number
}

export interface Activity {
  id: number
  type: ActivityKind
  subtype: string
  type_label: string
  type_color: string | null
  subject: string | null
  details: string | null
  status: 'open' | 'in_progress' | 'waiting' | 'done' | 'cancelled' | string
  priority: string | null
  location: string | null
  meeting_link: string | null
  timezone: string | null
  phone: string | null
  duration_min: number | null
  reminder_min: number | null
  date_activity: string | null
  date_end: string | null
  due_date: string | null
  done: number
  date_done: string | null
  call_direction: string | null
  call_purpose: string | null
  result: string | null
  outcome: string | null
  attendees: Array<{ id: number; name: string }>
  attendees_ext: string | null
  cancel_reason: string | null
  reschedule_count: number
  old_value: string | null
  new_value: string | null
  user: string | null
  user_id: number
  creator: string | null
  creator_id: number
  datec: string
  origin: 'lead' | 'deal' | string
  origin_id: number
  eff_date: string | null
  overdue: number
  audit: number
  origin_name?: string
  origin_ref?: string
  origin_company?: string
  start?: string
  end?: string
  reschedules?: Array<{ old_date: string; new_date: string; old_user: string; new_user: string; reason: string | null; by: string; date: string }>
}

export interface QueueAnswer {
  items: Activity[]
  counts: { overdue: number; today: number; upcoming: number }
}

export interface SettingsRow {
  id: number
  code: string
  label: string
  position: number
  active: number
  color?: string
  is_closed?: number
  requires_reason?: number
  is_won?: number
  is_lost?: number
  probability?: number
  kind?: string
}

export interface GeneralSettings {
  settings: Record<string, string>
  statuses: Array<{ code: string; label: string }>
}

export type ScoringWeights = Record<string, number | string>

export interface ConvertMatch {
  id: number
  name: string
  code?: string
  email?: string
  phone?: string
}

export interface ImportResult {
  imported: number
  skipped: number
  errors: number
  messages?: string[]
}

// What the classic page gets in window.ACWS.rights. The app's login gives no per-module rights for leads; the endpoints refuse what the user
// may not do, so every action is offered and a refusal is shown.
export interface LeadRights {
  write: boolean
  delete: boolean
  convert: boolean
  assign: boolean
  import: boolean
  export: boolean
  settings: boolean
}
