import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ROUTES } from '../../../../routes'
import { formatDate, formatMoney, formatServerDateTime } from '../../../../utils/format'
import { entityGlance } from '../../userGlance.data'
import type { UserBriefRef, useUser, useUserDetail } from '../../users.queries'

// The Overview tab of the classic profile (userprofile/assets/js/components/user-card.js): two columns of cards, each a list of label / value rows
// with a dash for an empty value. Identification and Contact & address on the left; Groups & entity, Validators, Work profile (only the rows that have
// a value) and Links & social (only when the user has some) on the right. The classic page has Work profile on the left; it is on the right here by request.
// The classic cards carry Edit buttons (the classic edit form, groups / entity and time sheet device) — editing is not built in this app, so there are none.

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-surface-alt">
      <header className="px-5 py-4">
        <h2 className="text-base font-semibold text-text!">{title}</h2>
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

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
      <div className="space-y-4">
        <Card title="Identification">
          <Row label="Username">{user.login}</Row>
          <Row label="Job title">{user.designation}</Row>
          <Row label="Employee NRC">{detail?.employeeNrc}</Row>
          <Row label="Employee">{user.employee ? 'Yes' : 'No'}</Row>
          <Row label="Gender">{capitalize(user.gender)}</Row>
          <Row label="Date of birth">{detail?.birth ? formatDate(detail.birth) : ''}</Row>
          <Row label="Employment">{employment}</Row>
          <Row label="Time sheet device">
            {device ? (
              <span>
                {device.name}
                {device.brand && <span className="block text-xs font-normal text-text-muted">Brand: {device.brand}</span>}
              </span>
            ) : undefined}
          </Row>
        </Card>

        <Card title="Contact & address">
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
      </div>

      <div className="space-y-4">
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

        <Card title="Validators">
          <Row label="Supervisor">{PersonLink({ person: detail?.supervisor })}</Row>
          {detail?.modules.expensereport && <Row label="Expense report validator">{PersonLink({ person: detail.expenseValidator })}</Row>}
          {detail?.modules.holiday && <Row label="Leave request validator">{PersonLink({ person: detail.holidayValidator })}</Row>}
        </Card>

        {shownWork.length > 0 && (
          <Card title="Work profile">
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
