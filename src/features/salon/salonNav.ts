import { BarChart3, Banknote, CalendarDays, ClipboardList, Clock, CreditCard, Gift, Globe, Layers, LayoutGrid, Monitor, Package, Percent, Scissors, Settings, User, Users, Bell, type LucideIcon } from 'lucide-react'

// The left menu of the classic Salon & Spa app (custom/salon/assets/app.js, NAV and TITLES, read on newecuenta 25 Nov 2026): the groups, the order, the label
// of each entry, the page title and the right that shows it (boot.rights[right], and boot.rights["menu.<id>"] for the per-menu switch of a non-admin).
export interface SalonNavItem {
  id: string
  label: string
  // The page heading (TITLES of the classic app); the menu label when the same.
  title: string
  // Key of boot.rights that must be true.
  right: string
  icon: LucideIcon
  path: string
}
export interface SalonNavGroup {
  label: string
  items: SalonNavItem[]
}

const item = (id: string, label: string, right: string, icon: LucideIcon, title = label): SalonNavItem => ({ id, label, title, right, icon, path: `/salon/${id}` })

export const SALON_NAV: SalonNavGroup[] = [
  {
    label: 'Operations',
    items: [
      item('dashboard', 'Dashboard', 'view', LayoutGrid),
      item('calendar', 'Calendar', 'booking.view', CalendarDays),
      item('reception', 'Reception', 'booking.view', Clock),
      item('bookings', 'Bookings', 'booking.view', ClipboardList),
      item('checkout', 'Checkout', 'payment.take', CreditCard),
      item('invoices', 'Invoices', 'view', Layers),
      item('attendance', 'Clock in / out', 'view', Clock),
    ],
  },
  {
    label: 'Directory',
    items: [
      item('clients', 'Clients', 'view', User),
      item('services', 'Services', 'view', Scissors),
      item('products', 'Products', 'view', Package, 'Products & stock'),
      item('packages', 'Packages', 'view', Gift),
      item('messaging', 'Messaging', 'booking.view', Bell, 'Messaging & waitlist'),
      item('online', 'Online', 'booking.view', Globe, 'Online booking & portal'),
    ],
  },
  {
    label: 'Reports',
    items: [item('reports', 'Reports', 'report.view', BarChart3, 'Reports & analytics'), item('commissions', 'Commissions', 'report.view', Percent), item('payroll', 'Payroll', 'admin.setup', Banknote)],
  },
  {
    label: 'Setup',
    items: [
      item('staff', 'Team', 'admin.setup', Users),
      item('resources', 'Resources', 'admin.setup', Layers),
      item('rosters', 'Rosters & hours', 'admin.setup', Clock),
      item('forms', 'Forms', 'admin.setup', ClipboardList, 'Consultation forms'),
      item('stock', 'Stock', 'admin.setup', Package),
      item('terminals', 'Terminals', 'admin.setup', Monitor),
      item('settings', 'Settings', 'admin.setup', Settings),
    ],
  },
]

export const SALON_PAGE_BY_PATH: Record<string, SalonNavItem> = Object.fromEntries(SALON_NAV.flatMap((g) => g.items).map((i) => [i.path, i]))

// The classic app shows a menu entry when the right is on AND (for a non-admin, menu_mode other than "super") the entry's own switch menu.<id> is on.
export function canSeeSalonItem(rights: Record<string, unknown> | undefined, i: SalonNavItem): boolean {
  if (!rights) return true
  if (!rights[i.right]) return false
  return rights.menu_mode === 'super' || !!rights[`menu.${i.id}`]
}
