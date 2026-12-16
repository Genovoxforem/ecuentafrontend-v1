import type { LeadsConfig, LeadsFile, LeadsReply } from './leadsService'
import type { Activity, ActivityKind, ActivityMeta, ConvertMatch, Deal, DealStage, Lead, LeadDicts, SettingsRow } from './leadsModels'
import { DURATION_OPTIONS, REMINDER_OPTIONS, START_SUBTYPE, KIND_GROUP_LABEL, fmtDt, kindOfSubtype, money, nowTime, today } from './leadsHelpers'
import { opts, pairs, str, type FormDialogSpec, type LeadFormItem, type LeadFormValues, type Options } from './leadsForm'
import { LeadsApiError } from './leadsService'
import { fetchConvertMatches, fetchLead } from './leads.data'

// The dialogs of the classic Lead Management page (leads-common.js, leads-ui.js, leads-settings.js), as specs for LeadFormDialog: the same
// fields, labels, defaults, client checks and request bodies. Each builder gets the page context: the dictionaries, the activity meta, the
// deal stages, the page settings (currency, user id), the write call, and the notice line (the classic toast).

export interface LeadsCtx {
  dicts: LeadDicts | undefined
  meta: ActivityMeta | undefined
  stages: DealStage[]
  cfg: LeadsConfig | undefined
  write: (file: LeadsFile, body: Record<string, unknown>) => Promise<LeadsReply<Record<string, unknown> | null>>
  notify: (text: string, tone?: 'ok' | 'bad') => void
  open: (spec: FormDialogSpec) => void
}

type Done = (reply?: LeadsReply<Record<string, unknown> | null>) => void

const toStr = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const nz = (v: unknown) => (v ? String(v) : '')
const userOpts = (ctx: LeadsCtx) => (ctx.dicts?.users ?? ctx.meta?.users ?? []).map((u) => ({ id: u.id, label: u.name }))

async function run(ctx: LeadsCtx, file: LeadsFile, body: Record<string, unknown>, done?: Done) {
  const r = await ctx.write(file, body)
  ctx.notify(r.message || 'Saved')
  done?.(r)
  return r
}

// For actions without a form (restore, reopen): the refusal goes to the notice line.
export async function runQuiet(ctx: LeadsCtx, file: LeadsFile, body: Record<string, unknown>, done?: Done) {
  try {
    await run(ctx, file, body, done)
  } catch (e) {
    ctx.notify(e instanceof Error ? e.message : 'Request failed', 'bad')
  }
}

// Edit and Convert first read the lead (action=get; Convert also convert_check for matching customers), as the classic buttons do.
export async function openEditLead(ctx: LeadsCtx, id: number, done: Done = () => undefined) {
  try {
    ctx.open(leadFormSpec(ctx, await fetchLead(id), done))
  } catch (e) {
    ctx.notify(e instanceof Error ? e.message : 'Could not load the lead', 'bad')
  }
}

export async function openConvert(ctx: LeadsCtx, id: number, done: Done = () => undefined) {
  try {
    const [lead, matches] = await Promise.all([fetchLead(id), fetchConvertMatches(id)])
    ctx.open(convertSpec(ctx, lead, matches, done))
  } catch (e) {
    ctx.notify(e instanceof Error ? e.message : 'Could not load the lead', 'bad')
  }
}

function confirmSpec(title: string, intro: string, okLabel: string, onOk: () => Promise<unknown>, danger = true): FormDialogSpec {
  return { title, items: [], initial: {}, okLabel, intro, danger, onSave: onOk }
}

