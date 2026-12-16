import { useState } from 'react'
import { BookOpen, FilePlus2, LoaderCircle, Search, Tags, Check } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { ListPagination } from '../../../shared/components/ListPagination'
import { Field, inputClasses } from '../../../shared/components/forms/FormField'
import { ROUTES } from '../../../routes'
import { useCreateKnowledgeArticle, useKnowledgeArticles, useKnowledgeForm, useKnowledgeTags, type KnowledgeListQuery } from '../knowledgeBase.data'

export type KnowledgeBaseScreenKind = 'articles' | 'new' | 'categories'

// The three Knowledge Base screens of the classic Ticket menu (List Of Articles, New Article, Tags/Categories), on knowledgemanagement/fapi list.php and card.php
// and on categories/fapi/list.php?type=knowledgemanagement (T-1, 5 Dec 2026; see knowledgeBase.data.ts).
export function KnowledgeBaseScreen({ kind }: { kind: KnowledgeBaseScreenKind }) {
  const title = kind === 'articles' ? 'Articles' : kind === 'new' ? 'New article' : 'Tags/Categories'
  const Icon = kind === 'articles' ? BookOpen : kind === 'new' ? FilePlus2 : Tags
  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs text-text-faint">Ticket &rsaquo; Knowledge Base</p>
        <h2 className="flex items-center gap-2 text-xl font-bold text-text!">
          <Icon size={20} className="text-brand" /> {title}
        </h2>
      </div>
      {kind === 'articles' && <ArticlesList />}
      {kind === 'new' && <NewArticleForm />}
      {kind === 'categories' && <TagsTree />}
    </div>
  )
}

const NOTE_MODULE_OFF = 'The Knowledge Base module is not enabled on this server.'
const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback)

// The sort fields the list endpoint accepts that the classic list shows as columns.
const COLUMNS: Array<{ label: string; field: string }> = [
  { label: 'Ref.', field: 't.ref' },
  { label: 'Question', field: 't.question' },
  { label: 'Language', field: 't.lang' },
  { label: 'Modification date', field: 't.tms' },
  { label: 'Status', field: 't.status' },
]
const PER_PAGE = [25, 50, 100, 200]

function ArticlesList() {
  const [q, setQ] = useState<KnowledgeListQuery>({ search: '', status: '', lang: '', sortField: 't.rowid', sortOrder: 'ASC', page: 1, limit: 50 })
  const [typed, setTyped] = useState('')
  const { data, isLoading, isError, error } = useKnowledgeArticles(q)
  const set = (patch: Partial<KnowledgeListQuery>) => setQ((prev) => ({ ...prev, page: 1, ...patch }))
  const sortBy = (field: string) => set({ sortField: field, sortOrder: q.sortField === field && q.sortOrder === 'ASC' ? 'DESC' : 'ASC' })

  if (data && !data.moduleEnabled) return <Card className="!h-auto text-sm text-text-muted">{NOTE_MODULE_OFF}</Card>

  return (
    <>
      <Card className="!h-auto !p-4">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            set({ search: typed.trim() })
          }}
        >
          <label className="flex flex-col gap-1 text-sm text-text">
            Search
            <span className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
              <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Ref, question or solution" className={`${inputClasses} pl-8 w-64`} />
            </span>
          </label>
          <label className="flex flex-col gap-1 text-sm text-text">
            Status
            <select value={q.status} onChange={(e) => set({ status: e.target.value })} className={inputClasses}>
              <option value="">All</option>
              {(data?.statusOptions ?? []).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm text-text">
            Language
            <select value={q.lang} onChange={(e) => set({ lang: e.target.value })} className={inputClasses}>
              <option value="">All</option>
              {(data?.languageOptions ?? []).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm text-text">
            Per page
            <select value={q.limit} onChange={(e) => set({ limit: Number(e.target.value) })} className={inputClasses}>
              {PER_PAGE.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover">
            Search
          </button>
        </form>
      </Card>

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
                  <td colSpan={COLUMNS.length} className="px-4 py-4 text-text-faint italic">
                    No articles found.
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
      <ListPagination page={q.page} perPage={q.limit} total={data?.total ?? 0} onPageChange={(page) => setQ((prev) => ({ ...prev, page }))} />
    </>
  )
}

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

  if (isLoading) return <p className="text-sm text-text-faint italic">Loading…</p>
  if (isError || !form) return <Card className="!h-auto !bg-danger-bg border-danger/40 text-danger-fg text-sm font-medium">{errorText(error, "Couldn't load the form.")}</Card>
  if (!form.moduleEnabled) return <Card className="!h-auto text-sm text-text-muted">{NOTE_MODULE_OFF}</Card>
  if (!form.canCreate) return <Card className="!h-auto text-sm text-text-muted">You do not have the right to create articles.</Card>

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
    <Card className="!h-auto">
      <div className="space-y-4 max-w-3xl">
        <Field label="Question" required>
          <input value={question} onChange={(e) => setQuestion(e.target.value)} className={inputClasses} />
        </Field>
        <Field label="Language">
          <select value={lang} onChange={(e) => setLang(e.target.value)} className={inputClasses}>
            <option value=""></option>
            {form.languages.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Suggested on ticket creation">
          <select value={group} onChange={(e) => setGroup(e.target.value)} className={inputClasses}>
            <option value=""></option>
            {form.ticketGroups.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <span className="text-xs text-text-faint">You can link the article to a ticket group (so the article will be highlighted on any tickets in this group)</span>
        </Field>
        <Field label="Solution" required>
          <textarea value={answer} onChange={(e) => setAnswer(e.target.value)} rows={8} className={inputClasses} />
        </Field>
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
        <div className="flex justify-end">
          <button type="button" disabled={create.isPending} onClick={handleSubmit} className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60">
            {create.isPending && <LoaderCircle size={14} className="animate-spin" />} Create
          </button>
        </div>
      </div>
    </Card>
  )
}

function TagsTree() {
  const { data, isLoading, isError, error } = useKnowledgeTags()
  return (
    <Card className="!h-auto !p-0 overflow-hidden">
      {isError && <p className="px-4 py-3 text-sm text-danger">{errorText(error, "Couldn't load the tags.")}</p>}
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border bg-surface">
            <th className="font-medium px-4 py-2.5">Tag/category</th>
            <th className="font-medium px-4 py-2.5">Parent tag/category</th>
          </tr>
        </thead>
        <tbody>
          {isLoading && (
            <tr>
              <td colSpan={2} className="px-4 py-4 text-text-faint italic">
                Loading…
              </td>
            </tr>
          )}
          {data && data.length === 0 && (
            <tr>
              <td colSpan={2} className="px-4 py-4 text-text-faint italic">
                No tags/categories found.
              </td>
            </tr>
          )}
          {data?.map((t) => (
            <tr key={t.id} className="border-b border-border last:border-0">
              <td className="px-4 py-2.5 text-text!" style={{ paddingLeft: 16 + t.level * 20 }}>
                {t.label}
              </td>
              <td className="px-4 py-2.5 text-text-muted">{t.parentLabel}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}
