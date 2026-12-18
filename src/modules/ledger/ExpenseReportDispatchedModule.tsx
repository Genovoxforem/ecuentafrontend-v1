import { BindingWorkspacePage } from '../../features/generalLedger/components/binding/BindingWorkspacePage'

export function ExpenseReportDispatchedModule() {
  return <BindingWorkspacePage key="expense-bound" kind="expense" initialTab="bound" />
}
