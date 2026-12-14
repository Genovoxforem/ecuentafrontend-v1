import { AssignView, PlacementsView, RacksView, ShelvesView } from '../../features/warehouses/components/RackViews'

// The four Racks menu entries open the live Racks module's four tabs (custom/racks/racksindex.php).
export function RacksAreaModule() {
  return <RacksView />
}
export function ShelvesModule() {
  return <ShelvesView />
}
export function RacksListModule() {
  return <PlacementsView />
}
export function ProductRackAssignModule() {
  return <AssignView />
}
