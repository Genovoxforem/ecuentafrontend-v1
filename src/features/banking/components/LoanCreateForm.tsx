import { ROUTES } from '../../../routes'
import { LoanCreatePage } from '../../generalLedger/components/specialExpenses/LoanCreatePage'

// Banking > Employee Loans > New loans: the same "New loan" form as General Ledger, on loan/fapi/form_options.php (choices, API #673) and
// create.php (save with confirm:true, API #675, not verified on a live backend). Both are new in round 20 (BUG-239).
// After saving it returns to the Banking loan list.
export function LoanCreateForm() {
  return <LoanCreatePage redirectTo={ROUTES.bankingLoanList} />
}
