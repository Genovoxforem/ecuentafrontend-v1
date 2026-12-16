import type { ReactNode } from 'react'

// A dashboard whose header (filters and summary cards) stays put under the page banner while only what is below it scrolls.
// On a very short window ("tall" not matched) the whole dashboard scrolls instead, so the header cannot leave the content without room.
// -m-6 takes back the page padding, so the scrollbar sits at the edge of the page area; the page must hand this down as a flex-column child.
export function DashboardFrame({ header, children }: { header: ReactNode; children: ReactNode }) {
  return (
    <div className="-m-6 flex min-h-0 flex-1 flex-col overflow-y-auto tall:overflow-hidden">
      <div className="shrink-0 space-y-3 px-6 pt-3">{header}</div>
      <div data-dashboard-content className="soft-scrollbar space-y-4 px-6 py-3 tall:min-h-0 tall:flex-1 tall:overflow-y-auto">
        {children}
      </div>
    </div>
  )
}
