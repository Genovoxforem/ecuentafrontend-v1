import { WalletCards } from 'lucide-react'
import { ROUTES } from '../../routes'
import type { NavSection } from '../navTypes'

// Mirrors the left menu of newecuenta for mainmenu=installment, renamed "Layby" on the backend (core/fapi/menu.php, checked 3 Dec 2026): Dashboard,
// Layby List, Create Layby, Installment Plans (the plan templates, in Settings), Payments, Reports, Settings. The sidebar shows the backend's own
// labels; this file gives each label its React page (labels are matched by name). Receipts is no longer a menu entry; its page still opens from
// the lists.
export const nav: NavSection = {
  key: 'installment',
  label: 'Layby',
  icon: WalletCards,
  items: [
    { label: 'Dashboard', path: ROUTES.installmentDashboard },
    { label: 'Layby List', path: ROUTES.installmentList },
    { label: 'Create Layby', path: ROUTES.installmentNew },
    { label: 'Installment Plans', path: `${ROUTES.installmentSettings}?tab=plans` },
    { label: 'Payments', path: ROUTES.installmentPayments },
    { label: 'Reports', path: ROUTES.installmentReports },
    { label: 'Settings', path: ROUTES.installmentSettings },
  ],
}
