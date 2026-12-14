import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'

// The Knowledge Base of the Ticket menu on knowledgemanagement/fapi (T-1, API #542 / #543, 5 Dec 2026): list.php replaces knowledgerecord_list.php, card.php
// replaces knowledgerecord_card.php (the New article form and the create / update / delete), and the tags are categories/fapi/list.php?type=knowledgemanagement
// (llx_categorie type 13). newecuenta has 0 articles and 0 tags (7 Dec 2026), so the rows below are mapped from the document's own whtest capture.
const LIST = '/knowledgemanagement/fapi/list.php'
const CARD = '/knowledgemanagement/fapi/card.php'

export interface KnowledgeOption {
  value: string
  label: string
}
export interface KnowledgeTagOption {
  id: number
  label: string
}

export interface KnowledgeArticle {
  id: number
  ref: string
  question: string
  langLabel: string
  // epoch seconds of the last change: shown in the viewer's time zone, like the classic list
  modifiedTs: number
  statusLabel: string
  statusBadge: string
}

export interface KnowledgeListQuery {
  search: string
  status: string
  lang: string
  sortField: string
  sortOrder: 'ASC' | 'DESC'
  page: number
  limit: number
}

interface FapiArticleRow {
  id: number
  ref: string
  question?: string
  question_first_line?: string
  lang_label?: string
  tms_ts?: number
  status_label?: string
  status_badge?: string
}
interface FapiOptions {
  status?: Array<{ value: number | string; label: string }>
  languages?: Array<{ value: string; label: string }>
  ticket_groups?: Array<{ id: number; code?: string; label: string }>
  tags?: Array<{ id: number; label: string; fulllabel?: string }>
}
interface FapiList {
  module_enabled?: boolean
  items?: FapiArticleRow[]
  options?: FapiOptions
  pagination?: { page: number; limit: number; total: number; pages: number }
}

export interface KnowledgeList {
  moduleEnabled: boolean
  rows: KnowledgeArticle[]
  statusOptions: KnowledgeOption[]
  languageOptions: KnowledgeOption[]
  total: number
}

export const mapKnowledgeArticle = (r: FapiArticleRow): KnowledgeArticle => ({
  id: r.id,
  ref: r.ref,
  question: r.question_first_line ?? r.question ?? '',
  langLabel: r.lang_label ?? '',
  modifiedTs: Number(r.tms_ts) || 0,
  statusLabel: r.status_label ?? '',
  statusBadge: r.status_badge ?? '',
})

const toOptions = (list: Array<{ value: number | string; label: string }> | undefined): KnowledgeOption[] => (list ?? []).map((o) => ({ value: String(o.value), label: o.label }))

export function useKnowledgeArticles(q: KnowledgeListQuery) {
  return useQuery({
    queryKey: ['knowledge', 'articles', q],
    queryFn: async ({ signal }): Promise<KnowledgeList> => {
      const d = await fapiGet<FapiList>(
        LIST,
        {
          search_all: q.search || undefined,
          // search_status=-1 and search_lang=0 both mean "all" in the API; they are simply left out
          search_status: q.status || undefined,
          search_lang: q.lang || undefined,
          sortfield: q.sortField,
          sortorder: q.sortOrder,
          page: q.page,
          limit: q.limit,
        },
        signal,
      )
      return {
        moduleEnabled: d.module_enabled !== false,
        rows: (d.items ?? []).map(mapKnowledgeArticle),
        statusOptions: toOptions(d.options?.status),
        languageOptions: toOptions(d.options?.languages),
        total: Number(d.pagination?.total) || 0,
      }
    },
    placeholderData: keepPreviousData,
    staleTime: 1000 * 30,
  })
}

// ---- New article form: card.php (GET without id = the form; POST action=create) ------------------------------------------------------------

export interface KnowledgeForm {
  moduleEnabled: boolean
  canCreate: boolean
  languages: KnowledgeOption[]
  ticketGroups: KnowledgeOption[]
  tags: KnowledgeTagOption[]
  tagsAvailable: boolean
}
interface FapiForm {
  module_enabled?: boolean
  can_create?: boolean
  tags_available?: boolean
  options?: FapiOptions
}

export function useKnowledgeForm() {
  return useQuery({
    queryKey: ['knowledge', 'form'],
    queryFn: async ({ signal }): Promise<KnowledgeForm> => {
      const d = await fapiGet<FapiForm>(CARD, undefined, signal)
      return {
        moduleEnabled: d.module_enabled !== false,
        canCreate: d.can_create !== false,
        languages: toOptions(d.options?.languages),
        ticketGroups: (d.options?.ticket_groups ?? []).map((g) => ({ value: String(g.id), label: g.label })),
        tags: (d.options?.tags ?? []).filter((t) => t.id > 0).map((t) => ({ id: t.id, label: t.fulllabel ?? t.label })),
        tagsAvailable: d.tags_available !== false,
      }
    },
    staleTime: 1000 * 60,
  })
}

export interface NewKnowledgeArticle {
  question: string
  lang: string
  ticketGroup: string
  answer: string
  categories: number[]
}

export function useCreateKnowledgeArticle() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: NewKnowledgeArticle) =>
      fapiPost<{ record?: { id: number; ref: string } }>(CARD, {
        action: 'create',
        question: input.question,
        ...(input.lang ? { lang: input.lang } : {}),
        ...(input.ticketGroup ? { fk_c_ticket_category: Number(input.ticketGroup) } : {}),
        answer: input.answer,
        ...(input.categories.length ? { categories: input.categories } : {}),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['knowledge'] }),
  })
}

// ---- Tags/Categories: categories/fapi/list.php?type=knowledgemanagement (the tree of tags) -----------------------------------------------

export interface KnowledgeTagRow {
  id: number
  label: string
  parentLabel: string
  level: number
}
interface FapiTagNode {
  id: number
  label: string
  children?: FapiTagNode[]
}

export function flattenKnowledgeTags(tree: FapiTagNode[]): KnowledgeTagRow[] {
  const rows: KnowledgeTagRow[] = []
  const visit = (nodes: FapiTagNode[], parent: string, level: number) => {
    for (const n of nodes) {
      rows.push({ id: n.id, label: n.label, parentLabel: parent, level })
      visit(n.children ?? [], n.label, level + 1)
    }
  }
  visit(tree, '', 0)
  return rows
}

export function useKnowledgeTags() {
  return useQuery({
    queryKey: ['knowledge', 'tags'],
    queryFn: async ({ signal }) => flattenKnowledgeTags((await fapiGet<{ tree?: FapiTagNode[] }>('/categories/fapi/list.php', { type: 'knowledgemanagement' }, signal)).tree ?? []),
    staleTime: 1000 * 30,
  })
}
