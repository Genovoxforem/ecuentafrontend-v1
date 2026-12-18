import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// financial_closure.php gives the month counts but no amounts, so the closure's month cards and journal table add them up from the year's ledger
// lines (accountancy/fapi/list.php, one row per line).

export interface ClosureLine {
  code_journal: string
  journal_label: string
  doc_date: string
  debit: number
  credit: number
  is_locked?: boolean
}

export interface Sum {
  lines: number
  debit: number
  credit: number
  locked: number
}

export interface ClosureLedger {
  total: Sum
  months: Map<number, Sum>
  journals: Map<string, Sum & { label: string }>
}

const empty = (): Sum => ({ lines: 0, debit: 0, credit: 0, locked: 0 })
function add(sum: Sum, line: ClosureLine) {
  sum.lines += 1
  sum.debit += Number(line.debit) || 0
  sum.credit += Number(line.credit) || 0
  if (line.is_locked) sum.locked += 1
}

export function sumClosureLines(lines: ClosureLine[]): ClosureLedger {
  const out: ClosureLedger = { total: empty(), months: new Map(), journals: new Map() }
  for (const line of lines) {
    add(out.total, line)
    const month = Number(line.doc_date.slice(5, 7))
    if (!out.months.has(month)) out.months.set(month, empty())
    add(out.months.get(month)!, line)
    if (!out.journals.has(line.code_journal)) out.journals.set(line.code_journal, { ...empty(), label: line.journal_label })
    add(out.journals.get(line.code_journal)!, line)
  }
  return out
}

const PAGE = 500

export function useClosureLedger(year: number) {
  return useQuery({
    queryKey: ['generalLedger', 'closureLedger', year],
    queryFn: async ({ signal }) => {
      const lines: ClosureLine[] = []
      for (let page = 0; ; page++) {
        const data = await fapiGet<{ items: ClosureLine[]; pagination?: { pages: number } }>('/accountancy/fapi/list.php', { date_start: `${year}-01-01`, date_end: `${year}-12-31`, limit: PAGE, page }, signal)
        lines.push(...data.items)
        if (page + 1 >= (data.pagination?.pages ?? 1)) return sumClosureLines(lines)
      }
    },
    staleTime: 1000 * 30,
  })
}
