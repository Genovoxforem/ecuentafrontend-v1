import { fapiGet, fapiPost } from '../../../api/fapiEnvelope'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { loadMailSettings, mailChanges, type MailPageKey, type MailSettingsForm } from './mailSettings.data'
import { saveStoredSettings } from '../storedSettings.data'
import type { EmailTemplateEdit, EmailTemplateOption, EmailTemplateRow, EmailTemplatesPage } from './emailTemplatesParser'
import { loadEmailTemplateForEdit } from './emailTemplates.data'
import type { SenderProfileForm, SenderProfileRow } from './senderProfilesParser'

// Setup > Emails, all on key-authenticated fapi (3 Dec 2026); the classic admin/mails*.php pages are no longer read or posted to.
//   Outgoing emails: the MAIN_MAIL_* constants (core/fapi/constants.php, saved with admin/fapi/const_save.php, mailSettings.data.ts);
//                    "Test server connectivity" = admin/fapi/mail_test.php (API #468).
//   Templates:       admin/fapi/mail_templates.php, GET with the classic filters (newecuenta: 3 rows = the classic page), POST action=add|update|delete|toggle.
//   Sender profiles: admin/fapi/email_senderprofiles.php, GET with the classic list query (1 profile = the classic page), POST action=add|update|delete.
// The bodies of the template and sender-profile writes use the field names of the GET rows (label, lang, type_template, fk_user, private, position, topic,
// joinfiles, content / label, email, signature, private_user_id, position, active): the backend note names the actions but not the body, and the writes
// have not been run on live (they change the live configuration). Every write is confirmed by reading the list again.

const KEY = ['settings', 'emails'] as const

// ---------------------------------------------------------------- Outgoing emails

export const MAIL_PAGES = {
  outgoing: { path: '/admin/mails.php' },
  ticket: { path: '/admin/mails_ticket.php' },
} as const
export type { MailPageKey }

export function useMailSettings(page: MailPageKey) {
  return useQuery({ queryKey: [...KEY, 'mail', page], queryFn: (): Promise<MailSettingsForm> => loadMailSettings(page), staleTime: 1000 * 30, retry: false })
}

// "Save": only the constants that changed are written.
export function useSaveMailSettings(page: MailPageKey) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (values: Record<string, string>) => {
      const form = await loadMailSettings(page)
      await saveStoredSettings(mailChanges(form, values))
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: [...KEY, 'mail', page] }),
  })
}

interface FapiMailTest {
  ok: boolean
  tested: boolean
  message: string
  error: string
  offered: boolean
  offered_reason: string
}

// "Test server connectivity": opens a connection to the configured SMTP host and port, sends no mail. When the sending method has no such test
// (PHP mail, as on newecuenta) the endpoint says why (offered false), as the classic tooltip does.
export function useTestMailConnection() {
  return useMutation({
    mutationFn: async (): Promise<string> => {
      const d = await fapiGet<FapiMailTest>('/admin/fapi/mail_test.php')
      if (!d.offered) throw new Error(d.offered_reason || d.message || 'The connectivity test is not available for this sending method.')
      if (!d.ok) throw new Error(d.error || d.message || 'The server did not answer.')
      return d.message
    },
  })
}

// ---------------------------------------------------------------- Email templates

const TEMPLATES = '/admin/fapi/mail_templates.php'

interface FapiTemplateRow {
  id: number
  label: string
  lang: string
  lang_label?: string
  type_template: string
  type_template_label?: string
  owner_name?: string
  private: number
  private_label?: string
  position: number | null
  topic: string
  joinfiles: number
  active: number
}

interface FapiTemplates {
  items: FapiTemplateRow[]
  pagination?: { pages?: number }
  multilang: boolean
  options: {
    type_template: EmailTemplateOption[]
    languages: EmailTemplateOption[]
    users: EmailTemplateOption[]
    private: EmailTemplateOption[]
  }
}

// Some labels arrive HTML-escaped (newecuenta, 12 Dec 2026: "Norwegian (Bokm&aring;l)"), which the classic select shows decoded.
const decodeLabel = (label: string) => (label.includes('&') ? (new DOMParser().parseFromString(label, 'text/html').documentElement.textContent ?? label) : label)
const opt = (list: Array<{ value: string | number; label: string }> | undefined): EmailTemplateOption[] => (list ?? []).map((o) => ({ value: String(o.value), label: decodeLabel(o.label) }))

