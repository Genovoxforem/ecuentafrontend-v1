import { BarChart3, Banknote, CalendarDays, ClipboardList, Clock, CreditCard, Globe, Landmark, Layers, LayoutGrid, Package, Percent, Receipt, Scissors, Settings, Store, Tag, User, Users, Bell, type LucideIcon } from 'lucide-react'

// The left menu of the classic Salon & Spa app (custom/salon/assets/app.js, NAV and TITLES, read on newecuenta 25 Nov 2026): the groups, the order, the label
// of each entry, the page title and the right that shows it (boot.rights[right], and boot.rights["menu.<id>"] for the per-menu switch of a non-admin).
export interface SalonNavItem {
  id: string
  label: string
  // The page heading (TITLES of the classic app); the menu label when the same.
  title: string
  // Key of boot.rights that must be true; a list means any of them; '' means no right is needed (the classic app's right: '').
  right: string | string[]
  icon: LucideIcon
  path: string
  // The menu.<key> switch to test when it is not the id (Invoices and ZRA follows the Company setup switch).
  menu?: string
  // Only the main administrator (the classic app tests IS_SUPER, not a right or a menu switch).
  superOnly?: boolean
}
export interface SalonNavGroup {
  label: string
  items: SalonNavItem[]
}

const item = (id: string, label: string, right: string | string[], icon: LucideIcon, title = label): SalonNavItem => ({ id, label, title, right, icon, path: `/salon/${id}` })

// The right lists of the classic app (PR in app.js): the entry shows when any one of them is on.
const R_INVOICES = ['payment.take', 'refund.process', 'cash.session', 'report.view', 'creditnote.create']
const R_CLIENTS = ['booking.view', 'booking.edit', 'customer.create', 'visit.operate', 'visit.own', 'payment.take', 'consultation.view']

export const SALON_NAV: SalonNavGroup[] = [
  {
    label: 'Operations',
    items: [
      item('dashboard', 'Dashboard', 'view', LayoutGrid),
      item('calendar', 'Calendar', 'booking.view', CalendarDays),
      item('reception', 'Reception', 'booking.view', Clock),
      item('bookings', 'Bookings', 'booking.view', ClipboardList),
      item('waitlist', 'Waitlist', '', Users),
      item('checkout', 'Checkout', 'payment.take', CreditCard),
      item('invoices', 'Invoices', 'view', Layers),
      item('creditnotes', 'Credit notes', R_INVOICES, Receipt),
      item('attendance', 'Clock in / out', 'view', Clock),
    ],
  },
  {
    label: 'Directory',
    items: [
      item('clients', 'Clients', 'view', User),
      item('customergroups', 'Customer groups', R_CLIENTS, Percent),
      item('services', 'Services', 'view', Scissors),
      item('products', 'Products', 'view', Package, 'Products & stock'),
      item('purchases', 'Purchases', ['ecuenta.purchase.read', 'ecuenta.vendor.read'], Store),
      item('messaging', 'Messaging', 'booking.view', Bell),
      item('online', 'Online', 'booking.view', Globe, 'Online booking & portal'),
    ],
  },
  {
    label: 'Reports',
    items: [
      item('reports', 'Reports', 'report.view', BarChart3, 'Reports & analytics'),
      item('commissions', 'Commissions', 'report.view', Percent),
      item('bank', 'Bank', 'ecuenta.bank.read', Landmark),
      item('zra', 'ZRA', '', ClipboardList),
    ],
  },
  {
    label: 'Expenses',
    items: [item('expenses', 'Expense reports', 'ecuenta.expense.read', Receipt), item('expensetypes', 'Expense types', '', Tag), item('payroll', 'Payroll', '', Banknote)],
  },
  {
    label: 'Setup',
    items: [
      item('staff', 'Team', '', Users),
      item('resources', 'Resources', '', Layers),
      item('rosters', 'Rosters & hours', '', Clock),
      item('forms', 'Forms', '', ClipboardList, 'Consultation forms'),
      item('stock', 'Stock', '', Package),
      item('settings', 'Settings', '', Settings),
    ],
  },
]

// Pages with no menu entry of their own: they open from Settings > More setup (the classic app shows a "Back to Settings" link on them).
export const SALON_SETUP_PAGES: SalonNavItem[] = [
  item('company', 'Company setup', '', Store),
  { ...item('invoicesetup', 'Invoices and ZRA', '', Layers), menu: 'company' },
  // Live: only the main administrator (boot.user.admin), no menu tick.
  { ...item('adminsetup', 'Admin setup', '', Settings), superOnly: true },
]

export const SALON_PAGE_BY_PATH: Record<string, SalonNavItem> = Object.fromEntries([...SALON_NAV.flatMap((g) => g.items), ...SALON_SETUP_PAGES].map((i) => [i.path, i]))

// The classic app shows a menu entry when the right is on AND (for a non-admin, menu_mode other than "super") the entry's own switch menu.<id> is on.
// `admin` = boot.user.admin: the live app shows an administrator every entry (the key API's boot carries the flag since the backend fix of 22 Dec 2026).
// The server still decides what each screen may read.
export function canSeeSalonItem(rights: Record<string, unknown> | undefined, i: SalonNavItem, admin = false): boolean {
  if (!rights) return true
  if (i.superOnly) return admin
  if (admin) return true
  const needed = Array.isArray(i.right) ? i.right : i.right ? [i.right] : []
  if (needed.length && !needed.some((k) => rights[k])) return false
  return rights.menu_mode === 'super' || !!rights[`menu.${i.menu ?? i.id}`]
}
