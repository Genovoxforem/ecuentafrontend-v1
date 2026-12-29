import { useState } from 'react'
import { Wallet2 } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { useBankAccountsDropdown, useChequeArea } from '../banking.queries'

const inputCls = 'text-sm rounded-md border border-input-border bg-input-bg text-text px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand/30'
const nowBtn = 'shrink-0 rounded-md border border-input-border px-3 py-2 text-sm font-medium text-text hover:bg-surface-hover'
const today = () => new Date().toISOString().slice(0, 10)
const selectCls = 'w-full text-sm rounded-md border border-input-border bg-input-bg text-text px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand/30'

// Native replacement for linking out to
// compta/paiement/cheque/card.php?action=new — no JSON API (confirmed by
// reading the PHP source directly). Matches the real page's own layout: a
// check-reception date filter plus a bank account selector, listing checks
// awaiting deposit below.
export function CheckDepositCreateView() {
  const [accountId, setAccountId] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const { data: accounts, isLoading } = useBankAccountsDropdown()
  const area = useChequeArea()
  const awaiting = area.data?.awaitingDeposit ?? 0
  return (
    <div className="space-y-4">
      <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
        <Wallet2 size={20} className="text-brand" /> New Deposit
      </h2>
      <p className="rounded-md border border-brand/30 bg-brand/10 px-4 py-3 text-sm text-brand">Select/filter checks to include in the check deposit receipt and click on "Create".</p>

      <Card className="!h-auto space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-3 items-end">
          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-text-faint">Check reception date</span>
            <div className="flex flex-wrap items-center gap-2">
              <input type="date" aria-label="Check reception date from" value={from} onChange={(e) => setFrom(e.target.value)} className={`${inputCls} w-44`} />
              <button type="button" onClick={() => setFrom(today())} className={nowBtn}>
                Now
              </button>
              <input type="date" aria-label="Check reception date to" value={to} onChange={(e) => setTo(e.target.value)} className={`${inputCls} w-44`} />
              <button type="button" onClick={() => setTo(today())} className={nowBtn}>
                Now
              </button>
            </div>
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-text-faint">Bank account</span>
            <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className={selectCls}>
              <option value="">{isLoading ? 'Loading…' : 'Select a bank account'}</option>
              {accounts?.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.ref ? `${a.ref} - ${a.label}` : a.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button type="button" disabled title="Not available: no API lists the checks awaiting deposit." className="px-4 py-1.5 rounded-md text-sm font-medium bg-brand/50 text-white cursor-not-allowed w-fit">
          Filter
        </button>
        {awaiting > 0 ? (
          <p className="text-sm text-text-faint italic pt-2">{awaiting} check(s) awaiting deposit; their list is not available on this backend yet.</p>
        ) : (
          <p className="text-sm text-text-faint italic pt-2">{area.isLoading ? 'Loading…' : 'No checks awaiting deposit.'}</p>
        )}
      </Card>
    </div>
  )
}
