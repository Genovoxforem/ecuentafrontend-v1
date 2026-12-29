// The 80 mm till receipt of the live Salon app (printReceipt in app.js): built from billReceipt, written into a hidden frame and sent to the printer.
export interface SalonReceipt {
  number: string
  date: string
  client: string
  business: { name?: string; branch?: string; address?: string; phone?: string; tpin?: string }
  lines: Array<{ qty: number; label: string; staff?: string; amount: number }>
  payments: Array<{ label: string; amount: number }>
  group?: { label: string; pct: number; scope_label: string; amount: number } | null
  discount?: number
  total: number
  zra?: Record<string, string> | null
  fiscal?: { rcpt_no?: string; sdc_id?: string } | null
  invoice_ref?: string
  cashier?: string
}

export const billNo = (id: number) => `S-${String(id).padStart(6, '0')}`

const esc = (v: unknown) => String(v == null ? '' : v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string)
const k = (v: number) => `K${(Number(v) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const p2 = (n: number) => String(n).padStart(2, '0')

export function receiptHtml(r: SalonReceipt, now = new Date()): string {
  const rows = r.lines.map((l) => `<tr><td>${l.qty > 1 ? `${l.qty} × ` : ''}${esc(l.label)}${l.staff ? `<div class="s">${esc(l.staff)}</div>` : ''}</td><td class="r">${k(l.amount)}</td></tr>`).join('')
  const pays = r.payments.map((p) => `<tr><td>${esc(p.label)}</td><td class="r">${k(p.amount)}</td></tr>`).join('')
  const b = r.business ?? {}
  const zraRows = [['sdc_id', 'SDC ID'], ['mrc_no', 'MRC No'], ['rcpt_no', 'Receipt No'], ['date', 'SDC Date'], ['intrl_data', 'Internal Data'], ['rcpt_sign', 'Receipt Signature']]
    .filter((x) => r.zra?.[x[0]])
    .map((x) => `<tr><td>${x[1]}</td><td class="r w">${esc(r.zra?.[x[0]])}</td></tr>`)
    .join('')
  const zra = r.zra
    ? `<hr><div class="c"><b>ZRA SMART INVOICE</b>${r.invoice_ref ? `<br><span class="m">Invoice ${esc(r.invoice_ref)}</span>` : ''}</div><table class="z">${zraRows}</table>${r.zra.qr_svg ? `<div class="c"><img class="qr" src="${esc(r.zra.qr_svg)}" alt="ZRA QR code"></div>` : ''}`
    : r.fiscal?.rcpt_no
      ? `<hr><div class="c m">ZRA receipt ${esc(r.fiscal.rcpt_no)}${r.fiscal.sdc_id ? `<br>SDC ${esc(r.fiscal.sdc_id)}` : ''}</div>`
      : ''
  const printed = `${p2(now.getDate())}/${p2(now.getMonth() + 1)}/${now.getFullYear()} ${p2(now.getHours())}:${p2(now.getMinutes())}:${p2(now.getSeconds())}`
  return (
    `<!doctype html><html><head><meta charset="utf-8"><title>${esc(r.number)}</title><style>` +
    '@page{size:80mm auto;margin:4mm}body{font:12px/1.4 ui-monospace,Menlo,Consolas,monospace;color:#000;width:72mm;margin:0 auto}' +
    'h1{font-size:15px;text-align:center;margin:0}.c{text-align:center}.m{color:#333;font-size:11px}table{width:100%;border-collapse:collapse}td{padding:2px 0;vertical-align:top}.r{text-align:right;white-space:nowrap}' +
    '.s{font-size:10px;color:#444}hr{border:0;border-top:1px dashed #000;margin:6px 0}.t td{font-weight:700;font-size:14px}.z td{font-size:10.5px}.w{word-break:break-all;white-space:normal;max-width:40mm}.qr{width:34mm;height:34mm;margin:6px auto 0;display:block}</style></head><body>' +
    `<h1>${esc(b.name || 'Salon')}</h1><div class="c m">${esc(b.branch)}${b.address ? `<br>${esc(b.address)}` : ''}${b.phone ? `<br>Tel ${esc(b.phone)}` : ''}${b.tpin ? `<br>TPIN ${esc(b.tpin)}` : ''}</div><hr>` +
    `<div>Receipt <b>${esc(r.number)}</b><br>${esc(String(r.date).slice(0, 16))}<br>Client: ${esc(r.client)}</div><hr>` +
    `<table>${rows}</table><hr><table>` +
    (r.group ? `<tr><td>${esc(`${r.group.label} ${r.group.pct}% off ${r.group.scope_label}`)}</td><td class="r">−${k(r.group.amount)}</td></tr>` : '') +
    ((r.discount ?? 0) > 0 ? `<tr><td>Discount</td><td class="r">−${k(r.discount ?? 0)}</td></tr>` : '') +
    `<tr class="t"><td>TOTAL</td><td class="r">${k(r.total)}</td></tr></table><hr><table>${pays}</table>` +
    zra +
    `<hr><div class="c">Served by ${esc(r.cashier || 'our team')}<br>Thank you!</div><div class="c m" style="margin-top:6px">Printed ${printed}</div></body></html>`
  )
}

// Writes the receipt into a hidden frame and opens the browser's print box; true when the frame was made.
export function printReceipt(r: SalonReceipt): boolean {
  document.getElementById('rcpt-frame')?.remove()
  const f = document.createElement('iframe')
  f.id = 'rcpt-frame'
  f.setAttribute('aria-hidden', 'true')
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden'
  document.body.appendChild(f)
  const w = f.contentWindow
  if (!w) return false
  w.document.open()
  w.document.write(receiptHtml(r))
  w.document.close()
  let done = false
  const go = () => {
    if (done) return
    done = true
    try {
      w.focus()
      w.print()
    } catch {
      /* the printer could not be opened: the receipt stays on screen */
    }
  }
  f.onload = go
  setTimeout(go, 500)
  return true
}
