import { useState } from 'react'
import { BookOpen, FilePlus2, LoaderCircle, Check, Languages, Info, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { StickyFormShell } from '../../../shared/components/layout/StickyFormShell'
import { ListPagination } from '../../../shared/components/ListPagination'
import { inputClasses } from '../../../shared/components/forms/FormField'
import { ROUTES } from '../../../routes'
import { useCreateKnowledgeArticle, useKnowledgeArticles, useKnowledgeForm, type KnowledgeListQuery } from '../knowledgeBase.data'
import { LanguageSelect } from '../../../shared/components/forms/LanguageSelect'

export type KnowledgeBaseScreenKind = 'articles' | 'new'

// The List Of Articles and New Article screens of the Ticket menu, on knowledgemanagement/fapi list.php and card.php (see knowledgeBase.data.ts).
// Tags/Categories is the shared categories area (modules/tickets/KnowledgeBaseModule).
export function KnowledgeBaseScreen({ kind }: { kind: KnowledgeBaseScreenKind }) {
  // the form sits in the shared sticky shell (title bar on top, Cancel / Create in the footer) like the app's other create forms
  if (kind === 'new') return <NewArticleForm />
  const title = kind === 'articles' ? 'Articles' : 'New article'
  const Icon = kind === 'articles' ? BookOpen : FilePlus2
  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs text-text-faint">Ticket &rsaquo; Knowledge Base</p>
        <h2 className="flex items-center gap-2 text-xl font-bold text-text!">
          <Icon size={20} className="text-brand" /> {title}
        </h2>
      </div>
      <ArticlesList />
    </div>
  )
}

const NOTE_MODULE_OFF = 'The Knowledge Base module is not enabled on this server.'
const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback)

// The live list's columns (knowledgerecord_list.php, 17 Dec 2026) with the sort field list.php takes for each. Live shows no filter bar: its
// filter row is hidden by the classic theme on every list, so none is drawn here either.
const COLUMNS: Array<{ label: string; field: string }> = [
  { label: 'Ref.', field: 't.ref' },
  { label: 'Question', field: 't.question' },
  { label: 'Language', field: 't.lang' },
  { label: 'Modification Date', field: 't.tms' },
  { label: 'Status', field: 't.status' },
]

