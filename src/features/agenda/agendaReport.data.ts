import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// Agenda > Reporting ("Event reports") from comm/fapi/report.php (built by the backend 30 Nov 2026): the classic comm/action/rapport/index.php query, one row per month with the
// number of agenda events (newest first), with optional year / month filters. Checked live on newecuenta, 30 Nov 2026 against the classic page: the same 3 rows (11/2026 126,
// 10/2026 188, 09/2026 132) and the endpoint's total is 446 (every event). The classic page also has an "Event" action per row that builds a PDF and lists the files already built
// (PDF | Date | Size, empty on newecuenta); the endpoint does not reproduce that writer / file surface, so the action stays inert.
export interface AgendaReportRow {
  period: string
  month: number
  year: number
  count: number
}

interface FapiAgendaReport {
  items: AgendaReportRow[]
  total?: number
}

export function useAgendaReport() {
  return useQuery({
    queryKey: ['agenda', 'report'],
    queryFn: async (): Promise<AgendaReportRow[]> => (await fapiGet<FapiAgendaReport>('/comm/fapi/report.php')).items ?? [],
    staleTime: 30_000,
  })
}
