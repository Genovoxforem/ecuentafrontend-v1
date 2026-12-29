import { InventoryCreateForm } from '../../features/warehouses/components/InventoryCreateForm'
import { InventoryListPage } from '../../features/warehouses/components/InventoryListPage'
import { InventoryCardPage } from '../../features/warehouses/components/InventoryCardPage'

export function InventoryCreateModule() {
  return <InventoryCreateForm />
}
export function InventoryListModule() {
  return <InventoryListPage />
}
export function InventoryDetailModule() {
  return <InventoryCardPage />
}
