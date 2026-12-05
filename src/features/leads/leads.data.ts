import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { leadsGet, leadsPost, leadsRows, readLeadsConfig, type LeadsFile, type Params } from './leadsService'
import type {
  Activity,
  ActivityMeta,
  ConvertMatch,
  Deal,
  DealRow,
  DealStage,
  GeneralSettings,
  KanbanColumn,
  Lead,
  LeadDicts,
  LeadRow,
  LeadStats,
  QueueAnswer,
  RowsAnswer,
  ScoringWeights,
  SettingsRow,
} from './leadsModels'

// Every Lead Management query lives under this key: one write (a status change, a new activity, a conversion) changes the lists, the boards,
// the dashboard, the queue and the calendar at once, so a write refreshes them all, as the classic page re-renders after each action.
export const LEADS_KEY = ['leads'] as const

export function invalidateLeads(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ queryKey: LEADS_KEY })
}

// ---- page settings (token, rights, currency) --------------------------------------------------------------------------------
export function useLeadsConfig() {
  return useQuery({ queryKey: [...LEADS_KEY, 'config'], queryFn: () => readLeadsConfig(), staleTime: Infinity })
}

// ---- dictionaries -----------------------------------------------------------------------------------------------------------
export function useLeadDicts() {
  return useQuery({
    queryKey: [...LEADS_KEY, 'dicts'],
    queryFn: ({ signal }) => leadsGet<LeadDicts>('leads_ajax.php', { action: 'dicts' }, signal),
    staleTime: 1000 * 60 * 5,
  })
}

export function useDealStages() {
  return useQuery({
    queryKey: [...LEADS_KEY, 'stages'],
    queryFn: ({ signal }) => leadsGet<{ stages: DealStage[] }>('deals_ajax.php', { action: 'stages' }, signal),
    staleTime: 1000 * 60 * 5,
    select: (d) => d.stages ?? [],
  })
}

export function useActivityMeta() {
  return useQuery({
    queryKey: [...LEADS_KEY, 'meta'],
    queryFn: ({ signal }) => leadsGet<ActivityMeta>('activities_ajax.php', { action: 'meta' }, signal),
    staleTime: 1000 * 60 * 5,
  })
}

export function useStates(countryId: string) {
  return useQuery({
    queryKey: [...LEADS_KEY, 'states', countryId],
    queryFn: ({ signal }) => leadsGet<{ states: Array<{ id: number; label: string }> }>('leads_ajax.php', { action: 'states', country_id: countryId }, signal),
    enabled: !!countryId,
    staleTime: 1000 * 60 * 30,
    select: (d) => d.states ?? [],
  })
}

// ---- dashboard --------------------------------------------------------------------------------------------------------------
export function useLeadStats() {
  return useQuery({
    queryKey: [...LEADS_KEY, 'stats'],
    queryFn: ({ signal }) => leadsGet<LeadStats>('leads_ajax.php', { action: 'stats' }, signal),
  })
}

// ---- lists and boards -------------------------------------------------------------------------------------------------------
export interface LeadListQuery {
  page: number
  per: number
  q: string
  converted: string
  status: string
  source: string
  assigned: string
  priority: string
  campaign: string
  team: string
  archived: string
  from: string
  to: string
  sort: string
  dir: 'asc' | 'desc'
}

export interface DealListQuery {
  page: number
  per: number
  q: string
  open: string
  stage: string
  assigned: string
  from: string
  to: string
  sort: string
  dir: 'asc' | 'desc'
}

// acws-list.js sends the date range as one "datefilter" value: "from - to", an open end filled with 2100-12-31 / 1900-01-01.
export function dateFilter(from: string, to: string): string {
  if (from && to) return `${from} - ${to}`
  if (from) return `${from} - 2100-12-31`
  if (to) return `1900-01-01 - ${to}`
  return ''
}

export function leadListParams(p: LeadListQuery): Params {
  const { from, to, ...rest } = p
  return { ...rest, datefilter: dateFilter(from, to) }
}

export function dealListParams(p: DealListQuery): Params {
  const { from, to, ...rest } = p
  return { ...rest, datefilter: dateFilter(from, to) }
}

export function useLeadList(p: LeadListQuery) {
  return useQuery({
    queryKey: [...LEADS_KEY, 'lead-rows', p],
    queryFn: ({ signal }) => leadsRows<RowsAnswer<LeadRow>>('leads_ajax.php', leadListParams(p), signal),
    placeholderData: keepPreviousData,
  })
}

export function useDealList(p: DealListQuery) {
  return useQuery({
    queryKey: [...LEADS_KEY, 'deal-rows', p],
    queryFn: ({ signal }) => leadsRows<RowsAnswer<DealRow>>('deals_ajax.php', dealListParams(p), signal),
    placeholderData: keepPreviousData,
  })
}

export function useKanban(file: 'leads_ajax.php' | 'deals_ajax.php') {
  return useQuery({
    queryKey: [...LEADS_KEY, 'kanban', file],
    queryFn: ({ signal }) => leadsGet<{ columns: KanbanColumn[]; total?: number; shown?: number; truncated?: boolean }>(file, { format: 'kanban' }, signal),
  })
}

