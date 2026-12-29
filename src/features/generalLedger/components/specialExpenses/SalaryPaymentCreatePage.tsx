import { Banknote } from 'lucide-react'
import { ROUTES } from '../../../../routes'
import { saveSalaryPayment } from '../../specialPaymentsSave'
import { loadSalaryForm } from '../../specialMetaFapi'
import { JsonFormPage } from '../JsonFormPage'

// salaries/card.php?action=create — the real "New payment - salaries" form;
// Save posts action=add and the backend redirects to the new payment.
export function SalaryPaymentCreatePage() {
  return (
    <JsonFormPage
      load={loadSalaryForm}
      save={saveSalaryPayment}
      icon={Banknote}
      title="New salary payment"
      queryKey="/salaries/card.php"
      redirectTo={ROUTES.ledgerSalaryList}
      saveAndNew
      // live order and wording (salaries/card.php?action=create, 28 Dec 2026)
      fields={[
        { name: 'datep', label: 'Date of payment', kind: 'date', required: true, now: true },
        { name: 'datev', label: 'Value date', kind: 'date', now: true },
        { name: 'fk_user', label: 'Employee', required: true },
        { name: 'label', label: 'Label', required: true },
        { name: 'datesp', label: 'Date start period', kind: 'date', required: true },
        { name: 'dateep', label: 'Date end period', kind: 'date', required: true },
        { name: 'amount', label: 'Amount', required: true },
        { name: 'accountid', label: 'Bank account', required: true },
        { name: 'paymenttype', label: 'Payment Type', required: true },
        { name: 'num_payment', label: 'Number (Check/Transfer NO)' },
        { name: 'fk_project', label: 'Project' },
      ]}
    />
  )
}
