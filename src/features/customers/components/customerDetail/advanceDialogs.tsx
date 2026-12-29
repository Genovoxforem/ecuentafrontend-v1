import { useState } from 'react'
import { X, Plus, LoaderCircle, BadgeDollarSign } from 'lucide-react'
import { formatMoney } from '../../../../utils/format'
import { useAdvanceForm, useCustomerAdvances, useSaveAdvance, type AdvanceForm } from '../../customerMoney.data'

// The two advance dialogs of the live Customer tab (societe/assets/js/components/payment-modal.js, read on newecuenta 28 Dec 2026):
// "List" opens "Advance Payments" (Ref, Date, Payment Mode, Amount, Used, Remaining, Note; footer "Add advance payment" + Close), and
// "Add advance" opens the payment form titled "Advance Payment - <name>" with Date Payment, Date Value, Label, Amount, Bank Account, Payment
// Mode, Number, Account, Subledger, Sens and Project, then the advance list under it. Reads: societe/fapi/customer.php?action=advances and
// societe/fapi/payment.php?ptype=advance. Saving posts societe/fapi/payment.php (API #677); that write was not run on the live server.

const inputCls = 'w-full rounded-md border border-input-border bg-input-bg px-3 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30 disabled:opacity-70'
const btn = 'inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover'
const btnPrimary = 'inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60'
const today = () => new Date().toISOString().slice(0, 10)

function Shell({ title, icon, onClose, footer, children }: { title: string; icon?: React.ReactNode; onClose: () => void; footer: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-lg border border-border bg-surface shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-text!">
            {icon}
            {title}
          </h3>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-md p-1 text-text-faint hover:bg-surface-hover hover:text-text">
            <X size={16} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        <div className="flex justify-end gap-2 border-t border-border px-5 py-3">{footer}</div>
      </div>
    </div>
  )
}