// ---- lead form ----------------------------------------------------------------------------------------------------------------
export function leadFormItems(ctx: LeadsCtx, isEdit: boolean): LeadFormItem[] {
  const d = ctx.dicts
  return [
    { section: 'Contact' },
    { key: 'firstname', label: 'First name' },
    { key: 'lastname', label: 'Last name' },
    { key: 'name', label: 'Lead title / display name', hint: 'Left empty, the first and last name are used.' },
    { key: 'position', label: 'Job title' },
    { key: 'email', label: 'Email', type: 'email', placeholder: 'name@company.com' },
    { key: 'phone_mobile', label: 'Mobile', placeholder: '+260 97 123 4567' },
    { key: 'phone', label: 'Phone' },
    { key: 'phone_alt', label: 'Alternative phone' },
    { section: 'Company' },
    { key: 'company', label: 'Company name' },
    { key: 'url', label: 'Website', placeholder: 'https://' },
    { key: 'industry_id', label: 'Industry', type: 'select', options: opts(d?.industries), blank: '- Select industry -' },
    { key: 'size_id', label: 'Company size', type: 'select', options: opts(d?.sizes), blank: '- Select size -' },
    { key: 'country_id', label: 'Country', type: 'search', options: opts(d?.countries), blank: '- Select country -', clears: ['state_id'] },
    { key: 'state_id', label: 'State / province', type: 'state' },
    { key: 'town', label: 'City' },
    { key: 'address', label: 'Address' },
    { section: 'Opportunity' },
    { key: 'status_id', label: 'Status', type: 'select', options: opts(d?.statuses), hint: isEdit ? '' : 'New leads start as Prospect unless you pick another status.' },
    { key: 'priority', label: 'Priority', type: 'select', options: opts(d?.priorities) },
    { key: 'source_id', label: 'Lead source', type: 'select', options: opts(d?.sources), blank: '- Select source -' },
    { key: 'campaign_id', label: 'Campaign', type: 'select', options: opts(d?.campaigns), blank: (d?.campaigns ?? []).length ? '- No campaign -' : '- No campaigns set up -' },
    { key: 'product_id', label: 'Interested product', type: 'search', options: opts(d?.products), blank: '- Select product -' },
    { key: 'service_interest', label: 'Interested service' },
    { key: 'value', label: 'Estimated deal value', type: 'num' },
    { key: 'currency', label: 'Currency', type: 'select', options: opts(d?.currencies) },
    { key: 'expected_close', label: 'Expected closing date', type: 'date' },
    { section: 'Ownership' },
    { key: 'assigned_to', label: 'Assigned employee', type: 'select', options: userOpts(ctx), blank: '- Unassigned -' },
    { key: 'team_id', label: 'Sales team', type: 'select', options: opts(d?.teams), blank: '- No team -' },
    { key: 'tags', label: 'Tags (comma separated)' },
    { key: 'note', label: 'Notes', type: 'textarea', full: true },
  ]
}

export function leadFormSpec(ctx: LeadsCtx, lead: Lead | null, onSaved: Done): FormDialogSpec {
  const isEdit = !!lead?.id
  const initial: LeadFormValues = {}
  if (lead) for (const [k, v] of Object.entries(lead)) if (typeof v !== 'object' || v === null) initial[k] = toStr(v)
  if (isEdit && lead) {
    initial.status_id = toStr(lead.status_id)
    initial.source_id = nz(lead.source_id)
    initial.assigned_to = nz(lead.owner_id)
    for (const k of ['industry_id', 'size_id', 'country_id', 'campaign_id', 'product_id', 'team_id'] as const) initial[k] = nz(lead[k])
    initial.state_id = nz(lead.state_id)
    initial.expected_close = lead.expected_close ?? ''
  } else {
    initial.status_id = nz(ctx.dicts?.default_status_id)
    initial.priority = 'normal'
    initial.currency = ctx.cfg?.currency ?? ''
    initial.assigned_to = nz(ctx.cfg?.userId)
  }
  return {
    title: isEdit ? `Edit lead ${lead?.ref ?? ''}` : 'New lead',
    items: leadFormItems(ctx, isEdit),
    initial,
    okLabel: isEdit ? 'Save lead' : 'Create lead',
    onSave: async (x) => {
      if (!x.name && !x.firstname && !x.lastname) throw new LeadsApiError('Enter a name, or a first and last name', 422, { firstname: 'Required', name: 'Or a display name' })
      const r = await ctx.write('leads_ajax.php', { action: isEdit ? 'update' : 'create', id: lead?.id, ...x })
      const data = (r.data ?? {}) as { score?: number | null; duplicate_warning?: string }
      ctx.notify(`${r.message ?? 'Saved'}${data.score != null ? ` - score ${data.score}` : ''}${data.duplicate_warning ? ` (${data.duplicate_warning})` : ''}`)
      onSaved(r)
    },
  }
}

