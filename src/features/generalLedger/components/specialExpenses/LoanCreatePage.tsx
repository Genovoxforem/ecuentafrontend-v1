import { HandCoins } from 'lucide-react'
import { ROUTES } from '../../../../routes'
import { saveLoan } from '../../specialPaymentsSave'
import { loadLoanForm } from '../../specialMetaFapi'
import { JsonFormPage } from '../JsonFormPage'

// The "New loan" form (classic loan/card.php?action=create) on loan/fapi: the choices come from form_options.php (API #673: bank accounts, accounting
// accounts and their defaults 2100 / 2047 / 2045, interest types, projects), Save posts create.php with confirm:true (API #675; the write is NOT
// verified on a live backend). Labels as the live form.
// Used by General Ledger > Loans and Banking > Employee Loans > New loans; redirectTo = the list it came from.
export function LoanCreatePage({ redirectTo = ROUTES.ledgerEmployeeLoansList }: { redirectTo?: string }) {
  return (
    <JsonFormPage
      load={loadLoanForm}
      save={saveLoan}
      icon={HandCoins}
      title="New Loan"
      submitLabel="Add"
      queryKey="/loan/card.php"
      redirectTo={redirectTo}
      fields={[
        { name: 'label', label: 'Label', required: true },
        { name: 'accountid', label: 'Account', required: true },
        // live writes this one in lower case
        { name: 'capital', label: 'principal amount', required: true },
        { name: 'nbterm', label: 'Number of terms', required: true },
        { name: 'start', label: 'Start date', kind: 'date', required: true, now: true },
        { name: 'end', label: 'Validation Date', kind: 'date', required: true, now: true },
        { name: 'ratetype', label: 'Interest Type', kind: 'radio', required: true },
        { name: 'rate', label: 'Percentage/Total Sum', required: true },
        { name: 'slot', label: 'Slot' },
        { name: 'receipt', label: 'Receipt' },
        { name: 'projectid', label: 'Project' },
        // live order: the notes come before the insurance and the accounting accounts
        { name: 'note_private', label: 'Note (private)', kind: 'textarea' },
        { name: 'note_public', label: 'Note (public)', kind: 'textarea' },
        { name: 'insurance_amount', label: 'Insurance/Additional Charges' },
        { name: 'accountancy_account_capital', label: 'Accounting account capital', required: true },
        { name: 'accountancy_account_insurance', label: 'Accounting account insurance', required: true },
        { name: 'accountancy_account_interest', label: 'Accounting account interest', required: true },
      ]}
    />
  )
}
