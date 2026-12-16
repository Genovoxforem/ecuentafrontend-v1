import {
  DirectDebitAreaPage,
  DirectDebitNewPage,
  DirectDebitOrdersPage,
  DirectDebitRejectsPage,
  DirectDebitRequestsPage,
  DirectDebitStatsPage,
} from '../../features/banking/components/DirectDebitPages'
import { WithdrawalReceiptsView } from '../../features/banking/components/WithdrawalReceiptsView'
import { StripePayoutsPage, StripeTransactionsPage } from '../../features/banking/components/StripePages'

export const DirectDebitAreaModule = () => <DirectDebitAreaPage />
export const DirectDebitNewModule = () => <DirectDebitNewPage />
// The classic "Direct Debit orders" (prelevement/bons.php) is the list of withdrawal receipts (bons.php fapi). The order LINES are the classic
// "Direct Debit order lines" (prelevement/list.php), below.
export const DirectDebitReceiptsModule = () => <WithdrawalReceiptsView />
export const DirectDebitOrdersModule = () => <DirectDebitOrdersPage />
export const DirectDebitRequestsModule = () => <DirectDebitRequestsPage />
export const DirectDebitRejectsModule = () => <DirectDebitRejectsPage />
export const DirectDebitStatsModule = () => <DirectDebitStatsPage />
export const StripeTransactionsModule = () => <StripeTransactionsPage />
export const StripePayoutsModule = () => <StripePayoutsPage />