function AdvanceTable({ socid }: { socid: string }) {
  const { data, isLoading, isError, error } = useCustomerAdvances(socid)
  if (isLoading) return <p className="text-sm text-text-faint">Loading…</p>
  if (isError) return <p role="alert" className="text-sm text-danger">{error instanceof Error ? error.message : 'Unable to load advance payments'}</p>
  const rows = data?.rows ?? []
  if (!rows.length) return <p className="mb-0 text-sm text-text-muted">No advance payments found.</p>
  const th = 'px-3 py-2 text-left text-xs font-semibold text-text-muted'
  const td = 'px-3 py-2 text-sm text-text'
  return (
    <div className="overflow-x-auto rounded-md border border-border">
      <table className="w-full">
        <thead className="bg-surface-alt">
          <tr>
            <th scope="col" className={th}>Ref</th>
            <th scope="col" className={th}>Date</th>
            <th scope="col" className={th}>Payment Mode</th>
            <th scope="col" className={`${th} text-right`}>Amount</th>
            <th scope="col" className={`${th} text-right`}>Used</th>
            <th scope="col" className={`${th} text-right`}>Remaining</th>
            <th scope="col" className={th}>Note</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-border">
              <td className={td}>{r.ref || `ADV-${r.id}`}</td>
              <td className={td}>{r.date || '-'}</td>
              <td className={td}>{r.payment_mode || '-'}</td>
              <td className={`${td} text-right`}>{formatMoney(r.amount)}</td>
              <td className={`${td} text-right`}>{formatMoney(r.used_amt)}</td>
              <td className={`${td} text-right`}>{formatMoney(r.remaining_amt)}</td>
              <td className={td}>{r.note || ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function AdvanceListDialog({ socid, onClose, onAdd }: { socid: string; onClose: () => void; onAdd: () => void }) {
  return (
    <Shell
      title="Advance Payments"
      onClose={onClose}
      footer={
        <>
          <button type="button" className={btnPrimary} onClick={onAdd}>
            <Plus size={14} /> Add advance payment
          </button>
          <button type="button" className={btn} onClick={onClose}>
            Close
          </button>
        </>
      }
    >
      <AdvanceTable socid={socid} />
    </Shell>
  )
}

function Row({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="mb-3 grid grid-cols-1 items-center gap-1 md:grid-cols-[1fr_3fr] md:gap-3">
      <span className={`text-sm ${required ? 'font-semibold text-text' : 'text-text-muted'}`}>{label}</span>
      <span>{children}</span>
    </label>
  )
}

function AdvanceFormBody({ socid, d, onClose }: { socid: string; d: AdvanceForm; onClose: () => void }) {
  const save = useSaveAdvance(socid)
  const [datep, setDatep] = useState(today)
  const [datev, setDatev] = useState(today)
  const [amount, setAmount] = useState(String(d.amount || 0))
  const [accountid, setAccountid] = useState(d.default_account ? String(d.default_account) : '')
  const [paymenttype, setPaymenttype] = useState(d.default_paymenttype ? String(d.default_paymenttype) : '')
  const [num, setNum] = useState('')
  const [accCode, setAccCode] = useState(d.accountancy_code || '')
  const [project, setProject] = useState('')
  const [formError, setFormError] = useState('')
  const f = d.flags ?? { banque: false, accounting: false, multicurrency: false, projet: false }
  const sensLocked = d.ptype === 'advance' || !!d.soc?.is_customer

  function submit() {
    setFormError('')
    const value = Number(amount)
    if (!datep) return setFormError('Date Payment is required.')
    if (!(value > 0)) return setFormError('Amount is required.')
    if (f.banque && !accountid) return setFormError('Bank Account is required.')
    if (!paymenttype) return setFormError('Payment Mode is required.')
    if (f.accounting && !accCode) return setFormError('Account is required.')
    save.mutate(
      {
        datep,
        datev: datev || datep,
        label: d.stored_label,
        amount: value,
        accountid: accountid ? Number(accountid) : '',
        paymenttype: Number(paymenttype),
        num_payment: num,
        accountancy_code: accCode,
        subledger_account: d.subledger_account,
        sens: d.sens_default,
        fk_project: project ? Number(project) : '',
        multicurrency_code: d.default_currency,
      },
      { onSuccess: onClose },
    )
  }

  return (
    <Shell
      title={d.title}
      icon={<BadgeDollarSign size={16} className="text-brand" />}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={btn} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={btnPrimary} disabled={save.isPending || !d.can_create} title={d.can_create ? undefined : 'You are not allowed to record a payment'} onClick={submit}>
            {save.isPending && <LoaderCircle size={14} className="animate-spin" />} Save
          </button>
        </>
      }
    >
      {d.accountancy_missing && f.accounting && <p className="mb-3 rounded-md bg-info-bg px-3 py-2 text-sm text-info-fg">Account code not configured. Set it in Default Accounting &gt; Chart of accounts.</p>}
      <p className="mb-3 text-sm text-text-muted">
        Advance balance: <b className="text-text">{formatMoney(d.advance_balance)}</b>
      </p>
      <Row label="Date Payment" required>
        <input type="date" value={datep} onChange={(e) => setDatep(e.target.value)} className={`${inputCls} md:max-w-48`} />
      </Row>
      <Row label="Date Value">
        <input type="date" value={datev} onChange={(e) => setDatev(e.target.value)} className={`${inputCls} md:max-w-48`} />
      </Row>
      <Row label="Label" required>
        <input value={d.stored_label} readOnly className={inputCls} />
      </Row>
      <Row label="Amount" required>
        <span className="flex">
          <input type="number" step="0.01" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} className={`${inputCls} rounded-r-none`} />
          <span className="inline-flex items-center rounded-r-md border border-l-0 border-input-border bg-surface-alt px-3 text-sm text-text-muted">{d.default_currency}</span>
        </span>
      </Row>
      {f.banque && (
        <Row label="Bank Account" required>
          <select value={accountid} onChange={(e) => setAccountid(e.target.value)} className={inputCls}>
            <option value="">&nbsp;</option>
            {d.accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        </Row>
      )}
      <Row label="Payment Mode" required>
        <select value={paymenttype} onChange={(e) => setPaymenttype(e.target.value)} className={inputCls}>
          <option value="">&nbsp;</option>
          {d.payment_types.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </Row>
      {f.banque && (
        <Row label="Number">
          <input value={num} onChange={(e) => setNum(e.target.value)} placeholder="Cheque / transfer number" className={inputCls} />
        </Row>
      )}
      {f.accounting && (
        <>
          <Row label="Account" required>
            <select value={accCode} onChange={(e) => setAccCode(e.target.value)} className={inputCls}>
              <option value="">&nbsp;</option>
              {d.accounting_accounts.map((a) => (
                <option key={a.code} value={a.code}>
                  {a.code + (a.label ? ` - ${a.label}` : '')}
                </option>
              ))}
            </select>
          </Row>
          <Row label="Subledger">
            <input value={d.subledger_account} readOnly className={inputCls} />
          </Row>
        </>
      )}
      <Row label="Sens" required>
        <select value={String(d.sens_default)} disabled={sensLocked} onChange={() => undefined} className={inputCls}>
          {d.sens_options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </Row>
      {f.projet && d.projects.length > 0 && (
        <Row label="Project">
          <select value={project} onChange={(e) => setProject(e.target.value)} className={inputCls}>
            <option value="">&nbsp;</option>
            {d.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </Row>
      )}
      {(formError || save.isError) && (
        <p role="alert" className="mb-3 text-sm text-danger">
          {formError || (save.error instanceof Error ? save.error.message : 'Save failed')}
        </p>
      )}
      <hr className="my-3 border-border" />
      <h4 className="mb-2 text-sm font-semibold text-text!">Advance payments</h4>
      <AdvanceTable socid={socid} />
    </Shell>
  )
}

export function AddAdvanceDialog({ socid, onClose }: { socid: string; onClose: () => void }) {
  const { data, isLoading, isError, error } = useAdvanceForm(socid, true)
  if (data) return <AdvanceFormBody socid={socid} d={data} onClose={onClose} />
  return (
    <Shell
      title="Payment"
      onClose={onClose}
      footer={
        <button type="button" className={btn} onClick={onClose}>
          Cancel
        </button>
      }
    >
      {isLoading && <p className="text-sm text-text-faint">Loading…</p>}
      {isError && <p className="text-sm text-danger">{error instanceof Error ? error.message : 'Failed to load'}</p>}
    </Shell>
  )
}