export function archiveLeadSpec(ctx: LeadsCtx, id: number, ref: string, done: Done): FormDialogSpec {
  return confirmSpec(
    `Archive lead ${ref}?`,
    'The lead leaves the active lists. Its timeline and history are kept, and you can restore it from the Archived view.',
    'Archive',
    () => run(ctx, 'leads_ajax.php', { action: 'archive', id }, done),
  )
}

export function assignSpec(ctx: LeadsCtx, file: LeadsFile, id: number, done: Done, ids?: number[]): FormDialogSpec {
  const many = !!ids && ids.length > 1
  return {
    title: many ? `Assign ${ids?.length} leads` : 'Reassign',
    items: [
      { key: 'user_id', label: 'Assign to', type: 'select', options: userOpts(ctx), required: true, blank: '- Select employee -' },
      { key: 'reason', label: 'Reason (kept in the assignment history)', full: true },
    ],
    initial: {},
    okLabel: 'Assign',
    onSave: (x) => run(ctx, file, { action: 'assign', user_id: x.user_id, reason: x.reason || '', ...(many ? { ids } : { id }) }, done),
  }
}

export function statusSpec(ctx: LeadsCtx, id: number, current: number | string, done: Done): FormDialogSpec {
  const statuses = ctx.dicts?.statuses ?? []
  const needReason = (v: LeadFormValues) => !!statuses.find((s) => String(s.id) === str(v.status_id))?.requires_reason
  return {
    title: 'Change lead status',
    items: [
      { key: 'status_id', label: 'New status', type: 'select', options: opts(statuses), required: true },
      { key: 'reason', label: 'Reason', full: true, required: true, show: needReason, hint: 'Required for this status. It is saved on the lead and in the timeline.' },
    ],
    initial: { status_id: toStr(current || statuses[0]?.id) },
    okLabel: 'Change status',
    onSave: (x) => run(ctx, 'leads_ajax.php', { action: 'set_status', id, status_id: x.status_id, reason: x.reason || '' }, done),
  }
}

export function convertSpec(ctx: LeadsCtx, lead: Lead, matches: ConvertMatch[], done: Done): FormDialogSpec {
  const open = ctx.stages.filter((s) => !s.is_won && !s.is_lost)
  const who = lead.company || lead.name
  return {
    title: `Convert lead ${lead.ref ?? ''} to deal`,
    warning: matches.length
      ? `Possible existing customer${matches.length > 1 ? 's' : ''}: ${matches.map((m) => `${m.name}${m.code ? ` (${m.code})` : ''}${m.email ? ` · ${m.email}` : ''}${m.phone ? ` · ${m.phone}` : ''}`).join('; ')}. The first is preselected; clear it to create a new customer.`
      : undefined,
    intro: `Links the selected customer (or creates ${who} as a prospect), opens a deal carrying the value and copies the timeline. The lead and its history stay.`,
    items: [
      { key: 'soc_id', label: 'Customer', type: 'customer', full: true, pickedLabel: lead.soc_nom || matches[0]?.name, hint: 'Leave empty to create a new customer from this lead.' },
      { key: 'deal_title', label: 'Deal title', required: true, full: true },
      { key: 'amount', label: `Amount (${ctx.cfg?.currency ?? ''})`, type: 'num' },
      { key: 'stage_id', label: 'Initial stage', type: 'select', options: opts(open) },
      { key: 'expected_close', label: 'Expected close', type: 'date' },
    ],
    initial: {
      soc_id: nz(lead.soc_id || matches[0]?.id),
      deal_title: `${who} - deal`,
      amount: toStr(lead.value || 0),
      stage_id: open.length ? String(open[0].id) : '',
      expected_close: lead.expected_close ?? '',
    },
    okLabel: 'Convert',
    onSave: (x) => run(ctx, 'leads_ajax.php', { action: 'convert', id: lead.id, ...x }, done),
  }
}

