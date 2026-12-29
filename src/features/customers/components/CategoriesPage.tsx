import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ChevronDown, ChevronRight, Folder, FolderOpen, Link2, MousePointerClick, Network, Plus, Search, Tags, Workflow, X } from 'lucide-react'
import { Card, TodayStatCard } from '../../../shared/components/dashboard/DashboardKit'
import { InBanner } from '../../../shared/components/layout/bannerSlot'
import { colorOf, useCategories, useCreateCategory, useUpdateCategory, type CategoryRow, type CategoryType } from '../categories.queries'
import { CategoryDetail, Dot } from './CategoryDetail'
import { TagFormModal, type TagFormValues } from './TagFormModal'

const iconBtn = 'flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-input-border bg-input-bg text-text hover:bg-surface-hover'

// What the tagged records are called in the cards and the empty states.
const ITEM_NOUN: Record<CategoryType, string> = { 0: 'Products', 1: 'Vendors', 2: 'Customers', 3: 'Members', 4: 'Contacts', 5: 'Bank accounts', 6: 'Projects', 7: 'Users', 10: 'Actioncomms', 13: 'Knowledgemanagements' }

// The classic tags/categories page (see categories.queries.ts): four summary cards, the tag tree on the left and the
// picked tag on the right (see CategoryDetail). Shared between Product/Service (type=0), Vendor (1), Customer (2) and
// Contact (4) Tags/Categories — the same UI over the same table, filtered by category type. Product tags are edited
// on their own page ("Open"); the other types are edited in place through categories/fapi.
export function CategoriesPage({ type, title }: { type: CategoryType; title: string }) {
  const { data, isLoading, isError, error: queryError } = useCategories(type)
  const createCategory = useCreateCategory(type)
  const updateCategory = useUpdateCategory(type)
  const noun = ITEM_NOUN[type].toLowerCase()

  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState(0)
  const [expanded, setExpanded] = useState<Set<number>>(new Set())
  const [editing, setEditing] = useState<CategoryRow | null>(null)
  // The parent the "new tag" dialog opens with; null = the dialog is closed.
  const [newUnder, setNewUnder] = useState<number | null>(null)
  const [error, setError] = useState('')

  const rows = useMemo(() => data?.items ?? [], [data])
  const byId = useMemo(() => new Map(rows.map((c) => [c.id, c])), [rows])
  const children = useMemo(() => {
    const map = new Map<number, CategoryRow[]>()
    for (const c of rows) {
      // A tag whose parent is missing hangs under the root, as on the classic page.
      const parent = c.parentId && byId.has(c.parentId) ? c.parentId : 0
      map.set(parent, [...(map.get(parent) ?? []), c])
    }
    for (const list of map.values()) list.sort((a, b) => a.label.localeCompare(b.label))
    return map
  }, [rows, byId])
  const kidsOf = (id: number) => children.get(id) ?? []
  const descendantsOf = (id: number): CategoryRow[] => kidsOf(id).flatMap((k) => [k, ...descendantsOf(k.id)])
  const ancestorsOf = (id: number) => {
    const out: CategoryRow[] = []
    let c = byId.get(id)
    while (c?.parentId && byId.has(c.parentId) && out.length < 50) {
      c = byId.get(c.parentId)!
      out.unshift(c)
    }
    return out
  }

  // ?edit=<id>: arrived from a tag card's Modify button, so open that tag's dialog once.
  const [urlParams, setUrlParams] = useSearchParams()
  const editParam = Number(urlParams.get('edit')) || 0
  const [handledEdit, setHandledEdit] = useState(0)
  const editTarget = type === 0 && editParam && editParam !== handledEdit ? byId.get(editParam) : undefined
  if (editTarget) {
    setHandledEdit(editParam)
    setUrlParams({}, { replace: true })
    setNewUnder(null)
    setError('')
    setEditing(editTarget)
  }

  // ?action=create: arrived from a "New tag/category" link (the classic categories/card.php?action=create&type=N), so open the new-tag dialog once.
  const wantsCreate = urlParams.get('action') === 'create'
  if (wantsCreate && newUnder === null && !editing) {
    setUrlParams({}, { replace: true })
    setError('')
    setNewUnder(0)
  }

  // A tag cannot move under itself or under one of its own sub-tags.
  const editParentOptions = editing ? rows.filter((c) => c.id !== editing.id && !descendantsOf(editing.id).some((d) => d.id === c.id)) : rows

  function select(id: number) {
    setSelected(id)
    setSearch('')
    if (id) setExpanded((prev) => new Set([...prev, ...ancestorsOf(id).map((a) => a.id)]))
  }

  function toggle(id: number) {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const openNew = (parentId: number) => {
    setEditing(null)
    setError('')
    setNewUnder(parentId)
  }
  const failed = (err: unknown) => setError(err instanceof Error ? err.message : 'Could not save this tag — please try again.')

  function handleUpdate(v: TagFormValues) {
    if (!editing) return
    setError('')
    updateCategory.mutate(
      { id: editing.id, label: v.label, description: v.description, color: v.color, parentId: v.parentId, previousParentId: editing.parentId || 0, visible: v.visible },
      { onSuccess: () => setEditing(null), onError: failed },
    )
  }

  function handleSave(v: TagFormValues) {
    setError('')
    createCategory.mutate({ label: v.label, description: v.description, color: v.color, parentId: v.parentId, visible: v.visible }, { onSuccess: () => setNewUnder(null), onError: failed })
  }

  function renderNode(c: CategoryRow) {
    const kids = kidsOf(c.id)
    const open = expanded.has(c.id)
    const active = selected === c.id
    const total = c.itemCount + descendantsOf(c.id).reduce((sum, d) => sum + d.itemCount, 0)
    return (
      <li key={c.id}>
        <div className={`flex items-center gap-2 rounded-md px-2 py-1 ${active ? 'bg-brand/15' : 'hover:bg-surface-hover'}`}>
          {kids.length ? (
            <button type="button" onClick={() => toggle(c.id)} aria-label={`${open ? 'Collapse' : 'Expand'} ${c.label}`} className="flex w-4 shrink-0 justify-center !p-0 !min-h-0 text-text-muted">
              {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
          ) : (
            <span className="w-4 shrink-0" />
          )}
          <button type="button" onClick={() => select(c.id)} aria-current={active} title={c.description ?? c.label} className="flex min-w-0 flex-1 items-center gap-2 !p-0 !min-h-0 text-left text-sm">
            <Dot color={colorOf(c)} />
            <span className={`truncate ${active ? 'font-semibold text-brand' : 'text-text!'}`}>{c.label}</span>
            <span className="ml-auto flex shrink-0 items-center gap-1">
              {kids.length > 0 && (
                <span title={`${kids.length} sub-categories`} className="inline-flex items-center gap-1 rounded bg-surface-hover px-1.5 text-xs text-text-muted">
                  <Network size={10} /> {kids.length}
                </span>
              )}
              <span title={`${c.itemCount} linked${kids.length ? ` (${total} incl. sub-categories)` : ''}`} className="rounded bg-brand px-1.5 text-xs font-bold text-white">
                {c.itemCount}
              </span>
            </span>
          </button>
        </div>
        {kids.length > 0 && open && <ul className="ml-4 border-l-2 border-border pl-2">{kids.map(renderNode)}</ul>}
      </li>
    )
  }

  const needle = search.trim().toLowerCase()
  const matches = needle ? rows.filter((c) => c.label.toLowerCase().includes(needle)) : []
  const stats = data?.stats
  const current = byId.get(selected)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
          <Tags size={20} className="text-brand" /> {title}
        </h2>
        <InBanner>
          <button type="button" onClick={() => openNew(selected)} className="flex items-center justify-center h-9 px-3 rounded-lg bg-brand text-white hover:bg-brand-hover">
            <Plus size={16} />
            <span className="ml-1.5 text-sm font-medium">New tag/category</span>
          </button>
        </InBanner>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <TodayStatCard label="Tags/categories" value={stats ? String(stats.total) : '—'} caption="Tags/categories" icon={Tags} color="blue" />
        <TodayStatCard label="Parent tag/category" value={stats ? String(stats.roots) : '—'} caption="Parent tag/category" icon={Network} color="violet" />
        <TodayStatCard label="Linked items" value={stats ? String(stats.linked) : '—'} caption={`Tag/category / ${ITEM_NOUN[type]}`} icon={Link2} color="cyan" />
        <TodayStatCard label="Sub-categories" value={stats ? String(stats.total - stats.roots) : '—'} caption={`${stats ? stats.createdThisMonth : '—'} Created this month`} icon={Workflow} color="green" />
      </div>

      {newUnder !== null && (
        <TagFormModal mode="create" initial={{ parentId: newUnder }} parents={rows} pending={createCategory.isPending} error={error} onSubmit={handleSave} onClose={() => setNewUnder(null)} />
      )}
      {editing && (
        <TagFormModal
          key={editing.id}
          mode="edit"
          initial={{ label: editing.label, description: editing.description ?? '', color: editing.color ? colorOf(editing) : undefined, parentId: editing.parentId || 0, visible: editing.visible }}
          parents={editParentOptions}
          pending={updateCategory.isPending}
          error={error}
          onSubmit={handleUpdate}
          onClose={() => setEditing(null)}
        />
      )}

      <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-3">
        <Card className="!h-auto !p-0 overflow-hidden">
          <div className="flex items-center gap-2 border-b border-border px-3 py-2">
            <h3 className="mr-auto flex items-center gap-1.5 truncate text-sm font-semibold text-text!">
              <Network size={14} /> Tags/categories
            </h3>
            <button type="button" className={iconBtn} title="Expand all" aria-label="Expand all" onClick={() => setExpanded(new Set(rows.filter((c) => kidsOf(c.id).length > 0).map((c) => c.id)))}>
              <FolderOpen size={14} />
            </button>
            <button type="button" className={iconBtn} title="Undo expand" aria-label="Undo expand" onClick={() => setExpanded(new Set(ancestorsOf(selected).map((a) => a.id)))}>
              <Folder size={14} />
            </button>
          </div>
          <div className="border-b border-border p-2">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Tags/categories"
                aria-label="Search"
                className="h-9 w-full rounded-md border border-input-border bg-input-bg !pl-9 pr-8 text-sm text-text outline-none focus:ring-2 focus:ring-brand/30"
              />
              {search && (
                <button type="button" onClick={() => setSearch('')} aria-label="Reset" className="absolute right-2 top-1/2 -translate-y-1/2 !p-0 !min-h-0 text-text-faint hover:text-text">
                  <X size={14} />
                </button>
              )}
            </div>
          </div>
          <div className="max-h-[65vh] overflow-y-auto p-1">
            {isLoading ? (
              <p className="p-3 text-sm italic text-text-faint">Loading…</p>
            ) : isError ? (
              <p className="p-3 text-sm text-danger">{queryError instanceof Error ? queryError.message : 'Could not load tags/categories.'}</p>
            ) : needle ? (
              <>
                <p className="border-b border-border px-3 py-1.5 text-xs font-semibold uppercase text-text-muted">Categories ({matches.length})</p>
                <ul className="divide-y divide-border">
                  {!matches.length && <li className="px-3 py-2 text-sm text-text-faint">No match</li>}
                  {matches.map((c) => (
                    <li key={c.id}>
                      <button type="button" onClick={() => select(c.id)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-surface-hover">
                        <Dot color={colorOf(c)} />
                        <span className="min-w-0">
                          <span className="block truncate text-text!">{c.label}</span>
                          <span className="block truncate text-xs text-text-muted">{ancestorsOf(c.id).map((a) => a.label).join(' › ')}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            ) : rows.length === 0 ? (
              <div className="flex flex-col items-center gap-3 px-3 py-4 text-center">
                <p className="flex items-center gap-2 text-sm text-text-muted">
                  <Tags size={20} /> No tag/category of this type created
                </p>
                <button type="button" onClick={() => openNew(0)} className="inline-flex items-center gap-1.5 rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover">
                  <Plus size={14} /> New category
                </button>
              </div>
            ) : (
              <ul>{kidsOf(0).map(renderNode)}</ul>
            )}
          </div>
        </Card>

        <div className="lg:col-span-2" aria-live="polite">
          {current ? (
            <CategoryDetail
              key={current.id}
              type={type}
              noun={noun}
              row={current}
              ancestors={ancestorsOf(current.id)}
              subs={kidsOf(current.id)}
              descendants={descendantsOf(current.id).length}
              totalLinked={current.itemCount + descendantsOf(current.id).reduce((sum, d) => sum + d.itemCount, 0)}
              childCount={(id) => kidsOf(id).length}
              onSelect={select}
              onAddSub={openNew}
              onModify={(c) => {
                setError('')
                setNewUnder(null)
                setEditing(c)
              }}
            />
          ) : (
            <Card className="!h-auto items-center justify-center py-12 text-center">
              <MousePointerClick size={28} className="mx-auto mb-2 text-text-faint" />
              <p className="text-sm text-text-muted">Select Tag/category</p>
              <p className="mt-1 text-xs text-text-faint">Pick a category to see its parent, sub-categories and linked {noun}.</p>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
