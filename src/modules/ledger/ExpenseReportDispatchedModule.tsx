import { BindingWorkspacePage } from '../../features/generalLedger/components/binding/BindingWorkspacePage'

// Live "Dispatched" opens the same accountancy/workspace/index.php#/binding/... as the other binding entries, on its "To bind" tab (29 Dec 2026).
export function ExpenseReportDispatchedModule() {
  return <BindingWorkspacePage key="expense-dispatched" kind="expense" initialTab="toBind" />
}
