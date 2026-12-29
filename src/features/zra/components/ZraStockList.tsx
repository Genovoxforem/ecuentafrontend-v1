import { ZraVsdcList } from './ZraVsdcList'

// ZRA Stock List: the live custom/zra/stocklist.php (redesigned, read 28 Dec 2026) on custom/zra/fapi/zra_vsdc_list.php?kind=stock (ZraVsdcList.tsx).
// Read by GET: the old page asked ZRA by POST (custom/zra/fapi/stocklist.php) every time it opened.
export function ZraStockList() {
  return <ZraVsdcList kind="stock" />
}
