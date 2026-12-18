import { BindingWorkspacePage } from '../../features/generalLedger/components/binding/BindingWorkspacePage'

export function CustomerToDispatchModule() {
  return <BindingWorkspacePage key="customer-toBind" kind="customer" initialTab="toBind" />
}
