import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Mail, Phone, Smartphone, MapPin, IdCard, Send, UserPen, Lock, Unlock, Loader2, X, Plus, List } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { Avatar } from '../../../shared/components/Avatar'
import { InBanner } from '../../../shared/components/layout/bannerSlot'
import { useUser, useUserDetail } from '../users.queries'
import { useToggleUserStatus } from '../userDetailTabs.queries'
import { entityGlance, useUserActivityCounts } from '../userGlance.data'
import { useUserPayrollSummary } from '../userStatutory.data'
import { WhatsappLogoIcon } from '@phosphor-icons/react'
import { BackendUnavailableCard, isBackendUnavailable } from '../../../shared/components/BackendUnavailable'
import { ActivitiesTab } from './userDetail/activitiesTab'
import { HrBankTab } from './userDetail/hrBankTab'
import { OverviewTab } from './userDetail/overviewTab'
import { PayrollTab } from './userDetail/payrollTab'
import { PermissionsTab } from './userDetail/permissionsTab'
import { AgendaTab, DocumentsTab, NotesTab, NotificationsTab } from './userDetail/recordTabs'

// The tabs the classic profile shows by default; its LDAP and Click to Dial tabs are hidden unless those modules are on, so they are not offered.
const TABS = ['Overview', 'Permissions', 'HR / Bank', 'Payroll', 'Activities', 'Notes', 'Documents', 'Agenda', 'Notifications'] as const

type Tab = (typeof TABS)[number]

const ICON_BTN = 'flex h-9 w-9 items-center justify-center rounded-lg border border-border text-text-muted hover:bg-surface-hover hover:text-brand'

function Glance({ label, value, sub, na }: { label: string; value: string; sub?: string; na?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3 border-t border-border py-3 text-sm first:border-t-0">
      <dt className="text-text-muted">{label}</dt>
      <dd className="text-right">
        <span className={`block font-semibold ${na ? 'text-text-faint' : 'text-text!'}`}>{value}</span>
        {sub && <span className="block text-xs text-text-faint">{sub}</span>}
      </dd>
    </div>
  )
}