export async function fetchTemplates(): Promise<EmailTemplatesPage> {
  const first = await fapiGet<FapiTemplates>(TEMPLATES, { page: 1, limit: 200 })
  const items = [...first.items]
  for (let page = 2; page <= Math.min(Number(first.pagination?.pages ?? 1) || 1, 20); page++) items.push(...(await fapiGet<FapiTemplates>(TEMPLATES, { page, limit: 200 })).items)
  const rows: EmailTemplateRow[] = items.map((t) => ({
    rowId: String(t.id),
    label: t.label,
    language: t.lang_label || t.lang || '',
    type: t.type_template_label || t.type_template || '',
    owner: t.owner_name ?? '',
    isPrivate: t.private_label ?? (t.private ? 'Yes' : ''),
    position: t.position === null || t.position === undefined ? '' : String(t.position),
    subject: t.topic ?? '',
    // the classic list leaves the cell empty when no file is attached (it prints 1 only)
    attachFiles: t.joinfiles ? '1' : '',
    active: Number(t.active) === 1,
  }))
  const o = first.options
  return {
    token: '',
    rows,
    typeOptions: opt(o.type_template),
    // "no owner" and "no language" are the values the edit form uses for an empty field (emailTemplates.data.ts)
    ownerOptions: [{ value: '-1', label: '' }, ...opt(o.users)],
    privateOptions: opt(o.private),
    languageOptions: first.multilang ? opt(o.languages).map((l) => (l.value === '' ? { value: '0', label: '' } : l)) : null,
    // the classic add form starts with Attach File = 1
    attachDefault: '1',
  }
}

export function useEmailTemplates() {
  return useQuery({ queryKey: [...KEY, 'templates'], queryFn: fetchTemplates, staleTime: 1000 * 30 })
}

// The full row (with its content, which the list does not carry) for the pencil: admin/fapi/mail_templates.php?id= (emailTemplates.data.ts).
export function useEmailTemplateForEdit(rowId: string | null) {
  return useQuery({
    queryKey: [...KEY, 'templates', 'edit', rowId],
    queryFn: (): Promise<EmailTemplateEdit> => loadEmailTemplateForEdit(rowId ?? ''),
    enabled: rowId !== null,
    staleTime: 0,
    gcTime: 0,
  })
}

export interface EmailTemplateInput {
  label: string
  language: string
  type: string
  owner: string
  isPrivate: string
  position: string
  subject: string
  attachFiles: string
  content: string
}

const sendTemplate = (action: string, body: Record<string, unknown>) => fapiPost<{ id?: number }>(TEMPLATES, { action, ...body }, { action })

// The form's empty values ("0" language, "-1" owner) are sent as empty.
const templateBody = (input: EmailTemplateInput) => ({
  label: input.label.trim(),
  lang: input.language === '0' ? '' : input.language,
  type_template: input.type,
  fk_user: input.owner === '-1' || input.owner === '' ? null : Number(input.owner),
  private: Number(input.isPrivate) || 0,
  position: input.position === '' ? null : Number(input.position),
  topic: input.subject,
  joinfiles: input.attachFiles === '1' ? 1 : 0,
  content: input.content,
})

export function useAddEmailTemplate() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: EmailTemplateInput) => {
      const before = await fetchTemplates()
      await sendTemplate('add', templateBody(input))
      const known = new Set(before.rows.map((r) => r.rowId))
      if (!(await fetchTemplates()).rows.some((r) => !known.has(r.rowId) && r.label === input.label.trim())) throw new Error('The backend did not add this template.')
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: [...KEY, 'templates'] }),
  })
}

export function useUpdateEmailTemplate() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ rowId, ...input }: EmailTemplateInput & { rowId: string }) => {
      await sendTemplate('update', { id: Number(rowId), ...templateBody(input) })
      const saved = (await fetchTemplates()).rows.find((r) => r.rowId === rowId)
      if (!saved || saved.label !== input.label.trim() || saved.subject !== input.subject.trim()) throw new Error('The backend did not save this template.')
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: [...KEY, 'templates'] }),
  })
}

export function useToggleEmailTemplate() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ rowId, enable }: { rowId: string; enable: boolean }) => {
      await sendTemplate('toggle', { id: Number(rowId), active: enable ? 1 : 0 })
      if ((await fetchTemplates()).rows.find((r) => r.rowId === rowId)?.active !== enable) throw new Error('The backend did not change this template.')
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: [...KEY, 'templates'] }),
  })
}

