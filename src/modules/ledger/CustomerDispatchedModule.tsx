import { BindingWorkspacePage } from '../../features/generalLedger/components/binding/BindingWorkspacePage'

export function CustomerDispatchedModule() {
  return <BindingWorkspacePage key="customer-bound" kind="customer" initialTab="bound" />
}
