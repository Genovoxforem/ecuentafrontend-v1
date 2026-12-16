import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { usDateFromIso } from '../../utils/dates'

// admin/fapi/cronjobs.php (API #555, 10 Dec 2026): the classic "Scheduled jobs" list (cron/list.php), read-only. It never enables or runs a job.
// Admin users only. Two things differ from the classic page and are the backend's: the labels arrive as translation keys
// ("SendEmailsReminders"), and jobs of modules that are off are listed too.
export interface ScheduledJob {
  id: number
  label: string
  module: string
  status: number
  interval_sec: number
  datelastrun: string | null
  datelastresult: string | null
  datenextrun: string | null
  lastresult: string | null
  lastoutput_excerpt: string | null
  nbrun: number
}

export const useScheduledJobs = () =>
  useQuery({
    queryKey: ['settings', 'scheduledJobs'],
    queryFn: async () => (await fapiGet<{ jobs: ScheduledJob[] }>('/admin/fapi/cronjobs.php')).jobs,
    retry: false,
    staleTime: 1000 * 60,
  })

const UNITS: [number, string, string][] = [
  [604800, 'week', 'weeks'],
  [86400, 'day', 'days'],
  [3600, 'hour', 'hours'],
  [60, 'mn', 'mn'],
]

// "1 mn", "5 mn", "1 day", "2 weeks", as the classic Frequency column writes it.
export function frequencyText(seconds: number): string {
  const unit = UNITS.find(([size]) => seconds >= size && seconds % size === 0)
  if (!unit) return `${seconds} sec`
  const count = seconds / unit[0]
  return `${count} ${count === 1 ? unit[1] : unit[2]}`
}

// The server's "YYYY-MM-DD HH:MM:SS" as the classic prints it: "01/16/2026 12:12:28 PM".
export function jobDateText(value: string | null): string {
  if (!value) return ''
  const [hours, minutes, seconds] = (value.slice(11) || '00:00:00').split(':')
  const h = Number(hours)
  return `${usDateFromIso(value)} ${String(h % 12 || 12).padStart(2, '0')}:${minutes}:${seconds} ${h < 12 ? 'AM' : 'PM'}`
}

// The classic Duration of the latest run: from its start to its result, never less than 1 second; empty when there is no result for it.
export function durationText(job: Pick<ScheduledJob, 'datelastrun' | 'datelastresult'>): string {
  if (!job.datelastrun || !job.datelastresult) return ''
  const seconds = (Date.parse(job.datelastresult.replace(' ', 'T')) - Date.parse(job.datelastrun.replace(' ', 'T'))) / 1000
  return seconds >= 0 ? `${Math.max(seconds, 1)} sec` : ''
}