// ---- deals --------------------------------------------------------------------------------------------------------------------
export function dealFormSpec(ctx: LeadsCtx, deal: Deal | null, done: Done): FormDialogSpec {
  const isEdit = !!deal?.id
  return {
    title: isEdit ? `Edit deal ${deal?.ref ?? ''}` : 'New deal',
    items: [
      { key: 'title', label: 'Deal title', required: true, full: true },
      { key: 'soc_id', label: 'Customer', type: 'customer', pickedLabel: deal?.company ?? undefined, show: (v) => !str(v.company), hint: 'Search existing customers and prospects.' },
      { key: 'company', label: 'Or a new company name', show: (v) => !str(v.soc_id), hint: 'Only when the customer is not in the list: it is created as a prospect.' },
      { key: 'amount', label: `Amount (${ctx.cfg?.currency ?? ''})`, type: 'num' },
      { key: 'stage_id', label: 'Stage', type: 'select', options: opts(ctx.stages) },
      { key: 'expected_close', label: 'Expected close', type: 'date' },
      { key: 'assigned_to', label: 'Assigned to', type: 'select', options: userOpts(ctx), blank: '- Unassigned -' },
      { key: 'note', label: 'Notes', type: 'textarea', full: true },
    ],
    initial: isEdit && deal
      ? { title: deal.title, soc_id: nz(deal.soc_id), company: '', amount: toStr(deal.amount), stage_id: toStr(deal.stage_id), expected_close: deal.expected_close ?? '', assigned_to: nz(deal.owner_id), note: deal.note ?? '' }
      : { stage_id: ctx.stages[0] ? String(ctx.stages[0].id) : '' },
    okLabel: isEdit ? 'Save deal' : 'Create deal',
    onSave: async (x) => {
      if (!x.soc_id && !x.company) throw new LeadsApiError('Pick a customer or enter a new company name', 422, { soc_id: 'Required' })
      return run(ctx, 'deals_ajax.php', { action: isEdit ? 'update' : 'create', id: deal?.id, ...x }, done)
    },
  }
}

export function stageSpec(ctx: LeadsCtx, id: number, current: number, done: Done): FormDialogSpec {
  return {
    title: 'Move deal to stage',
    items: [{ key: 'stage_id', label: 'Stage', type: 'select', options: opts(ctx.stages), required: true }],
    initial: { stage_id: toStr(current) },
    okLabel: 'Move',
    onSave: (x) => run(ctx, 'deals_ajax.php', { action: 'set_stage', id, stage_id: x.stage_id }, done),
  }
}

export function closeDealSpec(ctx: LeadsCtx, id: number, result: 'won' | 'lost', done: Done): FormDialogSpec {
  const lost = result === 'lost'
  return {
    title: lost ? 'Mark deal as lost' : 'Mark deal as won',
    intro: lost ? 'The deal moves to the Lost stage. Say why so the team can learn from it.' : 'The deal moves to Won and the third party is promoted to a customer. You can then create a draft quotation.',
    items: lost ? [{ key: 'lost_reason', label: 'Lost reason', required: true, full: true }] : [],
    initial: {},
    okLabel: lost ? 'Mark lost' : 'Mark won',
    danger: lost,
    onSave: (x) => run(ctx, 'deals_ajax.php', { action: 'close', id, result, lost_reason: x.lost_reason || '' }, done),
  }
}

export function deleteDealSpec(ctx: LeadsCtx, id: number, ref: string, done: Done): FormDialogSpec {
  return confirmSpec(`Delete deal ${ref}?`, 'The deal and its timeline are removed. The originating lead stays converted only in name.', 'Delete', () => run(ctx, 'deals_ajax.php', { action: 'delete', id }, done))
}

export function createQuoteSpec(ctx: LeadsCtx, deal: Deal, done: Done): FormDialogSpec {
  return confirmSpec(
    'Create draft quotation?',
    `A draft quotation for ${deal.company ?? ''} is created carrying the deal amount (${money(deal.amount)}).`,
    'Create',
    () => run(ctx, 'deals_ajax.php', { action: 'create_quote', id: deal.id }, done),
    false,
  )
}

// ---- activities (the activity engine of leads-ui.js) -------------------------------------------------------------------------
export interface ActivityOpen {
  kind?: ActivityKind
  subtype?: string
  activity?: Activity
  date?: string
  time?: string
  phone?: string
  logged?: boolean
}

