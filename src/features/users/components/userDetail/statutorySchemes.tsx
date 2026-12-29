import { Landmark, Save } from 'lucide-react'
import { ruleBasis, ruleCeiling, ruleRate, ruleSide, useUserStatutory } from '../../userStatutory.data'
import { InfoCard, inputCls } from './UserDetailShared'

// HR / Bank "Statutory schemes" block, laid out as the live user profile (read 21 Dec 2026, user 1): country and currency badge, payslip header
// line, then one block per scheme with its rules table and the member no. / provider / notes fields. The data is userprofile/fapi/statutory.php.
// That API has no write action, so the fields are read-only and the save button is disabled (live saves them through its session-only API).
const NO_WRITER = 'Not available: userprofile/fapi/statutory.php has no save action yet'

export function StatutorySchemes({ userId }: { userId: string | undefined }) {
  const { data, isLoading, isError } = useUserStatutory(userId)

  const badge = data && [data.countryLabel, data.currency].filter(Boolean).join(' · ')

  return (
    <InfoCard
      icon={Landmark}
      title="Statutory schemes"
      subtitle="Social security, health and tax rules that apply to this employee"
      action={badge ? <span className="shrink-0 rounded-full bg-brand/10 px-2.5 py-0.5 text-xs font-semibold text-brand">{badge}</span> : undefined}
    >
      {isLoading ? (
        <p className="text-sm text-text-faint">Loading statutory schemes…</p>
      ) : isError || !data ? (
        <p className="text-sm text-text-faint">Statutory schemes could not be loaded.</p>
      ) : !data.installed ? (
        <p className="text-sm text-text-faint">The statutory module is not installed.</p>
      ) : data.schemes.length === 0 ? (
        <p className="text-sm text-text-faint">No statutory schemes for this employee.</p>
      ) : (
        <div className="space-y-5">
          {data.employeeNo && (
            <p className="text-xs text-text-muted">
              Payslip header: Employee no. <span className="font-semibold text-text!">{data.employeeNo}</span>
            </p>
          )}
          {data.schemes.map((s) => (
            <section key={s.code} aria-label={s.name} className="space-y-2">
              <h4 className="flex flex-wrap items-center gap-2 text-sm font-semibold text-text!">
                {s.name}
                <span className="rounded bg-surface-hover px-1.5 py-0.5 text-[11px] font-semibold text-text-muted">{s.code}</span>
                {s.is_tax && <span className="rounded bg-warning-bg px-1.5 py-0.5 text-[11px] font-semibold text-warning-fg">Progressive tax</span>}
              </h4>
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-surface text-left text-xs text-text-faint">
                      <th className="px-3 py-2 font-medium">Rule</th>
                      <th className="px-3 py-2 font-medium">Side</th>
                      <th className="px-3 py-2 font-medium">Rate</th>
                      <th className="px-3 py-2 font-medium">Monthly Ceiling</th>
                      <th className="px-3 py-2 font-medium">Basis</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.rules.map((r) => (
                      <tr key={r.code} className="border-b border-border last:border-0">
                        <td className="px-3 py-2 text-text!">
                          {r.name} <span className="text-xs text-text-faint">{r.code}</span>
                        </td>
                        <td className="px-3 py-2">
                          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${r.applies_to === 'employer' ? 'bg-warning-bg text-warning-fg' : 'bg-info-bg text-info-fg'}`}>{ruleSide(r)}</span>
                        </td>
                        <td className="px-3 py-2 text-text-muted">{ruleRate(r) || '—'}</td>
                        <td className="px-3 py-2 text-text-muted">{ruleCeiling(r, data.currency) || '—'}</td>
                        <td className="px-3 py-2 text-text-muted">{ruleBasis(r) || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
                <label className="text-xs text-text-faint">
                  Member / registration no. ({s.id_label})
                  <input readOnly value={s.member.member_number} placeholder="e.g. scheme member number" className={`${inputCls} mt-1`} />
                </label>
                <label className="text-xs text-text-faint">
                  Provider / authority
                  <input readOnly value={s.member.provider} placeholder="e.g. insurer, authority office" className={`${inputCls} mt-1`} />
                </label>
                <label className="text-xs text-text-faint">
                  Notes
                  <input readOnly value={s.member.notes} className={`${inputCls} mt-1`} />
                </label>
                <button type="button" disabled title={NO_WRITER} aria-label={`Save ${s.name}`} className="inline-flex h-[34px] items-center justify-center rounded-lg bg-neutral-bg px-3 text-text-faint cursor-not-allowed">
                  <Save size={14} />
                </button>
              </div>
            </section>
          ))}
        </div>
      )}
    </InfoCard>
  )
}
