import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { FileText } from 'lucide-react'
import { fapiGet } from '../../../api/fapiEnvelope'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { inputClasses } from '../../../shared/components/forms/FormField'
import { LegacyErrorCard } from '../../products/components/LegacyReportStates'
import { PaymentsReportPreview } from './PaymentsReportPreview'
import { formatDateTimeAmPm } from '../../../utils/format'

// The live Reporting page (compta/paiement/rapport.php, newecuenta 10 Dec 2026): pick a month and year, "Create" builds that month's PDF of
// customer payments, and the table lists the PDFs already built for the year (Reporting | Size | Date). Its JSON is
// compta/paiement/fapi/rapport.php: the title, the columns, `files` and the year/month options. Two things have no JSON route:
//  - Create (building the PDF) is refused by the endpoint (405), so the button is shown but cannot be used;
//  - the stored PDF itself is served only by /document.php (the file's `url`), which needs the classic session (BUG-286). So the name opens the
//    month in the app instead (PaymentsReportPreview, 29 Dec 2026): rapport.php?year=&month= with the API key, laid out like the stored PDF, no password.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

interface PaymentReportFiles {
  year: number
  title: string
  columns: Array<{ key: string; label: string }>
  files: Array<{
    file: string
    year: number
    month: number
    size: number
    date: string
    url?: string
  }>
  options: { report_years?: number[] }
}

export function PaymentsReportPage() {
  const now = new Date()
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [year, setYear] = useState(now.getFullYear())
  const [opened, setOpened] = useState<{ file: string; year: number; month: number } | null>(null)
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['payments', 'report-files', year],
    queryFn: () =>
      fapiGet<PaymentReportFiles>('/compta/paiement/fapi/rapport.php', {
        year,
      }),
    placeholderData: (prev) => prev,
  })

  const years = [...new Set([now.getFullYear(), year, ...(data?.options.report_years ?? [])])].sort((a, b) => b - a)
  const label = (key: string, fallback: string) => data?.columns.find((c) => c.key === key)?.label ?? fallback

  if (isError && !data) {
    return <LegacyErrorCard title="Couldn't load the payments reports" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />
  }

  return (
    <div className="space-y-4">
      <BannerNote>Build the monthly PDF of customer payments received, then open it from the list below.</BannerNote>
      <Card className="!h-auto gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-72">
            <select aria-label="Month" value={month} onChange={(e) => setMonth(Number(e.target.value))} className={inputClasses}>
              {MONTHS.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div className="w-72">
            <select aria-label="Year" value={year} onChange={(e) => setYear(Number(e.target.value))} className={inputClasses}>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            disabled
            title="Building the PDF is not available: compta/paiement/fapi/rapport.php does not accept it"
            className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white opacity-60"
          >
            Create
          </button>
        </div>

        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs font-semibold text-text-faint border-b border-border">
              <th className="py-2 pr-2 text-left font-medium">{label('file', 'Reporting')}</th>
              <th className="py-2 pr-2 text-right font-medium">{label('size', 'Size')}</th>
              <th className="py-2 pr-2 text-right font-medium">{label('date', 'Date')}</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td colSpan={3} className="py-3 text-text-muted" role="status">
                  Loading…
                </td>
              </tr>
            )}
            {data?.files.map((f) => (
              <tr key={f.file} className="border-b border-border last:border-0">
                <td className="py-2 pr-2">
                  <button
                    type="button"
                    onClick={() => setOpened({ file: f.file, year: f.year, month: f.month })}
                    className="inline-flex items-center gap-1.5 text-brand hover:underline"
                  >
                    <FileText size={14} className="text-danger" /> {f.file}
                  </button>
                </td>
                <td className="py-2 pr-2 text-right tabular-nums">{f.size} Bytes</td>
                <td className="py-2 pr-2 text-right tabular-nums">{formatDateTimeAmPm(f.date)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {opened && <PaymentsReportPreview {...opened} onClose={() => setOpened(null)} />}
    </div>
  )
}