function typeGroups(meta: ActivityMeta): Options {
  const groups: Record<string, Array<{ id: string; label: string }>> = {}
  for (const t of meta.types ?? []) (groups[t.kind] ??= []).push({ id: t.code, label: t.label })
  return Object.keys(groups).map((k) => ({ group: KIND_GROUP_LABEL[k] ?? k, items: groups[k] }))
}

export function activitySpec(ctx: LeadsCtx, origin: string, originId: number, o: ActivityOpen, done: Done): FormDialogSpec | null {
  const m = ctx.meta
  if (!m) return null
  const a = o.activity ?? null
  const isEdit = !!a
  const startSub = a ? a.subtype || '' : o.subtype || START_SUBTYPE[o.kind ?? 'note']
  const k = (v: LeadFormValues) => kindOfSubtype(m.types ?? [], str(v.subtype))
  const sched = (v: LeadFormValues) => ['call', 'meeting', 'task'].includes(k(v))
  const isLog = (v: LeadFormValues) => str(v.mode) === 'done' || ['email', 'whatsapp', 'note'].includes(k(v))
  const users = opts(m.users)
  const items: LeadFormItem[] = [
    { key: 'subtype', label: 'Activity type', type: 'select', options: typeGroups(m), required: true },
    { key: 'mode', label: 'This activity', type: 'select', options: pairs([['open', 'Is scheduled (to do)'], ['done', 'Already happened (log it)']]), show: (v) => !isEdit && sched(v) },
    { key: 'subject', label: 'Subject', required: true, full: true, placeholder: 'e.g. Discovery call, Product demo, Send proposal' },
    { key: 'date_activity', label: (v) => (k(v) === 'task' ? 'Start date' : 'Date'), type: 'date', required: (v) => k(v) !== 'task' },
    { key: 'time', label: 'Start time', type: 'time', show: (v) => k(v) !== 'note' },
    { key: 'end_time', label: 'End time', type: 'time', show: (v) => k(v) === 'meeting' },
    { key: 'duration_min', label: 'Duration', type: 'select', options: pairs(DURATION_OPTIONS), blank: '-', show: (v) => k(v) === 'call' },
    { key: 'due_date', label: 'Due date', type: 'date', required: true, show: (v) => k(v) === 'task' },
    { key: 'due_time', label: 'Due time', type: 'time', show: (v) => k(v) === 'task' },
    { key: 'timezone', label: 'Timezone', type: 'search', options: (m.timezones ?? []).map((z) => ({ id: z, label: z })), show: (v) => k(v) === 'meeting' },
    { key: 'location', label: 'Location', placeholder: 'Office, client site, address', show: (v) => k(v) === 'meeting' },
    { key: 'meeting_link', label: 'Meeting link', placeholder: 'https://meet.google.com/...', show: (v) => k(v) === 'meeting' },
    { key: 'phone', label: 'Phone number', type: 'tel', show: (v) => k(v) === 'call' || k(v) === 'whatsapp' },
    { key: 'call_direction', label: 'Direction', type: 'select', options: opts(m.directions), show: (v) => k(v) === 'call' },
    { key: 'call_purpose', label: 'Purpose', type: 'select', options: opts(m.call_purposes), blank: '- Select purpose -', show: (v) => k(v) === 'call' },
    { key: 'fk_user', label: 'Owner', type: 'select', options: users, required: true },
    { key: 'priority', label: 'Priority', type: 'select', options: opts(m.priorities) },
    { key: 'status', label: 'Task status', type: 'select', options: opts(m.statuses).filter((x) => x.id !== 'done' && x.id !== 'cancelled'), show: (v) => k(v) === 'task' && !isLog(v) },
    { key: 'attendees', label: 'Internal attendees', type: 'multiselect', options: users, full: true, show: (v) => k(v) === 'meeting', hint: 'They get the invitation, the agenda event and the reminder.' },
    { key: 'attendees_ext', label: 'External attendees', full: true, placeholder: 'Names or email addresses, separated by commas', show: (v) => k(v) === 'meeting' },
    { key: 'reminder_min', label: 'Reminder', type: 'select', options: pairs(REMINDER_OPTIONS), show: (v) => sched(v) && !isLog(v) },
    {
      key: 'result',
      label: (v) => (k(v) === 'meeting' ? 'Meeting outcome' : 'Call result'),
      type: 'select',
      options: (v) => opts(k(v) === 'meeting' ? m.meeting_results : m.call_results),
      blank: (v) => (k(v) === 'meeting' ? '- Select outcome -' : '- Select result -'),
      show: (v) => (k(v) === 'call' || k(v) === 'meeting') && isLog(v),
    },
    { key: 'outcome', label: 'Outcome notes', type: 'textarea', full: true, show: (v) => (k(v) === 'call' || k(v) === 'meeting') && isLog(v) },
    { key: 'details', label: 'Agenda / description', type: 'textarea', full: true },
  ]
  const slice = (s: string | null | undefined, from: number, to: number) => (s ? String(s).slice(from, to) : '')
  const initial: LeadFormValues = a
    ? {
        subtype: a.subtype,
        subject: a.subject ?? '',
        details: a.details ?? '',
        date_activity: slice(a.date_activity, 0, 10),
        time: slice(a.date_activity, 11, 16),
        end_time: slice(a.date_end, 11, 16),
        duration_min: nz(a.duration_min),
        due_date: slice(a.due_date, 0, 10),
        due_time: slice(a.due_date, 11, 16),
        timezone: a.timezone || m.timezone,
        location: a.location ?? '',
        meeting_link: a.meeting_link ?? '',
        phone: a.phone ?? '',
        call_direction: a.call_direction || 'outbound',
        call_purpose: a.call_purpose ?? '',
        fk_user: toStr(a.user_id),
        priority: a.priority || 'normal',
        status: a.status,
        attendees: (a.attendees ?? []).map((x) => String(x.id)),
        attendees_ext: a.attendees_ext ?? '',
        reminder_min: a.reminder_min != null ? String(a.reminder_min) : '',
        result: a.result ?? '',
        outcome: a.outcome ?? '',
        mode: a.status === 'done' ? 'done' : 'open',
      }
    : {
        subtype: startSub,
        mode: o.logged ? 'done' : 'open',
        date_activity: o.date || today(o.logged ? 0 : 1),
        time: o.time || (o.logged ? nowTime() : '10:00'),
        end_time: '',
        duration_min: '30',
        due_date: o.date || today(1),
        due_time: '17:00',
        timezone: m.timezone,
        fk_user: toStr(m.me),
        priority: 'normal',
        status: 'open',
        call_direction: startSub === 'call_in' ? 'inbound' : 'outbound',
        reminder_min: toStr(m.reminder_default),
        phone: o.phone ?? '',
      }
  const titles: Record<string, string> = { call: 'Schedule a call', meeting: 'Schedule a meeting', task: 'Add a task', email: 'Log an email', whatsapp: 'Log a WhatsApp message', note: 'Add a note' }
  return {
    title: isEdit ? `Edit ${(a?.type_label || 'activity').toLowerCase()}` : titles[kindOfSubtype(m.types ?? [], startSub)] || 'New activity',
    items,
    initial,
    okLabel: isEdit ? 'Save changes' : o.logged ? 'Log activity' : 'Save',
    onSave: (x) => {
      const body: Record<string, unknown> = { ...x }
      body.status = isLog(x) && !isEdit ? 'done' : str(x.status) || (isEdit ? a?.status : 'open')
      if (isEdit && a?.status === 'done') body.status = 'done'
      delete body.mode
      if (k(x) === 'meeting' && x.end_time) body.duration_min = ''
      return run(ctx, 'activities_ajax.php', { action: isEdit ? 'update' : 'add', origin, id: isEdit ? a?.id : originId, ...body, ...(isEdit ? { reason: 'Edited' } : {}) }, done)
    },
  }
}