// ---- records ----------------------------------------------------------------------------------------------------------------
export function useLead(id: number) {
  return useQuery({
    queryKey: [...LEADS_KEY, 'lead', id],
    queryFn: ({ signal }) => leadsGet<{ lead: Lead }>('leads_ajax.php', { action: 'get', id }, signal),
    enabled: id > 0,
    select: (d) => d.lead,
  })
}

export function useDeal(id: number) {
  return useQuery({
    queryKey: [...LEADS_KEY, 'deal', id],
    queryFn: ({ signal }) => leadsGet<{ deal: Deal; stages: DealStage[] }>('deals_ajax.php', { action: 'get', id }, signal),
    enabled: id > 0,
  })
}

export function useActivities(origin: 'lead' | 'deal', id: number) {
  return useQuery({
    queryKey: [...LEADS_KEY, 'activities', origin, id],
    queryFn: ({ signal }) => leadsGet<{ items: Activity[] }>('activities_ajax.php', { action: 'list', origin, id }, signal),
    enabled: id > 0,
    select: (d) => d.items ?? [],
  })
}

export function useActivityDetail(id: number, enabled: boolean) {
  return useQuery({
    queryKey: [...LEADS_KEY, 'activity', id],
    queryFn: ({ signal }) => leadsGet<{ activity: Activity }>('activities_ajax.php', { action: 'get', id }, signal),
    enabled: enabled && id > 0,
    select: (d) => d.activity,
  })
}

export function fetchLead(id: number) {
  return leadsGet<{ lead: Lead }>('leads_ajax.php', { action: 'get', id }).then((d) => d.lead)
}

export function fetchDeal(id: number) {
  return leadsGet<{ deal: Deal; stages: DealStage[] }>('deals_ajax.php', { action: 'get', id })
}

export function fetchActivity(id: number) {
  return leadsGet<{ activity: Activity }>('activities_ajax.php', { action: 'get', id }).then((d) => d.activity)
}

export function fetchConvertMatches(id: number): Promise<ConvertMatch[]> {
  return leadsGet<{ matches?: ConvertMatch[] }>('leads_ajax.php', { action: 'convert_check', id })
    .then((d) => d.matches ?? [])
    .catch(() => [])
}

// The calendar's "Lead" picker: the lead list's own row query (format=rows, sorted by date), 20 at a time.
export function searchLeads(q: string, signal?: AbortSignal) {
  return leadsRows<RowsAnswer<LeadRow>>('leads_ajax.php', { q, page: 1, per: 20, sort: 'date', dir: 'desc' }, signal).then((d) => d.rows ?? [])
}

// ---- activities queue + calendar ---------------------------------------------------------------------------------------------
export interface QueueFilter {
  scope: string
  kind: string
  owner: string
  q: string
}

export function useActivityQueue(f: QueueFilter) {
  return useQuery({
    queryKey: [...LEADS_KEY, 'queue', f],
    queryFn: ({ signal }) => leadsGet<QueueAnswer>('activities_ajax.php', { action: 'queue', ...f }, signal),
    placeholderData: keepPreviousData,
  })
}

export function useCalendar(from: string, to: string, owner: string, team: string) {
  return useQuery({
    queryKey: [...LEADS_KEY, 'calendar', from, to, owner, team],
    queryFn: ({ signal }) => leadsGet<{ events: Activity[] }>('activities_ajax.php', { action: 'calendar', from, to, owner, team }, signal),
    placeholderData: keepPreviousData,
    select: (d) => d.events ?? [],
  })
}

// ---- settings ---------------------------------------------------------------------------------------------------------------
export function useGeneralSettings() {
  return useQuery({
    queryKey: [...LEADS_KEY, 'settings', 'general'],
    queryFn: ({ signal }) => leadsGet<GeneralSettings>('settings_ajax.php', { action: 'general' }, signal),
  })
}

export function useSettingsDict(kind: string) {
  return useQuery({
    queryKey: [...LEADS_KEY, 'settings', 'dict', kind],
    queryFn: ({ signal }) => leadsGet<{ rows: SettingsRow[] }>('settings_ajax.php', { action: 'dict', kind }, signal),
    select: (d) => d.rows ?? [],
  })
}

export function useScoringWeights() {
  return useQuery({
    queryKey: [...LEADS_KEY, 'settings', 'weights'],
    queryFn: ({ signal }) => leadsGet<{ weights: ScoringWeights }>('settings_ajax.php', { action: 'weights' }, signal),
    select: (d) => d.weights ?? {},
  })
}

// ---- writes -----------------------------------------------------------------------------------------------------------------
// One mutation for every write: the endpoint file and the body (with its `action`) as the classic page sends them. On success everything
// under LEADS_KEY reloads.
export function useLeadsWrite() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ file, body }: { file: LeadsFile; body: Record<string, unknown> }) => leadsPost<Record<string, unknown> | null>(file, body),
    onSuccess: () => invalidateLeads(qc),
  })
}
