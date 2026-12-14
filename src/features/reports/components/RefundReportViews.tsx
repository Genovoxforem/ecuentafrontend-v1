import { useState } from 'react'
import { FileMinus, Undo2 } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { LegacyReportTable } from '../../../shared/components/table/LegacyReportTable'
import type { ReportTable } from '../../../shared/legacyReportTableParser'
import { useCreditNoteList, useRefundHistory } from '../refunds.data'
import { monthEnd, monthStart } from '../reportFormat'
import { RangeBar } from './ReportWidgets'
import { Status, Title } from './ReceivablesReportViews'

// "Credit Note List" and "Refund History" of Payments Received, from the JSON (refunds.data.ts).
// The classic pages have no period box (they print one period of their own); the period can be chosen here, as on the Payables pages.
// Refund History opens on the period its endpoint answers (the current fiscal year).

type Q = { isLoading: boolean; isError: boolean; error: unknown; refetch: () => unknown; data: unknown }

function Layout({ icon, title, heading, loading, range, onRange, q, table }: { icon: LucideIcon; title: string; heading: string; loading: string; range: { start: string; end: string }; onRange: (r: { start: string; end: string }) => void; q: Q; table: ReportTable | undefined }) {
  return (
    <div className="space-y-4">
      <Title icon={icon}>{title}</Title>
      <RangeBar key={`${range.start}|${range.end}`} start={range.start} end={range.end} label="Report period" buttonLabel="View Report" onApply={(start, end) => onRange({ start, end })} />
      <div className="text-center">
        <p className="text-base font-bold uppercase text-text!">{heading}</p>
        <p className="text-sm text-text-muted">
          For the period of {range.start} To {range.end}
        </p>
      </div>
      <Status q={q} label={loading} />
      {table && <LegacyReportTable title={heading} table={table} />}
    </div>
  )
}

export function RefundHistoryView() {
  const [chosen, setChosen] = useState<{ start: string; end: string } | null>(null)
  const q = useRefundHistory(chosen)
  const range = chosen ?? q.data?.period ?? { start: '', end: '' }
  return <Layout icon={Undo2} title="Refund History" heading="Refund History" loading="Loading the refunds…" range={range} onRange={setChosen} q={q} table={q.data?.table} />
}

export function CreditNoteListView() {
  const [range, setRange] = useState({ start: monthStart(), end: monthEnd() })
  const q = useCreditNoteList(range.start, range.end)
  return <Layout icon={FileMinus} title="Credit Note List" heading="Customer Credit Note Details" loading="Loading the credit notes…" range={range} onRange={setRange} q={q} table={q.data} />
}
