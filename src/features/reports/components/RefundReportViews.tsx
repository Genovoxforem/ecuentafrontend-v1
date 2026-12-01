import { useState } from 'react'
import { FileMinus, Undo2 } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { LegacyReportTable } from '../../../shared/components/table/LegacyReportTable'
import type { ReportTable } from '../../../shared/legacyReportTableParser'
import { useCreditNoteList, useRefundHistory } from '../refunds.data'
import { monthEnd, monthStart } from '../reportFormat'
import { RangeBar } from './ReportWidgets'
import { Status, Title } from './ReceivablesReportViews'

// "Credit Note List" and "Refund History" of Payments Received, from the JSON (refunds.data.ts: compta/paiement/fapi/list.php, credit_notes.php, list.php).
// The classic pages have no period box (they print one period of their own); they honour `newdatepicker`, so the period can be chosen here, as on the Payables pages.

type Q = { isLoading: boolean; isError: boolean; error: unknown; refetch: () => unknown; data: ReportTable | undefined }

function Layout({ icon, title, heading, loading, range, onRange, q }: { icon: LucideIcon; title: string; heading: string; loading: string; range: { start: string; end: string }; onRange: (r: { start: string; end: string }) => void; q: Q }) {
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
      {q.data && <LegacyReportTable title={heading} table={q.data} />}
    </div>
  )
}

export function RefundHistoryView() {
  const [range, setRange] = useState({ start: monthStart(), end: monthEnd() })
  const q = useRefundHistory(range.start, range.end)
  return <Layout icon={Undo2} title="Refund History" heading="Refund History" loading="Loading the refunds…" range={range} onRange={setRange} q={q} />
}

export function CreditNoteListView() {
  const [range, setRange] = useState({ start: monthStart(), end: monthEnd() })
  const q = useCreditNoteList(range.start, range.end)
  return <Layout icon={FileMinus} title="Credit Note List" heading="Customer Credit Note Details" loading="Loading the credit notes…" range={range} onRange={setRange} q={q} />
}