export function completeSpec(ctx: LeadsCtx, a: Activity, done: Done): FormDialogSpec {
  const m = ctx.meta
  const isCall = a.type === 'call'
  const isMeeting = a.type === 'meeting'
  const items: LeadFormItem[] = []
  if (isCall)
    items.push(
      { key: 'result', label: 'Call result', type: 'select', options: opts(m?.call_results), blank: '- Select result -', required: true },
      { key: 'duration_min', label: 'Duration', type: 'select', options: pairs(DURATION_OPTIONS), blank: '-' },
    )
  if (isMeeting) items.push({ key: 'result', label: 'Meeting outcome', type: 'select', options: opts(m?.meeting_results), blank: '- Select outcome -', required: true })
  items.push(
    { key: 'outcome', label: isCall || isMeeting ? 'Notes' : 'Completion notes', type: 'textarea', full: true },
    { section: 'Next follow-up (optional)' },
    { key: 'next_type', label: 'Follow-up type', type: 'select', options: pairs([['task', 'Task'], ['call', 'Call'], ['meeting', 'Meeting']]) },
    { key: 'next_date', label: 'Follow-up date', type: 'date' },
    { key: 'next_time', label: 'Time', type: 'time' },
  )
  return {
    title: `Complete - ${a.subject || a.type_label}`,
    items,
    initial: { duration_min: nz(a.duration_min), next_type: 'call', next_time: '10:00' },
    okLabel: 'Mark completed',
    onSave: (x) => run(ctx, 'activities_ajax.php', { action: 'complete', id: a.id, ...x }, done),
  }
}

