import { ZraPurchaseList } from '../../features/zra/components/ZraPurchaseList'

// ZRA > Automatic Purchase = the live "ZRA Purchases" list (fourn/facture/fapi/zra_purchase_list.php source=purchase), since 29 Dec 2026.
export function ZraAutomaticPurchaseModule() {
  return <ZraPurchaseList source="purchase" />
}
