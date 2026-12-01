import { fapiGet } from '../../../api/fapiEnvelope'
import type { EmailTemplateEdit } from './emailTemplatesParser'

// One email template for the pencil of Setup > Emails > Templates, from admin/fapi/mail_templates.php?id= (answers { template: { id, label, lang, type_template, private, fk_user,
// position, topic, joinfiles, content, ... } }). Compared on newecuenta on 30 Nov 2026 with the classic edit row (admin/mails_templates.php?action=edit) for templates 1-8 and 19, read
// through the page's own parser: label, type, private flag, position, subject, content and the attach flag are equal for all 9. Only the way an empty value is written differs, and the
// form's selects take the classic one: no language is "0" (the API says ""), no owner is "-1" (the API says 0), and an unchecked attach box is "" (the API says "0").
// The LIST of templates is not read from the endpoint yet: it answers 19 rows where the classic page lists 9 (the others belong to modules that are off) and its `enabled` is a PHP
// condition ("isModEnabled(\"adherent\")") instead of a result (AN-136).
export interface FapiMailTemplate {
  id: number
  label: string
  lang?: string | null
  type_template?: string | null
  private?: number | string | null
  fk_user?: number | string | null
  position?: number | string | null
  topic?: string | null
  joinfiles?: number | string | null
  content?: string | null
}

export function emailTemplateFromFapi(t: FapiMailTemplate, rowId: string): EmailTemplateEdit {
  return {
    rowId,
    label: t.label ?? '',
    language: t.lang ? t.lang : '0',
    type: t.type_template ?? '',
    owner: Number(t.fk_user) > 0 ? String(t.fk_user) : '-1',
    isPrivate: String(t.private ?? 0),
    position: t.position == null ? '' : String(t.position),
    subject: t.topic ?? '',
    attachFiles: String(t.joinfiles ?? '') === '1' ? '1' : '',
    content: t.content ?? '',
  }
}

export async function loadEmailTemplateForEdit(rowId: string): Promise<EmailTemplateEdit> {
  const d = await fapiGet<{ template?: FapiMailTemplate }>('/admin/fapi/mail_templates.php', { id: Number(rowId) })
  if (!d.template) throw new Error('This email template could not be read for editing.')
  return emailTemplateFromFapi(d.template, rowId)
}
