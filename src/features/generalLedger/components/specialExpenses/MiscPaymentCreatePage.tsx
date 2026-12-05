import { useSearchParams } from 'react-router-dom'
import { Coins } from 'lucide-react'
import { ROUTES } from '../../../../routes'
import { saveVariousPayment } from '../../specialPaymentsSave'
import { loadVariousPaymentForm } from '../../specialMetaFapi'
import { useVariousPayment, type VariousPayment } from '../../variousPayment.queries'
import { LegacyErrorCard, LegacyLoadingCard } from '../../../products/components/LegacyReportStates'
import { JsonFormPage } from '../JsonFormPage'

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const s = (v: unknown) => (v === null || v === undefined ? '' : String(v))

// The classic card's Clone (compta/bank/various_payment/card.php?action=create&clone=1): a new payment with the copied payment's label, amount,
// bank account, payment type, number, accounts, direction and project, dated today. Nothing is written until Save, like any new payment (BUG-51).
function cloneValues(p: VariousPayment): Record<string, string> {
  return {
    datep: today(),
    datev: today(),
    label: p.label ?? '',
    amount: s(Math.abs(Number(p.amount) || 0)),
    accountid: s(p.fk_account ?? p.bank_account?.id),
    paymenttype: s(p.payment_type_id),
    num_payment: s(p.num_payment),
    accountancy_code: s(p.accountancy_code),
    subledger_account: s(p.subledger_account),
    sens: s(p.sens),
    fk_project: s(p.fk_project),
  }
}

// compta/bank/various_payment/card.php?action=create — the real "New
// miscellaneous payment" form; Save posts action=add and the backend
// redirects to the new payment. ?clone=<id> opens it filled from that payment.
export function MiscPaymentCreatePage() {
  const [params] = useSearchParams()
  const cloneId = params.get('clone') ?? undefined
  const source = useVariousPayment(cloneId)
  if (cloneId && source.isLoading) return <LegacyLoadingCard label="Loading the payment to clone..." />
  if (cloneId && (source.isError || !source.data))
    return <LegacyErrorCard title="Couldn't load the payment to clone" message={source.error instanceof Error ? source.error.message : 'Unknown error.'} onRetry={() => source.refetch()} />
  return (
    <JsonFormPage
      load={loadVariousPaymentForm}
      save={saveVariousPayment}
      icon={Coins}
      title={cloneId ? 'Clone Miscellaneous Payment' : 'New Miscellaneous Payment'}
      queryKey={cloneId ? `/compta/bank/various_payment/card.php?clone=${cloneId}` : '/compta/bank/various_payment/card.php'}
      redirectTo={ROUTES.ledgerMiscPaymentsList}
      initial={source.data ? cloneValues(source.data) : undefined}
      fields={[
        { name: 'datep', label: 'Date of payment', kind: 'date', required: true },
        { name: 'datev', label: 'Value date', kind: 'date' },
        { name: 'label', label: 'Label', required: true },
        { name: 'amount', label: 'Amount', required: true },
        { name: 'accountid', label: 'Bank account', required: true },
        { name: 'multicurrency_code', label: 'Currency' },
        { name: 'paymenttype', label: 'Payment type', required: true },
        { name: 'num_payment', label: 'Number' },
        { name: 'accountancy_code', label: 'Account' },
        { name: 'subledger_account', label: 'Subledger account' },
        { name: 'sens', label: 'Direction', required: true },
        { name: 'fk_project', label: 'Project' },
      ]}
    />
  )
}
