import { BarChart3 } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { LegacyErrorCard, LegacyLoadingCard } from '../../products/components/LegacyReportStates'
import { useAgendaReport } from '../agendaReport.data'

// "Event reports" of the classic Agenda (comm/action/rapport/index.php), read from comm/fapi/report.php (see agendaReport.data.ts): one row per calendar month with the number of
// events. The classic page's "Event" action builds a PDF of the month on the server and lists the built files (PDF | Date | Size); no endpoint does that yet, so the action is shown
// but inert, and the classic file columns are left out (nothing could fill them).
export function ReportingPage() {
  const { data, isLoading, isError, error, refetch } = useAgendaReport()

  return (
    <div className="space-y-4">
      <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
        <BarChart3 size={20} className="text-brand" /> Event reports
      </h2>

      {isLoading && <LegacyLoadingCard label="Loading the event reports…" />}
      {isError && <LegacyErrorCard title="Couldn't load the event reports" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => void refetch()} />}
      {data && (
        <Card className="!h-auto !p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-xs font-bold uppercase tracking-wide text-text-muted">
                <th className="px-4 py-3 text-left">Period</th>
                <th className="px-4 py-3 text-right">Number of events</th>
                <th className="px-4 py-3 text-left">Event</th>
              </tr>
            </thead>
            <tbody>
              {data.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-4 py-6 text-center italic text-text-faint">
                    No events logged.
                  </td>
                </tr>
              )}
              {data.map((r) => (
                <tr key={r.period} className="border-b border-border last:border-b-0">
                  <td className="px-4 py-3 text-text">{r.period}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-text">{r.count}</td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      disabled
                      title="Building the monthly PDF has no endpoint yet"
                      className="inline-flex items-center rounded-md bg-brand px-3 py-1 text-xs font-medium text-white opacity-60 cursor-not-allowed"
                    >
                      Build PDF
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  )
}