export function UserDetail() {
  const { id } = useParams<{ id: string }>()
  const { user, isLoading, isError, error } = useUser(id)
  const { detail } = useUserDetail(id)
  const toggleStatus = useToggleUserStatus(id)
  const activityCounts = useUserActivityCounts(id).data
  const payroll = useUserPayrollSummary(id)
  const [tab, setTab] = useState<Tab>('Overview')
  const [permModule, setPermModule] = useState<string | null>(null)

  // "<zip> <town>, <country> - <state>": whatever of the five the user has (userprofile/fapi/user.php names the country and the state).
  // The live profile summary prints the town alone ("Mansa") when there is one (compared 11 Dec 2026, user 1).
  const locationLabel = detail
    ? detail.town || [[[detail.zip, detail.town].filter(Boolean).join(' '), detail.countryLabel].filter(Boolean).join(', '), detail.stateLabel].filter(Boolean).join(' - ')
    : ''

  if (isLoading) {
    return (
      <div className="-m-6 flex-1 flex items-center justify-center">
        <p className="text-sm text-text-muted">Loading…</p>
      </div>
    )
  }

  if (isError && isBackendUnavailable(error)) {
    return (
      <div className="-m-6 flex-1 flex flex-col items-center justify-center gap-3">
        <BackendUnavailableCard feature="User details" />
        <Link to={ROUTES.usersDashboard} className="text-sm text-brand hover:underline">
          Back to Users list
        </Link>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="-m-6 flex-1 flex flex-col items-center justify-center gap-3">
        <p className="text-sm text-text-muted">No user found for id "{id}".</p>
        <Link to={ROUTES.usersDashboard} className="text-sm text-brand hover:underline">
          Back to Users list
        </Link>
      </div>
    )
  }

  const enabled = detail?.enabled ?? user.status === 'Enabled'

  // Real vCard generated entirely client-side from this user's already-real
  // data (no backend endpoint needed for this one — it's a pure export of
  // data already on the page) rather than the disabled "Edit" pencil above,
  // which does need one that doesn't exist yet.
  function handleDownloadVCard() {
    if (!user) return
    const name = user.name || user.login
    const lines = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `FN:${name}`,
      `N:${name};;;;`,
      user.designation && `TITLE:${user.designation}`,
      user.email && `EMAIL:${user.email}`,
      (detail?.mobile || user.phone) && `TEL;TYPE=CELL:${detail?.mobile || user.phone}`,
      detail?.officePhone && `TEL;TYPE=WORK:${detail.officePhone}`,
      'END:VCARD',
    ].filter(Boolean)
    const blob = new Blob([lines.join('\r\n')], { type: 'text/vcard' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${name.replace(/\s+/g, '_')}.vcf`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  // The live summary prints the contact number when the user has no mobile (user 1: user_mobile "", contact_phone 1001859412, read 21 Dec 2026);
  // its Contact & address card still shows Mobile "—", and so does the Overview tab here. user.phone is contact_phone first.
  const mobile = detail?.mobile || user.phone || ''
  const rights = detail?.nbRights ?? 0
  const groups = detail?.groups ?? []
  const entity = entityGlance(detail?.entity)
  const toggle = (action: 'enable' | 'disable') => {
    if (window.confirm(`${action === 'enable' ? 'Enable' : 'Disable'} user "${user.login}"?`)) toggleStatus.mutate(action)
  }

  return (
    <div className="space-y-4">
      <InBanner>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Link to={ROUTES.usersDashboard} className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1 text-xs font-semibold text-text-muted hover:text-brand">
            <List size={14} /> Users list
          </Link>
          <Link to={ROUTES.userCreate} className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-1 text-xs font-semibold text-white hover:opacity-90">
            <Plus size={14} /> Create user
          </Link>
        </div>
      </InBanner>

      {/* The tab column stretches to the row height, so a short tab (Overview) can grow its cards down to the bottom of the profile card. */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] gap-5">
        {/* Profile summary (left) */}
        <aside aria-label="Profile summary" className="self-start rounded-xl border border-border bg-surface-alt p-5 lg:sticky lg:top-2 lg:max-h-[calc(100vh-9rem)] lg:overflow-y-auto">
          <div className="flex flex-col items-center text-center">
            <div className="relative">
              <Avatar name={user.name || user.login} size={96} className="text-3xl" />
              <span
                title={enabled ? 'Active' : 'Inactive'}
                className={`absolute bottom-1 right-1 h-4 w-4 rounded-full border-2 border-surface-alt ${enabled ? 'bg-success' : 'bg-neutral-fg'}`}
              />
            </div>
            <h1 className="mt-3 text-xl font-bold text-text!">{user.name || user.login}</h1>
            {user.designation && <p className="text-sm font-medium text-text">{user.designation}</p>}
            <p className="text-sm text-text-muted">@{user.login}</p>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${enabled ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg'}`}>
                {enabled && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
                {enabled ? 'Active' : 'Disabled'}
              </span>
              {user.isAdmin ? (
                <span className="rounded-full bg-info-bg px-2.5 py-0.5 text-xs font-semibold text-info-fg">Internal admin</span>
              ) : user.employee ? (
                <span className="rounded-full bg-info-bg px-2.5 py-0.5 text-xs font-semibold text-info-fg">Employee</span>
              ) : null}
            </div>
          </div>

          {/* Order of the classic row: edit, message, WhatsApp, enable / disable, delete, vCard, back. Delete is not built in this app. */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2" role="group" aria-label="User actions">
            {detail?.canEdit && (
              <Link to={ROUTES.userEdit.replace(':id', String(user.id))} title="Edit user" aria-label="Edit user" className={ICON_BTN}>
                <UserPen size={16} />
              </Link>
            )}
            <a
              href={detail?.actions.canEmail && user.email ? `mailto:${user.email}` : undefined}
              title={detail?.actions.canEmail ? 'Send e-mail' : 'No e-mail address'}
              aria-label="Send e-mail"
              className={`${ICON_BTN} ${detail?.actions.canEmail && user.email ? '' : 'pointer-events-none opacity-50'}`}
            >
              {/* live draws a paper plane and the WhatsApp logo here (21 Dec 2026) */}
              <Send size={16} />
            </a>
            {detail?.actions.canWhatsapp && (
              <a href={detail.urls.whatsapp} target="_blank" rel="noreferrer" title="WhatsApp" aria-label="WhatsApp" className={ICON_BTN}>
                <WhatsappLogoIcon size={16} />
              </a>
            )}
            {detail?.actions.canEnable && (
              <button type="button" title="Enable user" aria-label="Enable user" disabled={toggleStatus.isPending} onClick={() => toggle('enable')} className={ICON_BTN}>
                {toggleStatus.isPending ? <Loader2 size={16} className="animate-spin" /> : <Unlock size={16} />}
              </button>
            )}
            {detail?.actions.canDisable && (
              <button type="button" title="Disable user" aria-label="Disable user" disabled={toggleStatus.isPending} onClick={() => toggle('disable')} className={ICON_BTN}>
                {toggleStatus.isPending ? <Loader2 size={16} className="animate-spin" /> : <Lock size={16} />}
              </button>
            )}
            <button type="button" title="Download vCard" aria-label="Download vCard" onClick={handleDownloadVCard} className={ICON_BTN}>
              <IdCard size={16} />
            </button>
            <Link to={ROUTES.usersDashboard} title="Back to list" aria-label="Back to list" className={ICON_BTN}>
              <X size={16} />
            </Link>
          </div>
          {toggleStatus.isError && <p className="mt-2 text-center text-sm text-danger">{toggleStatus.error instanceof Error ? toggleStatus.error.message : 'Failed to update status.'}</p>}

          <ul aria-label="Contact" className="mt-4 text-sm">
            <li className="flex items-center gap-3 border-t border-border py-2.5">
              <Mail size={15} className="shrink-0 text-text-muted" />
              {user.email ? (
                <a href={`mailto:${user.email}`} className="truncate text-brand hover:underline">
                  {user.email}
                </a>
              ) : (
                <span className="text-text-faint">No e-mail</span>
              )}
            </li>
            <li className="flex items-center gap-3 border-t border-border py-2.5">
              <Phone size={15} className="shrink-0 text-text-muted" />
              {detail?.officePhone || user.phone ? <span className="text-text!">{detail?.officePhone || user.phone}</span> : <span className="text-text-faint">No office phone</span>}
            </li>
            <li className="flex items-center gap-3 border-t border-border py-2.5">
              <Smartphone size={15} className="shrink-0 text-text-muted" />
              {mobile ? (
                <a href={`tel:${mobile.replace(/[^0-9+]/g, '')}`} className="text-brand hover:underline">
                  {mobile}
                </a>
              ) : (
                <span className="text-text-faint">No mobile</span>
              )}
            </li>
            <li className="flex items-center gap-3 border-t border-border py-2.5">
              <MapPin size={15} className="shrink-0 text-text-muted" />
              {locationLabel ? <span className="text-text!">{locationLabel}</span> : <span className="text-text-faint">No location</span>}
            </li>
            <li className="flex items-center gap-3 border-t border-border py-2.5">
              <IdCard size={15} className="shrink-0 text-text-muted" />
              <span className="text-text!">
                Employee ID <strong>#{user.id}</strong>
              </span>
            </li>
          </ul>

          <h2 className="mt-4 text-xs font-semibold uppercase tracking-wide text-text-muted">At a glance</h2>
          <dl className="mt-1">
            <Glance label="Rights" value={rights.toLocaleString()} sub={rights === 1 ? 'permission' : 'permissions'} />
            <Glance label="Groups" value={String(groups.length)} sub={groups.length ? groups.slice(0, 2).join(', ') + (groups.length > 2 ? ` +${groups.length - 2}` : '') : 'Not in any group'} />
            {activityCounts ? (
              <Glance label="Activities" value={`${activityCounts.open} open · ${activityCounts.closed} closed`} sub={`${activityCounts.open + activityCounts.closed} in total`} />
            ) : (
              <Glance label="Activities" value="Not available" sub="Could not be loaded" na />
            )}
            {payroll.data ? (
              payroll.data.assignment ? (
                // wording for an assigned user not verified on live (no user on newecuenta has an assignment, 21 Dec 2026)
                <Glance label="Payroll" value="Set up" />
              ) : (
                <Glance label="Payroll" value="Not set up" sub="No active payroll setup" />
              )
            ) : (
              <Glance label="Payroll" value="Not available" sub={payroll.isLoading ? 'Loading…' : 'Could not be loaded'} na />
            )}
            {entity && <Glance label="Entity" value={entity.value} sub={entity.sub} />}
            {/* live At a glance ends with Security (read on users 1, 3, 5, 6, 21 Dec 2026): "Admin" for an admin or super admin, "Standard" for everyone else */}
            <Glance label="Security" value={(detail ? !!detail.admin : user.isAdmin) ? 'Admin' : 'Standard'} />
          </dl>
        </aside>

        {/* Tabs and their content (right) */}
        <div className="flex min-w-0 flex-col">
          <nav aria-label="Profile sections" className="border-b border-border">
            <ul role="tablist" className="flex items-center gap-1 overflow-x-auto">
              {TABS.map((t) => (
                <li key={t} role="presentation">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === t}
                    onClick={() => setTab(t)}
                    className={`shrink-0 px-3 py-2.5 text-sm font-semibold border-b-2 -mb-px whitespace-nowrap transition-colors ${
                      tab === t ? 'border-brand text-brand' : 'border-transparent text-text-muted hover:text-text'
                    }`}
                  >
                    {t}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          <div className="mt-4 flex flex-1 flex-col gap-4">
            {tab === 'Overview' && <OverviewTab user={user} detail={detail} />}
            {tab === 'Permissions' && <PermissionsTab userId={id} permModule={permModule} setPermModule={setPermModule} hasGroups={(detail?.groups.length ?? 0) > 0} isAdmin={!!detail?.admin} />}
            {tab === 'HR / Bank' && <HrBankTab userId={id} canEdit={detail?.canEdit ?? false} />}
            {tab === 'Payroll' && <PayrollTab userId={id} detail={detail} />}
            {tab === 'Activities' && <ActivitiesTab userId={id} />}
            {tab === 'Notes' && <NotesTab userId={id} />}
            {tab === 'Documents' && <DocumentsTab userId={id} />}
            {tab === 'Agenda' && <AgendaTab userId={id} canEdit={detail?.canEdit ?? false} />}
            {tab === 'Notifications' && <NotificationsTab userId={id} />}
          </div>
        </div>
      </div>
    </div>
  )
}
