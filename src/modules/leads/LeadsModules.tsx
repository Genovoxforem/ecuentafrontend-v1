import { LeadsDashboardPage } from '../../features/leads/components/LeadsDashboardPage'
import { LeadsListPage } from '../../features/leads/components/LeadsListPage'
import { DealsPage } from '../../features/leads/components/DealsPage'
import { ActivitiesPage } from '../../features/leads/components/ActivitiesPage'
import { LeadsCalendarPage } from '../../features/leads/components/LeadsCalendarPage'
import { LeadsSettingsPage } from '../../features/leads/components/LeadsSettingsPage'
import { LeadCardPage } from '../../features/leads/components/LeadCardPage'
import { DealCardPage } from '../../features/leads/components/DealCardPage'

export const LeadsDashboardModule = () => <LeadsDashboardPage />
export const LeadsListModule = () => <LeadsListPage />
export const LeadCardModule = () => <LeadCardPage />
export const DealsModule = () => <DealsPage />
export const DealCardModule = () => <DealCardPage />
export const LeadsActivitiesModule = () => <ActivitiesPage />
export const LeadsCalendarModule = () => <LeadsCalendarPage />
export const LeadsSettingsModule = () => <LeadsSettingsPage />
