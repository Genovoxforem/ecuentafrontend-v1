import { useNavigate } from 'react-router-dom'
import { BarChart3, CalendarDays, ChefHat, CreditCard, Headset, LayoutList, LogIn, LogOut, Moon, PanelLeft, Sun, type LucideIcon } from 'lucide-react'
import { useTheme } from '../../../../context/ThemeContext'
import { useSidebarStyle } from '../../../../context/SidebarStyleContext'
import { ROUTES } from '../../../../routes'

function Item({ icon: Icon, label, onClick, className = '', tone = 'text-brand' }: { icon: LucideIcon; label: string; onClick: () => void; className?: string; tone?: string }) {
  return (
    <button type="button" onClick={onClick} className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm font-semibold text-text hover:bg-surface-alt ${className}`}>
      <Icon size={17} className={`shrink-0 ${tone}`} />
      {label}
    </button>
  )
}

// Phone and tablet only: the top-bar buttons that do not fit there. Each row carries the
// same breakpoint as its button, inverted, so nothing shows twice.
export function MoreMenu({ clockedIn, onOpenPanel, onClose }: { clockedIn: boolean; onOpenPanel: (panel: 'daily-summary' | 'clock') => void; onClose: () => void }) {
  const navigate = useNavigate()
  const { setTheme } = useTheme()
  const { sidebarStyle, setSidebarStyle } = useSidebarStyle()
  const go = (to: string) => {
    onClose()
    navigate(to)
  }

  return (
    <div className="absolute right-0 top-full z-[60] mt-1 max-h-[calc(100vh-5rem)] w-56 overflow-y-auto rounded-lg border border-border bg-surface p-1 shadow-xl">
      <Item icon={BarChart3} label="Daily Summary" onClick={() => onOpenPanel('daily-summary')} />
      <Item icon={CreditCard} label="POS V1" onClick={() => go(ROUTES.pos)} />
      <Item icon={CreditCard} label="POS V2" onClick={() => go(ROUTES.posV2)} />
      <Item icon={ChefHat} label="Kitchen" onClick={() => go(ROUTES.kitchenDashboard)} />
      <Item icon={CalendarDays} label="Events" className="sm:hidden" onClick={() => go(ROUTES.agenda)} />
      <Item icon={Headset} label="Ticket Desk" className="sm:hidden" onClick={() => go(ROUTES.ticketDesk)} />
      <Item
        icon={clockedIn ? LogOut : LogIn}
        tone={clockedIn ? 'text-danger' : 'text-success'}
        label={clockedIn ? 'Clock Out' : 'Clock In'}
        className="sm:hidden"
        onClick={() => onOpenPanel('clock')}
      />
      <Item
        icon={sidebarStyle === 'modern' ? PanelLeft : LayoutList}
        label={sidebarStyle === 'modern' ? 'Legacy sidebar' : 'Modern sidebar'}
        className="md:hidden"
        onClick={() => setSidebarStyle(sidebarStyle === 'modern' ? 'legacy' : 'modern')}
      />
      {/* very narrow phones: the theme switch leaves the bar too */}
      <div className="min-[360px]:hidden">
        <Item icon={Sun} label="Light theme" onClick={() => setTheme('light')} />
        <Item icon={Moon} label="Dark theme" onClick={() => setTheme('dark')} />
        <Item icon={Moon} label="Blue Metal theme" onClick={() => setTheme('blue-metal')} />
      </div>
    </div>
  )
}
