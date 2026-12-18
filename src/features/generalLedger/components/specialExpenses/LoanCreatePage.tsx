import { HandCoins } from 'lucide-react'
import { ROUTES } from '../../../../routes'
import { saveLoan } from '../../specialPaymentsSave'
import { loadLoanForm } from '../../specialMetaFapi'
import { JsonFormPage } from '../JsonFormPage'

// The "New loan" form (classic loan/card.php?action=create) on loan/fapi: the choices come from meta.php (bank accounts, accounting accounts and their
// defaults 2100 / 2047 / 2045), Save posts loan.php?action=create (the write is NOT verified on a live backend). Labels as the live form.
// Used by General Ledger > Loans and Banking > Employee Loans > New loans; redirectTo = the list it came from.
export function LoanCreatePage({ redirectTo = ROUTES.ledgerEmployeeLoansList }: { redirectTo?: string }) {
  return (
    <JsonFormPage
      load={loadLoanForm}
      save={saveLoan}
      icon={HandCoins}
      title="New Loan"
      queryKey="/loan/card.php"
      redirectTo={redirectTo}
      fields={[
        { name: 'label', label: 'Label', required: true },
        { name: 'accountid', label: 'Account', required: true },
        { name: 'capital', label: 'Principal amount', required: true },
        { name: 'nbterm', label: 'Number of terms', required: true },
        { name: 'start', label: 'Start date', kind: 'date', required: true },
        { name: 'end', label: 'Validation Date', kind: 'date', required: true },
        { name: 'ratetype', label: 'Interest Type', kind: 'radio', required: true },
        { name: 'rate', label: 'Percentage/Total Sum', required: true },
        { name: 'slot', label: 'Slot' },
        { name: 'receipt', label: 'Receipt' },
        { name: 'projectid', label: 'Project' },
        { name: 'insurance_amount', label: 'Insurance/Additional Charges' },
        { name: 'accountancy_account_capital', label: 'Accounting account capital', required: true },
        { name: 'accountancy_account_insurance', label: 'Accounting account insurance', required: true },
        { name: 'accountancy_account_interest', label: 'Accounting account interest', required: true },
        { name: 'note_private', label: 'Note (private)', kind: 'textarea' },
        { name: 'note_public', label: 'Note (public)', kind: 'textarea' },
      ]}
    />
  )
}
