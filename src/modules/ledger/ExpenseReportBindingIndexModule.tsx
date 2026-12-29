import { BindingWorkspacePage } from '../../features/generalLedger/components/binding/BindingWorkspacePage'

// Live (newecuenta, 29 Dec 2026): the menu entry opens the accounting workspace binding view (accountancy/workspace #/binding/...) on its
// "To bind" tab, the same as its ToDispatch child; the old overview page is no longer on live.
export function ExpenseReportBindingIndexModule() {
  return <BindingWorkspacePage key="expense-toBind" kind="expense" initialTab="toBind" />
}
