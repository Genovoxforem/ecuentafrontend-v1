import { createContext, useContext, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { FileText, CheckSquare, CalendarDays, CheckCircle2, Circle } from 'lucide-react'
import { fapiGet } from '../../../api/fapiEnvelope'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { ROUTES } from '../../../routes'

// accountancy/index.php — a getting-started wizard (steps 1-9, A-E) that links
// into Setup/Binding pages built elsewhere in this module. Every href below
// was checked against the real page's own links (not assumed from the label
// text), which surfaced two genuine quirks:
//   - STEP 3's "Chart of accounts" link actually points at the same real
//     page as the sidebar's own "Pcg_version" item (admin/account.php), NOT
//     the sidebar's separate "Chart of accounts" leaf (admin/accountjstree.php,
//     a different real page) — mapped to ledgerPcgVersion here.
//   - STEP 2's "Chart of accounts models" is yet another real page
//     (admin/accountmodel.php, distinct from both of the above) — it has its own
//     React page (ChartOfAccountsModelsList) at ROUTES.ledgerChartOfAccountsModels.
// Step D ("Registration in accounting" / "Register transactions in
// accounting") is genuinely plain bold text on the real page too, not a
// link — left as plain text rather than a fabricated route.
function StepLink({ to, children }: { to: string | null; children: ReactNode }) {
  if (!to) return <span className="font-medium text-text!">{children}</span>
  return (
    <Link to={to} className="font-medium text-brand hover:underline">
      {children}
    </Link>
  )
}

// accountancy/fapi/area.php (read 28 Nov 2026 on newecuenta with the API key): the same 9 setup steps, each with done (true / false, or null when it
// cannot be measured) and a short detail ("11 active", "0 accounts"), plus progress {done, measurable, total}. The classic page has no done marks;
// they are shown here as a checklist next to the classic wording. Without an answer the page is the classic text alone.
interface AreaStep {
  step: number | string
  key: string
  title: string
  done: boolean | null
  detail?: string
}
interface AreaAnswer {
  steps: AreaStep[]
  progress: { done: number; measurable: number; total: number }
}
const StepStatus = createContext<Record<string, AreaStep>>({})

function Step({ id, children }: { id: string; children: ReactNode }) {
  const st = useContext(StepStatus)[id]
  return (
    <p className="text-sm text-text-muted">
      {st && st.done !== null && (
        <span className={`mr-1.5 inline-flex translate-y-0.5 ${st.done ? 'text-success' : 'text-text-faint'}`} title={st.done ? 'Done' : 'Not done yet'}>
          {st.done ? <CheckCircle2 size={14} /> : <Circle size={14} />}
        </span>
      )}
      <span className="font-semibold text-text!">STEP {id}:</span> {children}
      {st?.detail && <span className="ml-1.5 rounded bg-surface-2 px-1.5 py-0.5 text-xs text-text-faint">{st.detail}</span>}
    </p>
  )
}

export function AccountingAreaPage() {
  const { data } = useQuery({ queryKey: ['generalLedger', 'area'], queryFn: () => fapiGet<AreaAnswer>('/accountancy/fapi/area.php'), staleTime: 60_000, retry: false })
  const byStep = Object.fromEntries((data?.steps ?? []).map((s) => [String(s.step), s]))
  return (
    <StepStatus.Provider value={byStep}>
    <div className="space-y-4">
      <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
        <FileText size={20} className="text-brand" /> Accounting Area
      </h2>
      {data?.progress && (
        <p className="text-sm text-text-muted">
          Setup progress: <span className="font-semibold text-text!">{data.progress.done}</span> of {data.progress.measurable} checkable steps done ({data.progress.total} steps in all).
        </p>
      )}

      <p className="text-sm text-text-muted">Usage of the accountancy module is done in several step:</p>

      <Card className="!h-auto gap-3">
        <h3 className="flex items-center gap-2 font-semibold text-text!">
          <CheckSquare size={16} className="text-brand" /> The following actions are usually executed one time only, or once per year...
        </h3>

        <div className="space-y-2 border-t border-border pt-3">
          <Step id="1">
            Create or check content of your journal list from menu Setup - <StepLink to={ROUTES.ledgerAccountingJournals}>Accounting journals</StepLink>
          </Step>
          <Step id="2">
            Check that a model of chart of account exists or create one from menu Setup -{' '}
            <StepLink to={ROUTES.ledgerChartOfAccountsModels}>Chart of accounts models</StepLink>
          </Step>
          <Step id="3">
            Select and/or complete your chart of account from menu Setup - <StepLink to={ROUTES.ledgerPcgVersion}>Chart of accounts</StepLink>
          </Step>
        </div>

        <p className="text-sm text-text-muted border-t border-border pt-3">
          Next steps should be done to save you time in future by suggesting you the correct default accounting account when making the journalization
          (writing record in Journals and General ledger)
        </p>

        <div className="space-y-2">
          <Step id="4">
            Define default accounting accounts. For this, use the menu entry Setup - <StepLink to={ROUTES.ledgerDefaultAccounts}>Default accounts</StepLink>.
          </Step>
          <Step id="5">
            Define accounting accounts and journal code for each bank and financial accounts. For this, use the menu entry Setup -{' '}
            <StepLink to={ROUTES.ledgerBankAccountsSetup}>Bank accounts</StepLink>.
          </Step>
          <Step id="6">
            Define accounting accounts for each VAT Rates. For this, use the menu entry Setup - <StepLink to={ROUTES.ledgerVatAccounts}>Vat accounts</StepLink>
            .
          </Step>
          <Step id="7">
            Define default accounting accounts for special expenses (miscellaneous taxes). For this, use the menu entry Setup -{' '}
            <StepLink to={ROUTES.ledgerTaxAccounts}>Tax accounts</StepLink>.
          </Step>
          <Step id="8">
            Define default accounting accounts for each type of expense report. For this, use the menu entry Setup -{' '}
            <StepLink to={ROUTES.ledgerExpenseReportAccounts}>Expense report accounts</StepLink>.
          </Step>
          <Step id="9">
            Define accounting accounts on your products/services. For this, use the menu entry Setup -{' '}
            <StepLink to={ROUTES.ledgerProductAccounts}>Products accounts</StepLink>.
          </Step>
        </div>
      </Card>

      <Card className="!h-auto gap-3">
        <h3 className="flex items-center gap-2 font-semibold text-text!">
          <CalendarDays size={16} className="text-brand" /> The following actions are usually executed every month, week or day for very large companies...
        </h3>

        <div className="space-y-2 border-t border-border pt-3">
          <Step id="A">
            Check the binding between existing Customer invoices lines and accounting account is done, so application will be able to journalize
            transactions in Ledger in one click. Complete missing bindings. For this, use the menu entry Transfer in accounting -{' '}
            <StepLink to={ROUTES.ledgerCustomerBindingIndex}>Customer invoice binding</StepLink>.
          </Step>
          <Step id="B">
            Check the binding between existing Vendor invoices lines and accounting account is done, so application will be able to journalize transactions
            in Ledger in one click. Complete missing bindings. For this, use the menu entry Transfer in accounting -{' '}
            <StepLink to={ROUTES.ledgerVendorBindingIndex}>Vendor invoice binding</StepLink>.
          </Step>
          <Step id="C">
            Check the binding between existing Expense reports lines and accounting account is done, so application will be able to journalize transactions
            in Ledger in one click. Complete missing bindings. For this, use the menu entry Transfer in accounting -{' '}
            <StepLink to={ROUTES.ledgerExpenseReportBindingIndex}>Expense report binding</StepLink>.
          </Step>
          <Step id="D">
            Write transactions into the Ledger. For this, go into menu <span className="font-medium text-text!">Transfer in accounting - Registration in
            accounting</span>, and click into button <span className="font-medium text-text!">Register transactions in accounting</span>.
          </Step>
          <Step id="E">Add or edit existing transactions and generate reports and exports.</Step>
        </div>
      </Card>
    </div>
    </StepStatus.Provider>
  )
}
