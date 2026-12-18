import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { fetchAllPages } from '../../api/fapiRow'
import { ROUTES } from '../../routes'
import { loadBindableAccounts } from './bindingFapi'

// The lines of the live Accounting Workspace's binding tabs, read from accountancy/fapi/binding_customer.php, binding_vendor.php and
// binding_expensereport.php (action=to_dispatch | dispatched). All lines are read so the month bars and filters cover every one.

export type BindingKind = 'customer' | 'vendor' | 'expense'

export const BINDING_KINDS: Record<BindingKind, { file: string; party: string; lines: string; documentRoute: string }> = {
  customer: { file: '/accountancy/fapi/binding_customer.php', party: 'Customer', lines: 'Customer invoice lines', documentRoute: ROUTES.invoiceDetail },
  vendor: { file: '/accountancy/fapi/binding_vendor.php', party: 'Vendor', lines: 'Vendor invoice lines', documentRoute: ROUTES.vendorInvoiceDetail },
  expense: { file: '/accountancy/fapi/binding_expensereport.php', party: 'Employee', lines: 'Expense report lines', documentRoute: ROUTES.expenseReportDetail },
}

interface RawLine {
  lineId: number
  invoiceId?: number
  invoiceRef?: string
  invoiceRefSupplier?: string
  reportId?: number
  reportRef?: string
  date: string | null
  thirdParty?: string
  employee?: string
  country?: string | null
  productRef?: string | null
  productName?: string | null
  feeType?: string | null
  description?: string | null
  amount: number
  taxRate: number
  selectedAccount?: number | string | null
  suggestedAccountId?: number | null
  suggestedAccountLabel?: string
  suggestedAccount?: string
  account?: string | number
}

export interface BindingLine {
  id: string
  documentId: string
  ref: string
  date: string
  party: string
  country: string
  code: string
  name: string
  description: string
  amount: number
  vat: number
  selected: string
  suggestedLabel: string
  account: string
}

export function mapBindingLine(i: RawLine): BindingLine {
  const selected = i.selectedAccount == null ? '' : String(i.selectedAccount)
  return {
    id: String(i.lineId),
    documentId: String(i.invoiceId ?? i.reportId ?? ''),
    ref: i.invoiceRefSupplier || i.invoiceRef || i.reportRef || '',
    date: (i.date ?? '').slice(0, 10),
    party: i.thirdParty ?? i.employee ?? '',
    country: i.country ?? '',
    code: i.productRef ?? i.feeType ?? '',
    name: i.productName ?? '',
    description: i.description ?? '',
    amount: Number(i.amount) || 0,
    vat: Number(i.taxRate) || 0,
    selected,
    suggestedLabel: i.suggestedAccountLabel ?? i.suggestedAccount ?? '',
    account: i.account == null ? '' : String(i.account),
  }
}

function useLines(kind: BindingKind, action: 'to_dispatch' | 'dispatched') {
  return useQuery({
    queryKey: ['generalLedger', 'bindingWorkspace', kind, action],
    queryFn: async () => {
      const items = await fetchAllPages<RawLine>((page) => fapiGet<{ items?: RawLine[]; pagination?: { pages?: number } }>(BINDING_KINDS[kind].file, { action, limit: 500, page }))
      return items.map(mapBindingLine)
    },
    staleTime: 0,
  })
}

export function useBindingWorkspace(kind: BindingKind) {
  const toBind = useLines(kind, 'to_dispatch')
  const bound = useLines(kind, 'dispatched')
  const accounts = useQuery({ queryKey: ['generalLedger', 'bindableAccounts'], queryFn: loadBindableAccounts, staleTime: 1000 * 60 })
  return { toBind, bound, accounts }
}