function ArticlesList() {
  const [q, setQ] = useState<KnowledgeListQuery>({ search: '', status: '', lang: '', sortField: 't.rowid', sortOrder: 'ASC', page: 1, limit: 50 })
  const { data, isLoading, isError, error } = useKnowledgeArticles(q)
  const sortBy = (field: string) => setQ((prev) => ({ ...prev, page: 1, sortField: field, sortOrder: prev.sortField === field && prev.sortOrder === 'ASC' ? 'DESC' : 'ASC' }))

  if (data && !data.moduleEnabled) return <Card className="!h-auto text-sm text-text-muted">{NOTE_MODULE_OFF}</Card>

  return (
    <>
      {isError && <Card className="!h-auto !bg-danger-bg border-danger/40 text-danger-fg text-sm font-medium">{errorText(error, "Couldn't load the articles.")}</Card>}

      <Card className="!h-auto !p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border bg-surface">
                {COLUMNS.map((c) => (
                  <th key={c.field} className="font-medium px-4 py-2.5">
                    <button type="button" onClick={() => sortBy(c.field)} className="uppercase tracking-wide hover:text-text">
                      {c.label}
                      {q.sortField === c.field ? (q.sortOrder === 'ASC' ? ' ▲' : ' ▼') : ''}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td colSpan={COLUMNS.length} className="px-4 py-4 text-text-faint italic">
                    Loading…
                  </td>
                </tr>
              )}
              {data && data.rows.length === 0 && (
                <tr>
                  <td colSpan={COLUMNS.length} className="px-4 py-4 text-text-faint">
                    No Record Found
                  </td>
                </tr>
              )}
              {data?.rows.map((r) => (
                <tr key={r.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-2.5 text-text!">{r.ref}</td>
                  <td className="px-4 py-2.5 text-text!">{r.question}</td>
                  <td className="px-4 py-2.5 text-text-muted">{r.langLabel}</td>
                  <td className="px-4 py-2.5 text-text-muted">{r.modifiedTs ? new Date(r.modifiedTs * 1000).toLocaleString('en-US') : ''}</td>
                  <td className="px-4 py-2.5 text-text-muted">{r.statusLabel}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      {(data?.total ?? 0) > q.limit && <ListPagination page={q.page} perPage={q.limit} total={data?.total ?? 0} onPageChange={(page) => setQ((prev) => ({ ...prev, page }))} />}
    </>
  )
}

const labelCls = 'mb-1 flex items-center gap-1 text-sm font-medium text-text'
const Req = () => <span className="text-danger">*</span>

// The live form (knowledgerecord_card.php?action=create, 17 Dec 2026): Question / Language / Suggested on ticket creation side by side,
// Solution under them, Create and Cancel. The ticket-group help is a tooltip there, not a line of text. The buttons sit in the shared
// sticky footer like the app's other create forms (Cancel left, Create right).
function NewArticleForm() {
  const { data: form, isLoading, isError, error } = useKnowledgeForm()
  const create = useCreateKnowledgeArticle()
  const [question, setQuestion] = useState('')
  const [lang, setLang] = useState('')
  const [group, setGroup] = useState('')
  const [answer, setAnswer] = useState('')
  const [tags, setTags] = useState<number[]>([])
  const [message, setMessage] = useState<string | null>(null)
  const [created, setCreated] = useState<string | null>(null)

  const ready = !!form && form.moduleEnabled && form.canCreate

  async function handleSubmit() {
    if (!question.trim()) return setMessage('Question is required.')
    if (!answer.trim()) return setMessage('Solution is required.')
    setMessage(null)
    try {
      const res = await create.mutateAsync({ question: question.trim(), lang, ticketGroup: group, answer, categories: tags })
      setCreated(res?.record?.ref ?? '')
      setQuestion('')
      setLang('')
      setGroup('')
      setAnswer('')
      setTags([])
    } catch (err) {
      setCreated(null)
      setMessage(errorText(err, 'Could not create the article.'))
    }
  }

  return (
    <StickyFormShell
      header={
        <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
          <FilePlus2 size={20} className="text-brand" /> New article
        </h2>
      }
      footerLeft={
        <Link to={ROUTES.ticketKnowledgeList} className="flex items-center gap-1.5 rounded-lg border border-border px-4 py-2 text-sm font-medium text-text hover:bg-surface-hover">
          <X size={14} /> Cancel
        </Link>
      }
      footerRight={
        ready ? (
          <button
            type="button"
            disabled={create.isPending}
            onClick={handleSubmit}
            className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60"
          >
            {create.isPending ? <LoaderCircle size={14} className="animate-spin" /> : <Check size={14} />} Create
          </button>
        ) : undefined
      }
    >
      {isLoading && <p className="text-sm text-text-faint italic">Loading…</p>}
      {!isLoading && (isError || !form) && <Card className="!h-auto !bg-danger-bg border-danger/40 text-danger-fg text-sm font-medium">{errorText(error, "Couldn't load the form.")}</Card>}
      {form && !form.moduleEnabled && <Card className="!h-auto text-sm text-text-muted">{NOTE_MODULE_OFF}</Card>}
      {form && form.moduleEnabled && !form.canCreate && <Card className="!h-auto text-sm text-text-muted">You do not have the right to create articles.</Card>}
      {ready && (
        <Card className="!h-auto">
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label htmlFor="kb-question" className={labelCls}>
                  Question
                  <Req />
                </label>
                <textarea id="kb-question" value={question} onChange={(e) => setQuestion(e.target.value)} rows={1} className={`${inputClasses} resize-y !min-h-[38px]`} />
              </div>
              <div>
                <span className={labelCls}>
                  Language <Languages size={14} className="text-text-muted" aria-hidden />
                </span>
                <LanguageSelect value={lang} onChange={setLang} first={{ value: '', label: 'Select a language' }} languages={form.languages} />
              </div>
              <div>
                <label htmlFor="kb-group" className={labelCls}>
                  Suggested on ticket creation
                  <span title="You can link the article to a ticket group (so the article will be highlighted on any tickets in this group)" className="cursor-help text-text-muted">
                    <Info size={13} aria-hidden />
                  </span>
                </label>
                <select id="kb-group" value={group} onChange={(e) => setGroup(e.target.value)} className={inputClasses}>
                  <option value=""></option>
                  {form.ticketGroups.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="kb-answer" className={labelCls}>
                Solution
                <Req />
              </label>
              <textarea id="kb-answer" value={answer} onChange={(e) => setAnswer(e.target.value)} rows={3} className={`${inputClasses} resize-y md:w-2/3`} />
            </div>
            {form.tagsAvailable && form.tags.length > 0 && (
              <fieldset className="space-y-1">
                <legend className="text-sm text-text">Tags/categories</legend>
                <div className="flex flex-wrap gap-3">
                  {form.tags.map((t) => (
                    <label key={t.id} className="flex items-center gap-1.5 text-sm text-text">
                      <input type="checkbox" checked={tags.includes(t.id)} onChange={(e) => setTags((prev) => (e.target.checked ? [...prev, t.id] : prev.filter((x) => x !== t.id)))} />
                      {t.label}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            {message && <p className="text-sm text-danger-fg">{message}</p>}
            {created !== null && (
              <p className="flex items-center gap-1.5 text-sm text-success">
                <Check size={14} /> Article created{created ? ` (${created})` : ''}.{' '}
                <Link to={ROUTES.ticketKnowledgeList} className="text-brand hover:underline">
                  List of articles
                </Link>
              </p>
            )}
          </div>
        </Card>
      )}
    </StickyFormShell>
  )
}
