import { ZraGatewayList } from './ZraGatewayList'

// ZRA RRP Item Details (custom/zra/selectrrpItems.php, read through its own data call, see zraItems.data.ts): the recommended retail price list, fetched live from the ZRA server.
export function ZraRrpItemsList() {
  return (
    <ZraGatewayList
      kind="rrp"
      note="RRP items fetched live from the ZRA server."
      countLabel="RRP items"
      countNote="items returned by the ZRA server"
      searchPlaceholder="Search manufacturer, item…"
      defaultSort="date"
      columns={[
        { label: 'Manufacturer TPIN', key: 'tpin', mono: true },
        { label: 'Manufacturer Name', key: 'manufacturer', sort: 'manufacturer' },
        { label: 'Item Code', key: 'code', sort: 'code', mono: true },
        { label: 'Item Class', key: 'cls' },
        { label: 'Item Name', key: 'name', sort: 'name' },
        { label: 'Origin', key: 'origin' },
        { label: 'Package Unit', key: 'pkg' },
        { label: 'Quantity Unit', key: 'qtyunit' },
        { label: 'RRP', key: 'rrp', sort: 'rrp', num: true },
      ]}
    />
  )
}