// `full` is the activity as action=get returns it (with its reschedule history, shown above the form).
export function rescheduleSpec(ctx: LeadsCtx, a: Activity, full: Activity | null, done: Done): FormDialogSpec {
  const isTask = a.type === 'task'
  const hist = full?.reschedules ?? []
  const histText = hist.length
    ? ` Previous schedule: ${hist.map((h) => `${fmtDt(h.old_date)} to ${fmtDt(h.new_date)}${h.old_user !== h.new_user && h.new_user ? ` (${h.old_user} to ${h.new_user})` : ''} - ${h.reason ?? ''} by ${h.by}, ${fmtDt(h.date)}`).join('; ')}.`
    : ''
  return {
    title: `Reschedule - ${a.subject || a.type_label}`,
    intro: `Currently ${fmtDt(a.date_activity)}${a.user ? `, owner ${a.user}` : ''}. The old date is kept in the history.${histText}`,
    items: [
      { key: 'date_activity', label: isTask ? 'New start date' : 'New date', type: 'date', required: true },
      { key: 'time', label: 'New time', type: 'time' },
      { key: 'due_date', label: 'New due date', type: 'date', show: () => isTask },
      { key: 'due_time', label: 'Due time', type: 'time', show: () => isTask },
      { key: 'fk_user', label: 'Owner', type: 'select', options: opts(ctx.meta?.users) },
      { key: 'reason', label: 'Reason for rescheduling', required: true, full: true, placeholder: 'e.g. Client asked to move it' },
    ],
    initial: {
      date_activity: String(a.date_activity ?? '').slice(0, 10),
      time: String(a.date_activity ?? '').slice(11, 16) || '10:00',
      due_date: a.due_date ? String(a.due_date).slice(0, 10) : '',
      due_time: a.due_date ? String(a.due_date).slice(11, 16) : '17:00',
      fk_user: toStr(a.user_id),
    },
    okLabel: 'Reschedule',
    onSave: (x) => run(ctx, 'activities_ajax.php', { action: 'reschedule', id: a.id, ...x }, done),
  }
}

export function cancelActivitySpec(ctx: LeadsCtx, a: Activity, done: Done): FormDialogSpec {
  return {
    title: `Cancel - ${a.subject || a.type_label}`,
    items: [{ key: 'reason', label: 'Reason', required: true, full: true }],
    initial: {},
    okLabel: 'Cancel activity',
    onSave: (x) => run(ctx, 'activities_ajax.php', { action: 'cancel', id: a.id, reason: x.reason }, done),
  }
}

export function deleteActivitySpec(ctx: LeadsCtx, a: Activity, done: Done): FormDialogSpec {
  return confirmSpec('Delete this activity?', 'The deletion is recorded in the timeline.', 'Delete', () => run(ctx, 'activities_ajax.php', { action: 'delete', id: a.id }, done))
}

