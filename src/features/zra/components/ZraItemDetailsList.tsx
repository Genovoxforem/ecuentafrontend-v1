import { ZraGatewayList } from './ZraGatewayList'

// ZRA Item Details (custom/zra/selectItems.php, read through its own data call, see zraItems.data.ts): the business's registered item list, fetched live from the ZRA server.
export function ZraItemDetailsList() {
  return (
    <ZraGatewayList
      kind="items"
      note="Items fetched live from the ZRA server — search by item code or name."
      countLabel="ZRA items"
      countNote="items returned by the ZRA server"
      searchPlaceholder="Item code or name…"
      defaultSort=""
      // the classic empty note (custom/zra/js/select-items.js)
      emptyText="Try a different item code, or fetch again after ZRA updates."
      columns={[
        { label: 'Item Name', key: 'name', sort: 'name' },
        { label: 'Item Code', key: 'code', sort: 'code', mono: true },
        { label: 'Item Class', key: 'cls' },
        { label: 'Item Type', key: 'type' },
        { label: 'Origin', key: 'origin' },
        { label: 'Package Unit', key: 'pkg' },
        { label: 'Quantity Unit', key: 'qtyunit' },
        { label: 'Batch No', key: 'batch' },
        { label: 'Price', key: 'price', sort: 'price', num: true },
        { label: 'Safety Qty', key: 'safety' },
        { label: 'VAT', key: 'vat' },
        { label: 'IPL', key: 'ipl' },
        { label: 'TL', key: 'tl' },
        { label: 'Excise', key: 'excise' },
      ]}
    />
  )
}
