import { useState } from 'react'
import { Scale } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { JsonListPage } from './JsonListPage'
import { loadAccountBalance } from '../balanceFapi'
import { Link } from 'react-router-dom'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { KpiCard } from '../../reports/components/ReportWidgets'

const longDate = (iso: string) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }) : '')

const dateCls = 'h-9 px-3 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30'

// The page sends its date range as three fields per date (…day/…month/…year).
const splitDate = (prefix: string, iso: string): Record<string, string> => {
  const [y, m, d] = iso.split('-')
  return iso ? { [`${prefix}day`]: d, [`${prefix}month`]: m, [`${prefix}year`]: y } : {}
}
const fieldsToIso = (fields: Record<string, string>, prefix: string) => {
  const y = fields[`${prefix}year`]
  return y ? `${y}-${fields[`${prefix}month`]}-${fields[`${prefix}day`]}` : ''
}

// accountancy/fapi/balance.php — the real account balance (debit / credit / balance per
// accounting account, with the totals row). The date range starts at whatever the backend
// defaults to (its current fiscal range) and can be changed. As on the backend page, the account
// and its debit and credit open that account's ledger (debit in red, credit in blue).
export function AccountBalancePage() {
  const [range, setRange] = useState<{ start?: string; end?: string }>({})
  // account range: accountancy/fapi/balance.php narrows by it (the redesigned live page, 16 Dec 2026, has no Journal filter any more)
  const [accounts, setAccounts] = useState({ from: '', to: '' })

  const ledgerLink = (row: { text: string }[]): string | null => {
    const code = row[0]?.text.match(/^(\S+)\s+-/)?.[1] ?? row[0]?.text.match(/^\S+/)?.[0]
    if (!code) return null
    const params = new URLSearchParams({ accountCode: code })
    if (range.start) params.set('dateStart', range.start)
    if (range.end) params.set('dateEnd', range.end)
    return `${ROUTES.ledgerByAccount}?${params.toString()}`
  }

  return (
    <JsonListPage
      icon={Scale}
      title="Account balance"
      queryKey="/accountancy/bookkeeping/balance.php"
      load={loadAccountBalance}
      fixedParams={{ ...splitDate('date_start', range.start ?? ''), ...splitDate('date_end', range.end ?? ''), account_start: accounts.from, account_end: accounts.to }}
      linkFor={(header, _cell, row) => {
        const to = ledgerLink(row)
        if (!to) return null
        if (/^debit$/i.test(header)) return { to, className: 'text-danger' }
        if (/^credit$/i.test(header)) return { to, className: 'text-brand' }
        return /^(accounting )?account$/i.test(header) ? to : null
      }}
      summary={(table) => {
        // the live cards (16 Dec 2026): the counts and totals of the accounts in view
        const t = table.totals[0] ?? []
        // live prints 0.00, not -0.00
        const balance = (t[3]?.text ?? '').replace(/^-(0(\.0+)?)$/, '$1')
        const start = range.start ?? fieldsToIso(table.fields, 'date_start')
        const end = range.end ?? fieldsToIso(table.fields, 'date_end')
        return (
          <div className="mb-3 space-y-2">
            <BannerNote>Debit, credit and balance per general-ledger account for the selected period.</BannerNote>
            <div className="flex justify-end">
              <Link to={ROUTES.ledgerByAccount} className="text-sm text-brand hover:underline">
                General ledger ↗
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <KpiCard label="Accounts" value={table.rows.length} sub="in this view" tone="blue" />
              <KpiCard label="Debit" value={t[1]?.text ?? ''} sub="all visible accounts" tone="rose" />
              <KpiCard label="Credit" value={t[2]?.text ?? ''} sub="all visible accounts" tone="green" />
              <KpiCard label="Balance" value={balance} sub={/^-?0(\.0+)?$/.test(balance.replace(/[^\d.-]/g, '')) ? 'Period balanced' : undefined} tone="amber" />
            </div>
            {start && end && <p className="text-sm text-text-muted">Period {longDate(start)} → {longDate(end)}</p>}
          </div>
        )
      }}
      toolbar={(table) => (
        <>
          <label className="flex items-center gap-1.5 text-sm text-text-muted">
            Date from
            <input
              type="date"
              value={range.start ?? fieldsToIso(table.fields, 'date_start')}
              onChange={(e) => setRange((r) => ({ ...r, start: e.target.value, end: r.end ?? fieldsToIso(table.fields, 'date_end') }))}
              className={dateCls}
            />
          </label>
          <label className="flex items-center gap-1.5 text-sm text-text-muted">
            Date to
            <input
              type="date"
              value={range.end ?? fieldsToIso(table.fields, 'date_end')}
              onChange={(e) => setRange((r) => ({ ...r, end: e.target.value, start: r.start ?? fieldsToIso(table.fields, 'date_start') }))}
              className={dateCls}
            />
          </label>
          <label className="flex items-center gap-1.5 text-sm text-text-muted">
            Account from
            <input value={accounts.from} onChange={(e) => setAccounts((a) => ({ ...a, from: e.target.value }))} placeholder="Account no. or name…" aria-label="Account from" className={`${dateCls} w-48`} />
          </label>
          <label className="flex items-center gap-1.5 text-sm text-text-muted">
            Account to
            <input value={accounts.to} onChange={(e) => setAccounts((a) => ({ ...a, to: e.target.value }))} placeholder="Account no. or name…" aria-label="Account to" className={`${dateCls} w-48`} />
          </label>
        </>
      )}
    />
  )
}
