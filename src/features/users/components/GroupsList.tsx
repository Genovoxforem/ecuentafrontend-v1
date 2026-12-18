import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { ROUTES } from '../../../routes'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { useUserGroupsList, type UserGroupRow } from '../userGroupsAndTags.queries'
import { formatDate } from '../../../utils/format'

// The groups come from user/group/fapi/list.php, with the number of users of each. The columns follow the classic user/group/list.php
// (newecuenta 12 Dec 2026): Group, Description, Environment, Creation date, Author, Users. Environment and Author are not shown: list.php
// sends only the entity id and no author (bug list). The group name opens the group page (members and permission matrix), as the classic
// name opens the group card. The "+ New group" button sits in the page banner (PageBanner BANNER_ACTIONS).
export function GroupsList() {
  const { data: groups, isLoading, isError, error } = useUserGroupsList()

  const columns = useMemo<DataColumn<UserGroupRow>[]>(
    () => [
      {
        key: 'name',
        header: 'Group',
        sort: true,
        value: (g) => g.name,
        cell: (g) => (
          <Link to={ROUTES.userGroupEdit.replace(':id', String(g.id))} className="text-brand hover:underline">
            {g.name}
          </Link>
        ),
      },
      { key: 'description', header: 'Description', sort: true, value: (g) => g.note, cell: (g) => <span className="text-text-muted">{g.note || '—'}</span> },
      { key: 'environment', header: 'Environment', sort: true, value: (g) => g.environment, cell: (g) => <span className="text-text-muted">{g.environment || '—'}</span> },
      { key: 'author', header: 'Author', sort: true, value: (g) => g.author, cell: (g) => <span className="text-text-muted">{g.author || '—'}</span> },
      { key: 'created', header: 'Creation date', sort: true, value: (g) => (g.createdAt ? new Date(g.createdAt).getTime() : 0), cell: (g) => <span className="text-text-muted">{g.createdAt ? formatDate(g.createdAt) : '—'}</span> },
      { key: 'users', header: 'Users', sort: true, num: true, fit: true, value: (g) => g.memberCount, cell: (g) => <span className="text-text-muted">{g.memberCount}</span> },
    ],
    [],
  )

  return (
    // -m-6 + flex-1 flex-col: same pattern as ThirdPartyList.tsx.
    <div className="-m-6 flex-1 flex flex-col min-h-0">
      <div className="flex-1 flex flex-col min-h-0 space-y-4 px-6 py-4">
        {isError && (
          <Card className="!h-auto !bg-danger-bg border-danger/40 text-danger-fg text-sm font-medium">{error instanceof Error ? error.message : "Couldn't load groups."}</Card>
        )}
        <DataTable
          mode="client"
          columns={columns}
          rows={isLoading ? undefined : (groups ?? [])}
          loading={isLoading}
          searchPlaceholder="Search..."
          searchMatch={(g, q) => `${g.name} ${g.note}`.toLowerCase().includes(q.trim().toLowerCase())}
          getRowId={(g) => String(g.id)}
          emptyTitle="No Data Available In Table"
          exportTitle="List of groups"
          exportData={(rows) => ({
            headers: ['Group', 'Description', 'Creation date', 'Users'],
            rows: rows.map((g) => [g.name, g.note, g.createdAt ? formatDate(g.createdAt) : '—', String(g.memberCount)]),
          })}
        />
      </div>
    </div>
  )
}
