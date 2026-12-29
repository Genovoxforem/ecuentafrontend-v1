import { useRef, useState, type ReactNode } from 'react'
import { Lock } from 'lucide-react'
import { salonPost, SalonApiError } from '../salon.api'
import { Field, SALON_BTN, SALON_BTN_PRIMARY, SALON_INPUT, SalonModal } from './SalonUi'

// "Approval needed" of the live app (apiDir + ApprovePrompt in app.js): some writes (closing a drawer with a difference, reopening a paid payroll month,
// removing a line from a bill with a payment, ...) answer director_pin_required. The screen then asks for an approver's user name and password and sends the
// same write again with approver_login and approver_password; a wrong password asks again, Cancel stops the write.
export const isCancelled = (e: unknown) => e instanceof Error && (e as Error & { code?: string }).code === 'cancelled'

const needsApproval = (e: unknown) => {
  if (!(e instanceof Error)) return false
  const x = e as Error & { code?: string; data?: { need?: string } }
  return x.code === 'director_pin_required' || x.data?.need === 'director_pin'
}

interface Pending {
  message: string
  error: string
  done: (v: { login: string; password: string } | null) => void
}

export function useApproval(): { post: <T>(action: string, params?: Record<string, string | number>) => Promise<T>; prompt: ReactNode } {
  const [st, setSt] = useState<Pending | null>(null)
  const ask = (message: string, error: string) => new Promise<{ login: string; password: string } | null>((done) => setSt({ message, error, done }))
  const post = async <T,>(action: string, params: Record<string, string | number> = {}): Promise<T> => {
    try {
      return await salonPost<T>(action, params)
    } catch (e) {
      if (!needsApproval(e)) throw e
      let message = (e as Error).message
      let error = ''
      for (;;) {
        const cr = await ask(message, error)
        if (!cr) throw new SalonApiError(0, 'cancelled', 'Cancelled — approval not given.')
        try {
          return await salonPost<T>(action, { ...params, approver_login: cr.login, approver_password: cr.password })
        } catch (e2) {
          const x = e2 as Error & { code?: string; data?: { attempts_left?: number } }
          if (x.code === 'director_pin_wrong') {
            error = `${x.message}${x.data?.attempts_left != null ? ` ${x.data.attempts_left} tries left.` : ''}`
            continue
          }
          if (x.code === 'director_pin_required') {
            message = x.message
            error = ''
            continue
          }
          throw e2
        }
      }
    }
  }
  return { post, prompt: st ? <ApprovalModal st={st} close={(v) => { const r = st.done; setSt(null); r(v) }} /> : null }
}

function ApprovalModal({ st, close }: { st: Pending; close: (v: { login: string; password: string } | null) => void }) {
  const [login, setLogin] = useState('')
  const [pw, setPw] = useState('')
  const first = useRef<HTMLInputElement>(null)
  const ok = () => {
    if (login.trim() && pw) close({ login: login.trim(), password: pw })
  }
  return (
    <SalonModal
      title="Approval needed"
      onClose={() => close(null)}
      footer={
        <>
          <button type="button" className={SALON_BTN} onClick={() => close(null)}>
            Cancel
          </button>
          <button type="button" className={SALON_BTN_PRIMARY} disabled={!login.trim() || !pw} onClick={ok}>
            Approve
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="flex items-start gap-2 text-sm">
          <Lock size={15} className="mt-0.5 shrink-0" />
          {st.message}
        </p>
        <Field label="Approver user name">
          <input ref={first} autoFocus autoComplete="off" className={`${SALON_INPUT} w-full`} value={login} onChange={(e) => setLogin(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ok()} />
        </Field>
        <Field label="Password">
          <input type="password" autoComplete="off" className={`${SALON_INPUT} w-full`} value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ok()} />
        </Field>
        {st.error && (
          <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
            {st.error}
          </p>
        )}
        <p className="text-xs text-text-muted">Superadmin or a user with this permission signs with their own login password. Every approval is recorded with their name.</p>
      </div>
    </SalonModal>
  )
}
