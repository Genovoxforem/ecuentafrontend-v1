import { ROUTES } from '../../../routes'
import { LoanCreatePage } from '../../generalLedger/components/specialExpenses/LoanCreatePage'

// Banking > Employee Loans > New loans: the same "New loan" form as General Ledger, on loan/fapi/meta.php (choices) and loan.php?action=create
// (save, not verified on a live backend). It was a disabled placeholder while loan/fapi had no form API (BUG-239); meta.php answers since 15 Dec 2026.
// After saving it returns to the Banking loan list.
export function LoanCreateForm() {
  return <LoanCreatePage redirectTo={ROUTES.bankingLoanList} />
}