// Calendar: a click on a day or hour first asks for the lead and the kind, then opens the activity form on that lead and date.
export function scheduleOnDateSpec(ctx: LeadsCtx, date: string, time: string, done: Done): FormDialogSpec {
  return {
    title: 'Schedule an activity',
    items: [
      { key: 'lead_id', label: 'Lead', type: 'lead', required: true, full: true },
      { key: 'kind', label: 'Type', type: 'select', options: pairs([['call', 'Call'], ['meeting', 'Meeting'], ['task', 'Task']]) },
    ],
    initial: { kind: 'meeting' },
    okLabel: 'Continue',
    onSave: async (x) => {
      const next = activitySpec(ctx, 'lead', Number(x.lead_id), { kind: str(x.kind) as ActivityKind, date, time }, done)
      if (next) setTimeout(() => ctx.open(next), 0)
    },
  }
}

// ---- settings -----------------------------------------------------------------------------------------------------------------
export interface DictMeta {
  kind: string
  label: string
  flags: Array<{ key: string; label: string }>
}

export const DICT_META: Record<string, DictMeta> = {
  statuses: { kind: 'status', label: 'Lead statuses', flags: [{ key: 'is_closed', label: 'Closed status (out of active pipeline)' }, { key: 'requires_reason', label: 'Requires a reason (for example Lost, Unqualified)' }] },
  campaigns: { kind: 'campaign', label: 'Campaigns', flags: [] },
  industries: { kind: 'industry', label: 'Industries', flags: [] },
  sources: { kind: 'source', label: 'Lead sources', flags: [] },
  activitytypes: { kind: 'acttype', label: 'Activity types', flags: [] },
  stages: { kind: 'stage', label: 'Deal stages', flags: [{ key: 'is_won', label: 'Won stage' }, { key: 'is_lost', label: 'Lost stage' }] },
}

export const dictHasColor = (kind: string) => !['source', 'campaign', 'industry'].includes(kind)

export function dictRowSpec(ctx: LeadsCtx, meta: DictMeta, row: SettingsRow | null, count: number, done: Done): FormDialogSpec {
  const items: LeadFormItem[] = [
    { key: 'label', label: 'Label', required: true },
    { key: 'position', label: 'Position', type: 'num' },
  ]
  if (meta.kind === 'stage') items.push({ key: 'probability', label: 'Win probability % (weighted forecast)', type: 'num', hint: 'Deal amount x this % feeds the weighted pipeline.' })
  if (meta.kind === 'acttype')
    items.push({
      key: 'kind',
      label: 'Works like',
      type: 'select',
      required: true,
      options: pairs([['call', 'Call'], ['meeting', 'Meeting'], ['task', 'Task'], ['email', 'Email'], ['whatsapp', 'WhatsApp'], ['note', 'Note']]),
      hint: 'Decides which fields the activity form shows.',
    })
  if (dictHasColor(meta.kind)) items.push({ key: 'color', label: 'Color (#rrggbb)', placeholder: '#3b82f6' })
  for (const f of meta.flags) items.push({ key: f.key, label: f.label, type: 'select', options: pairs([['0', 'No'], ['1', 'Yes']]) })
  items.push({ key: 'active', label: 'Active', type: 'select', options: pairs([['1', 'Yes'], ['0', 'No']]) })
  const initial: LeadFormValues = {}
  if (row) for (const [key, v] of Object.entries(row)) initial[key] = toStr(v)
  else Object.assign(initial, { position: String(count + 1), active: '1' })
  // a select with no matching value sends its first choice (as the classic <select> does): flags default to "No", kind to "Call"
  for (const f of meta.flags) initial[f.key] ??= '0'
  if (meta.kind === 'acttype') initial.kind ??= 'call'
  return {
    title: `${row ? 'Edit' : 'Add'} — ${meta.label}`,
    items,
    initial,
    okLabel: row ? 'Save' : 'Create',
    onSave: (x) => run(ctx, 'settings_ajax.php', { action: 'save_row', kind: meta.kind, id: row?.id, ...x }, done),
  }
}

export function deleteDictRowSpec(ctx: LeadsCtx, meta: DictMeta, id: number, done: Done): FormDialogSpec {
  return confirmSpec('Delete this entry?', 'Entries in use cannot be deleted — deactivate them instead.', 'Delete', () => run(ctx, 'settings_ajax.php', { action: 'delete_row', kind: meta.kind, id }, done))
}
