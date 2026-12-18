import { BindingWorkspacePage } from '../../features/generalLedger/components/binding/BindingWorkspacePage'

export function ExpenseReportToDispatchModule() {
  return <BindingWorkspacePage key="expense-toBind" kind="expense" initialTab="toBind" />
}
