import { useState } from 'react'
import { CalendarClock } from 'lucide-react'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { durationText, frequencyText, jobDateText, useScheduledJobs, type ScheduledJob } from '../scheduledJobs.data'

const statusText = (job: ScheduledJob) => (job.status === 1 ? 'Scheduled' : 'Disabled')

const text = (key: string, header: string, value: (j: ScheduledJob) => string): DataColumn<ScheduledJob> => ({ key, header, sort: true, value, cell: value })

const COLUMNS: DataColumn<ScheduledJob>[] = [
  { key: 'id', header: 'Ref.', sort: true, value: (j) => j.id, cell: (j) => j.id },
  text('label', 'Label', (j) => j.label),
  text('module', 'Module', (j) => j.module),
  { key: 'frequency', header: 'Frequency', sort: true, value: (j) => j.interval_sec, cell: (j) => frequencyText(j.interval_sec) },
  { key: 'nbrun', header: 'Number of launches', sort: true, num: true, value: (j) => j.nbrun, cell: (j) => j.nbrun },
  { key: 'lastrun', header: 'Start date of latest execution', sort: true, value: (j) => j.datelastrun ?? '', cell: (j) => jobDateText(j.datelastrun) },
  text('duration', 'Duration', durationText),
  text('result', 'Latest result code', (j) => j.lastresult ?? ''),
  text('output', 'Latest run output', (j) => j.lastoutput_excerpt ?? ''),
  { key: 'nextrun', header: 'Next execution', sort: true, value: (j) => j.datenextrun ?? '', cell: (j) => jobDateText(j.datenextrun) },
  text('status', 'Status', statusText),
]

const exportRow = (j: ScheduledJob) => [
  String(j.id),
  j.label,
  j.module,
  frequencyText(j.interval_sec),
  String(j.nbrun),
  jobDateText(j.datelastrun),
  durationText(j),
  j.lastresult ?? '',
  j.lastoutput_excerpt ?? '',
  jobDateText(j.datenextrun),
  statusText(j),
]

// The classic cron/list.php "Scheduled jobs": the same columns and the same Disabled / Scheduled filter. Read-only.
export function ScheduledJobs() {
  const q = useScheduledJobs()
  const [status, setStatus] = useState('')
  const rows = q.data?.filter((j) => status === '' || String(j.status) === status)

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
        <CalendarClock size={20} className="text-brand" /> Scheduled jobs
      </h2>

      <DataTable
        mode="client"
        columns={COLUMNS}
        rows={rows}
        loading={q.isLoading}
        error={q.error}
        onRetry={() => void q.refetch()}
        initialQuery={{ per: 25 }}
        perPageOptions={[15, 25, 50, 100]}
        resetKey={status}
        filters={
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status" className="h-9 rounded-md border border-input-border bg-input-bg px-2 text-sm text-text">
            <option value="">All statuses</option>
            <option value="0">Disabled</option>
            <option value="1">Scheduled</option>
          </select>
        }
        searchPlaceholder="Search..."
        emptyTitle="None"
        exportTitle="Scheduled jobs"
        exportData={(shown) => ({ headers: COLUMNS.map((c) => c.header as string), rows: shown.map(exportRow) })}
      />
    </div>
  )
}