export function useDeleteEmailTemplate() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (rowId: string) => {
      await sendTemplate('delete', { id: Number(rowId) })
      if ((await fetchTemplates()).rows.some((r) => r.rowId === rowId)) throw new Error('The backend did not delete this template.')
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: [...KEY, 'templates'] }),
  })
}

// ---------------------------------------------------------------- Sender profiles

const PROFILES = '/admin/fapi/email_senderprofiles.php'

interface FapiProfile {
  id: number
  entity?: number
  entity_label?: string
  label: string
  email: string
  signature?: string
  private_user_id?: number | null
  private_user_name?: string
  position: number | null
  active: number
  date_creation?: string
  tms?: string
}

interface FapiProfiles {
  items: FapiProfile[]
  pagination?: { pages?: number }
  activeOptions: Array<{ value: string; label: string }>
  userOptions: Array<{ value: string; label: string }>
}

async function loadProfiles(): Promise<FapiProfiles> {
  const first = await fapiGet<FapiProfiles>(PROFILES, { page: 1, limit: 100 })
  for (let page = 2; page <= Math.min(Number(first.pagination?.pages ?? 1) || 1, 50); page++) first.items.push(...(await fapiGet<FapiProfiles>(PROFILES, { page, limit: 100 })).items)
  return first
}

const fetchProfiles = async (): Promise<{ token: string; rows: SenderProfileRow[] }> => ({
  token: '',
  rows: (await loadProfiles()).items.map((r) => ({
    id: String(r.id),
    environment: r.entity_label ?? (r.entity != null ? String(r.entity) : ''),
    label: r.label ?? '',
    email: r.email ?? '',
    user: r.private_user_name ?? '',
    position: r.position == null ? '' : String(r.position),
    creationDate: r.date_creation ?? '',
    modificationDate: r.tms ?? '',
    active: Number(r.active) === 1,
  })),
})

export function useSenderProfiles() {
  return useQuery({ queryKey: [...KEY, 'profiles'], queryFn: fetchProfiles, staleTime: 1000 * 30 })
}

// `null` = closed, `'new'` = the create form, otherwise the id of the profile to edit: the values and the choices come from the list endpoint.
export function useSenderProfileForm(target: string | null) {
  return useQuery({
    queryKey: [...KEY, 'profiles', 'form', target],
    queryFn: async (): Promise<SenderProfileForm> => {
      const d = await loadProfiles()
      const row = target && target !== 'new' ? d.items.find((r) => String(r.id) === target) : undefined
      if (target && target !== 'new' && !row) throw new Error('This sender profile was not found.')
      return {
        token: '',
        label: row?.label ?? '',
        email: row?.email ?? '',
        signature: row?.signature ?? '',
        user: row?.private_user_id ? String(row.private_user_id) : '',
        position: row?.position == null ? '' : String(row.position),
        active: row ? String(row.active) : '1',
        userOptions: d.userOptions,
        activeOptions: d.activeOptions,
      }
    },
    enabled: target !== null,
    staleTime: 0,
    gcTime: 0,
  })
}

export interface SenderProfileInput {
  label: string
  email: string
  signature: string
  user: string
  position: string
  active: string
}

const sendProfile = (action: string, body: Record<string, unknown>) => fapiPost<{ id?: number }>(PROFILES, { action, ...body }, { action })

export function useSaveSenderProfile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...input }: SenderProfileInput & { id: string | null }) => {
      const before = await fetchProfiles()
      const body = {
        label: input.label.trim(),
        email: input.email.trim(),
        signature: input.signature,
        private_user_id: input.user ? Number(input.user) : null,
        position: input.position === '' ? null : Number(input.position),
        active: Number(input.active) || 0,
      }
      await sendProfile(id ? 'update' : 'add', id ? { id: Number(id), ...body } : body)
      const known = new Set(before.rows.map((r) => r.id))
      const after = (await fetchProfiles()).rows
      const saved = id ? after.find((r) => r.id === id && r.label === input.label.trim()) : after.find((r) => !known.has(r.id) && r.label === input.label.trim())
      if (!saved) throw new Error('The backend did not save this sender profile.')
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: [...KEY, 'profiles'] }),
  })
}

export function useDeleteSenderProfile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      await sendProfile('delete', { id: Number(id) })
      if ((await fetchProfiles()).rows.some((r) => r.id === id)) throw new Error('The backend did not delete this sender profile.')
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: [...KEY, 'profiles'] }),
  })
}
