// The badge tones (acws-badge) and toolbar control / button classes the live AcwsList ZRA pages share (newecuenta 29 Dec 2026).

export const ACWS_TONE: Record<string, string> = {
  ok: 'bg-success-bg text-success-fg',
  bad: 'bg-danger-bg text-danger-fg',
  warn: 'bg-warning-bg text-warning-fg',
  info: 'bg-info-bg text-info-fg',
}
export const ACWS_CONTROL = 'rounded-md border border-input-border bg-input-bg px-3 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'
export const ACWS_BTN = 'flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover disabled:opacity-60'
export const ACWS_PRIMARY = 'flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60'
export const acwsInt = (n: number) => n.toLocaleString('en-US')
