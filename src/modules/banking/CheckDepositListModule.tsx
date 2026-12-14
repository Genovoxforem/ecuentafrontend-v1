import { CheckDepositListPage } from '../../features/banking/components/CheckDepositListPage'

// The classic Check Deposits list (compta/paiement/cheque/list.php) is on compta/paiement/fapi/cheque_deposits.php (`deposits`, with the list's own filters).
export function CheckDepositListModule() {
  return <CheckDepositListPage />
}
