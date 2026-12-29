import { ZraPurchaseWizard } from '../../features/zra/components/ZraPurchaseWizard'

// "Create invoice" of the ZRA Purchases / ASYCUDA Import Invoices lists: the live supplier invoice wizard (?id=), one route per source.
export function ZraPurchaseWizardModule() {
  return <ZraPurchaseWizard source="purchase" />
}

export function AsycudaPurchaseWizardModule() {
  return <ZraPurchaseWizard source="asycuda" />
}
