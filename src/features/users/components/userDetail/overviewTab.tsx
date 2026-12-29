import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Pencil } from 'lucide-react'
import { ROUTES } from '../../../../routes'
import { formatDate, formatMoney, formatServerDateTime } from '../../../../utils/format'
import { entityGlance } from '../../userGlance.data'
import type { UserBriefRef, useUser, useUserDetail } from '../../users.queries'

// The Overview tab of the classic profile (userprofile/assets/js/components/user-card.js): two columns of cards, each a list of label / value rows
// with a dash for an empty value. Identification and Contact & address on the left; Groups & entity, Validators, Work profile (only the rows that have
// a value) and Links & social (only when the user has some) on the right. The classic page has Work profile on the left; it is on the right here by request.
// The live cards carry Edit buttons (read 21 Dec 2026: Identification, Contact & address, Groups & entity, and a pencil on Time sheet device).
// Here Identification, Contact & address and the device pencil open the app's edit page, which holds those fields. Groups & entity has no Edit:
// the edit page has no groups / entity fields and no key API for them was found.

function EditLink({ to }: { to: string }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline">
      <Pencil size={13} /> Edit
    </Link>
  )
}

function Card({ title, action, className = '', children }: { title: string; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={`rounded-xl border border-border bg-surface-alt ${className}`}>
      <header className="flex items-center justify-between gap-3 px-5 py-4">
        <h2 className="text-base font-semibold text-text!">{title}</h2>
        {action}
      </header>
      <dl className="px-5 pb-2">{children}</dl>
    </section>
  )
}

function Row({ label, children }: { label: string; children?: ReactNode }) {
  const empty = children === undefined || children === null || children === ''
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-4 border-t border-border py-3 text-sm first:border-t-0">
      <dt className="text-text-muted">{label}</dt>
      <dd className="font-medium text-text! break-words">{empty ? <span className="text-text-faint">—</span> : children}</dd>
    </div>
  )
}

function PersonLink({ person }: { person: UserBriefRef | null | undefined }) {
  if (!person) return undefined
  return (
    <span>
      <Link to={ROUTES.userDetail.replace(':id', String(person.id))} className="text-brand hover:underline">
        {person.name}
      </Link>{' '}
      <span className="text-xs font-normal text-text-faint">@{person.login}</span>
    </span>
  )
}

const capitalize = (s: string | null | undefined) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '')

