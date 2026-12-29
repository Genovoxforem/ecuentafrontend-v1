import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// HR / Bank "Statutory schemes" block of the live user profile (userprofile/index.php, read 21 Dec 2026), from userprofile/fapi/statutory.php?id=
// (answered 200 on newecuenta from 21 Dec 2026; it was 404 on 18 Dec). The answer has no write action, so the member numbers are shown, not saved.
export interface StatutoryRule {
  code: string
  name: string
  applies_to: string
  calc_basis: string
  calc_method: string
  rate_pct: number | null
  ceiling: number | null
  excluded: boolean
}

export interface StatutoryScheme {
  code: string
  name: string
  is_tax: boolean
  rules: StatutoryRule[]
  bands: unknown[]
  member: { member_number: string; provider: string; notes: string }
  id_label: string
}

export interface UserStatutory {
  installed: boolean
  canEdit: boolean
  countryLabel: string
  currency: string
  employeeNo: string
  schemes: StatutoryScheme[]
}

interface RawStatutory {
  installed?: boolean
  can_edit?: boolean
  statutory?: {
    country_label?: string
    currency_code?: string
    schemes?: StatutoryScheme[]
    ids?: { employee_no?: string }
  } | null
}

export function useUserStatutory(userId: string | undefined) {
  return useQuery({
    queryKey: ['users', 'profile', Number(userId), 'statutory'],
    queryFn: async (): Promise<UserStatutory> => {
      const d = await fapiGet<RawStatutory>('/userprofile/fapi/statutory.php', { id: Number(userId) })
      const s = d.statutory ?? {}
      return {
        installed: !!d.installed,
        canEdit: !!d.can_edit,
        countryLabel: s.country_label ?? '',
        currency: s.currency_code ?? '',
        employeeNo: s.ids?.employee_no ?? '',
        schemes: s.schemes ?? [],
      }
    },
    enabled: !!userId,
    staleTime: 60_000,
    retry: false,
  })
}

// "Rate" column: live prints "5%" for a percent rule and "Bands" for the progressive PAYE rule.
export function ruleRate(r: StatutoryRule): string {
  if (r.calc_method === 'progressive_bands') return 'Bands'
  return r.rate_pct === null || r.rate_pct === undefined ? '' : `${r.rate_pct}%`
}

// "Monthly Ceiling" column: live prints "ZMW 1,073.9" (no forced decimals) and a dash when there is none.
export function ruleCeiling(r: StatutoryRule, currency: string): string {
  if (r.ceiling === null || r.ceiling === undefined) return ''
  return `${currency} ${r.ceiling.toLocaleString('en-US', { maximumFractionDigits: 2 })}`.trim()
}

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '')

// "Side" (employee / employer) and "Basis" (pensionable / basic / taxable) are printed capitalised on live.
export const ruleSide = (r: StatutoryRule) => cap(r.applies_to)
export const ruleBasis = (r: StatutoryRule) => cap(r.calc_basis)

// The payroll row of the At a glance block. Live reads the session-only userprofile/api/payroll.php?action=summary; the key-authenticated
// userprofile/fapi/payroll.php?action=summary answers the same summary from 21 Dec 2026 ({id, enabled, assignment, currency}). With no assignment
// live prints "Not set up / No active payroll setup" (users 1 and 3). The wording for a user who has an assignment is not verified (no user has one).
export interface PayrollSummary {
  enabled: boolean
  assignment: Record<string, unknown> | null
  currency: string
}

export function useUserPayrollSummary(userId: string | undefined) {
  return useQuery({
    queryKey: ['users', 'profile', Number(userId), 'payrollSummary'],
    queryFn: async (): Promise<PayrollSummary> => {
      const d = await fapiGet<{ enabled?: boolean; assignment?: Record<string, unknown> | null; currency?: string }>('/userprofile/fapi/payroll.php', { id: Number(userId), action: 'summary' })
      return { enabled: !!d.enabled, assignment: d.assignment ?? null, currency: d.currency ?? '' }
    },
    enabled: !!userId,
    staleTime: 60_000,
    retry: false,
  })
}