export function OverviewTab({ user, detail }: { user: NonNullable<ReturnType<typeof useUser>['user']>; detail: ReturnType<typeof useUserDetail>['detail'] }) {
  const groups = detail?.groups ?? []
  const entity = entityGlance(detail?.entity)
  const start = detail?.dateEmployment ? formatDate(detail.dateEmployment) : ''
  const end = detail?.dateEmploymentEnd ? formatDate(detail.dateEmploymentEnd) : ''
  const employment = start && end ? `${start} → ${end}` : start || end
  const device = detail?.timesheetDevice

  const workItems: Array<[string, ReactNode]> = [
    ['Default language', detail?.defaultLang],
    ['Weekly hours', detail?.weeklyHours ? String(detail.weeklyHours) : ''],
    ['THM', detail?.hourlyCost ? `${formatMoney(detail.hourlyCost)} ZMW` : ''],
    ['TJM', detail?.dailyCost ? `${formatMoney(detail.dailyCost)} ZMW` : ''],
    ['Login valid from', detail?.dateStartValidity ? formatDate(detail.dateStartValidity) : ''],
    ['Login valid to', detail?.dateEndValidity ? formatDate(detail.dateEndValidity) : ''],
    ['Last login', user.lastLogin],
    ['Previous login', detail?.previousLogin ? formatServerDateTime(detail.previousLogin) : ''],
    ['Office fax', detail?.officeFax],
    ['Color', detail?.color ? <span key="c" className="inline-flex items-center gap-2"><span className="inline-block h-4 w-4 rounded border border-border" style={{ background: detail.color }} />{detail.color}</span> : ''],
    ['Signature', detail?.signature],
  ]
  const shownWork = workItems.filter(([, v]) => v !== undefined && v !== null && v !== '')
  const socialLinks = detail?.socialLinks ?? []
  const editTo = detail?.canEdit ? ROUTES.userEdit.replace(':id', String(user.id)) : ''

  return (
    // Two rows, each a left card beside a stack of right cards; the grid stretches both cells of a row to the same height and the last card of a
    // stack grows, so the bottoms line up (row 1: Identification | Groups & entity + Validators; row 2: Contact & address | Work profile + Links).
    // flex-1: the grid fills the tab column, which is as tall as the profile card, so the last row ends level with it.
    <div className="grid flex-1 grid-cols-1 xl:grid-cols-2 gap-4">
      <Card title="Identification" className="h-full" action={editTo && <EditLink to={editTo} />}>
        <Row label="Username">{user.login}</Row>
        <Row label="Job title">{user.designation}</Row>
        <Row label="Employee NRC">{detail?.employeeNrc}</Row>
        <Row label="Employee">{user.employee ? 'Yes' : 'No'}</Row>
        <Row label="Gender">{capitalize(user.gender)}</Row>
        <Row label="Date of birth">{detail?.birth ? formatDate(detail.birth) : ''}</Row>
        <Row label="Employment">{employment}</Row>
        <Row label="Time sheet device">
          <span className="inline-flex items-start gap-2">
            {device ? (
              <span>
                {device.name}
                {device.brand && <span className="block text-xs font-normal text-text-muted">Brand: {device.brand}</span>}
              </span>
            ) : (
              <span className="text-text-faint">—</span>
            )}
            {editTo && (
              <Link to={editTo} title="Change time sheet device" aria-label="Change time sheet device" className="text-text-muted hover:text-brand">
                <Pencil size={13} />
              </Link>
            )}
          </span>
        </Row>
      </Card>

      <div className="flex flex-col gap-4">
        <Card title="Groups & entity">
          <Row label="Groups">
            {groups.length > 0 ? (
              <span className="flex flex-wrap gap-1.5">
                {groups.map((g) => (
                  <span key={g} className="rounded-full bg-surface-hover px-2.5 py-0.5 text-xs font-medium text-text">
                    {g}
                  </span>
                ))}
              </span>
            ) : (
              <span className="text-text-faint">Not in any group</span>
            )}
          </Row>
          <Row label="Entity">{entity?.value}</Row>
        </Card>

        <Card title="Validators" className="flex-1">
          <Row label="Supervisor">{PersonLink({ person: detail?.supervisor })}</Row>
          {detail?.modules.expensereport && <Row label="Expense report validator">{PersonLink({ person: detail.expenseValidator })}</Row>}
          {detail?.modules.holiday && <Row label="Leave request validator">{PersonLink({ person: detail.holidayValidator })}</Row>}
        </Card>
      </div>

      <Card title="Contact & address" className="h-full" action={editTo && <EditLink to={editTo} />}>
        <Row label="E-mail">
          {user.email ? (
            <a href={`mailto:${user.email}`} className="text-brand hover:underline">
              {user.email}
            </a>
          ) : undefined}
        </Row>
        <Row label="Office phone">{user.phone || detail?.officePhone}</Row>
        <Row label="Mobile">{detail?.mobile}</Row>
        <Row label="Address">{detail?.address}</Row>
        <Row label="Zip">{detail?.zip}</Row>
        <Row label="Town">{detail?.town}</Row>
      </Card>

      <div className="flex flex-col gap-4">
        {shownWork.length > 0 && (
          <Card title="Work profile" className="flex-1">
            {shownWork.map(([label, value]) => (
              <Row key={label} label={label}>
                {value}
              </Row>
            ))}
          </Card>
        )}

        {socialLinks.length > 0 && (
          <Card title="Links & social">
            {socialLinks.map((s) => (
              <Row key={s.key} label={s.label}>
                {s.url ? (
                  <a href={s.url} target="_blank" rel="noreferrer" className="text-brand hover:underline">
                    {s.value}
                  </a>
                ) : (
                  s.value
                )}
              </Row>
            ))}
          </Card>
        )}
      </div>
    </div>
  )
}
