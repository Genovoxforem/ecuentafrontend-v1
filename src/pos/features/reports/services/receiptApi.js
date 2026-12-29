import QRCode from "qrcode";
import { fapiGet } from "../../../../api/fapiEnvelope";
import { cacheReceipt, getCachedReceipt, getCachedOrderMeta } from "../../../services/posCache";

// The backend's zra_sdc block only ever carries qr_code_url — a ZRA
// verification LINK, not an image (see details.php's `'qr_code_url' =>
// $data['qrCodeUrl']`). Rendering that as a scannable QR code used to mean
// InvoiceReceipt.jsx hardcoding a call to a public third-party QR-rendering
// API (api.qrserver.com) at render time — every receipt print/preview
// leaked the invoice's verification URL to that external service, and
// receipts couldn't render offline. Generating the QR code image locally
// (via the `qrcode` package) removes both problems: no third-party network
// call, and it works with no network at all once this data URI is cached
// alongside the rest of the receipt. Done once here at fetch time (not in
// InvoiceReceipt.jsx) so buildReceiptHtml/printReceipt can stay synchronous —
// they're called directly from JSX (srcDoc={buildReceiptHtml(...)}) and from
// a print popup's document.write(), neither of which can await anything.
// Best-effort: a QR-generation failure just means InvoiceReceipt.jsx's
// existing "no qr_code_url -> no QR section" fallback applies, not a broken receipt.
const withQrDataUri = async (zra) => {
    if (!zra?.qr_code_url) return zra;
    try {
        const qr_data_uri = await QRCode.toDataURL(zra.qr_code_url, { width: 200, margin: 1 });
        return { ...zra, qr_data_uri };
    } catch {
        return zra;
    }
};

// takeposnew/fapi/receipt.php?invoice_id=N (API #531, 4 Dec 2026): the POS receipt of one invoice as the classic takeposnew/receipt.php
// computes it (header, company, customer, sales associate, lines, totals, payments with change, the ZRA SDC block), key-authenticated. The
// backend compared the receipt text of 6 newecuenta invoices with the classic page: identical. Read live for invoice 136 (4 Dec 2026).
// Mapped into the shape InvoiceReceipt.jsx renders: "Qty: 1 X 38.79 ZMW = 45.00 ZMW" (unit price = subprice, as the classic text).
export const receiptFromFapi = (d) => {
    const inv = d.invoice || {};
    const [datePart, ...timeParts] = String(inv.date_display || inv.date || "").split(" ");
    const z = d.zra || null;
    const payments = d.payments || [];
    return {
        invoice_ref: inv.ref,
        invoice_date: datePart,
        invoice_time: timeParts.join(" "),
        terminal: inv.terminal != null ? String(inv.terminal) : "",
        sales_associate: d.sales_associate?.name ? d.sales_associate.name.replace(/\s+/g, " ").trim() : "",
        order_type: /table/i.test(inv.order_type || "") ? "table" : inv.order_type ? "pickup" : "",
        table_label: inv.table_label || "",
        company: d.company ? { ...d.company, logo: d.company.logo_url || "" } : undefined,
        customer: { name: d.customer?.name, tpin: d.customer?.tpin },
        currency: d.currency,
        lines: (d.lines || []).map((line) => ({
            product_label: line.label,
            description: line.description,
            tva_tx: line.tva_tx,
            qty: line.qty,
            price_unit: line.subprice,
            total_ttc: line.total_ttc,
        })),
        total_ht: d.totals?.total_ht,
        total_tva: d.totals?.total_tva,
        total_ttc: d.totals?.total_ttc,
        payments: payments.map((p) => ({ payment_label: p.label, payment_code: p.code, amount: p.amount })),
        change: payments.reduce((s, p) => s + (Number(p.change) || 0), 0),
        zra_sdc:
            z && z.rcptNo
                ? {
                      receipt_no: z.rcptNo,
                      internal_data: z.intrlData,
                      invoice_signature: z.rcptSign,
                      invoice_no: z.invoiceNo,
                      sdc_id: z.sdcId,
                      mrc: z.mrcNo,
                      date: z.vsdcRcptPbctDate,
                      qr_code_url: z.qrCodeUrl,
                  }
                : null,
    };
};

// Network-first: takeposnew/fapi/receipt.php; when it fails, the cached copy of this invoice (no network at all). A loaded receipt refreshes
// the cache. order_type / table_label of the cached order meta (posCache.js) win when present: the POS stored them when the sale was made.
// The old classic fallbacks (api/invoices/index.php?id= reshaped, with the letterhead and ZRA block from api/invoices/details.php) are no
// longer called (28 Dec 2026): receipt.php carries the company, the lines, the payments with change and the ZRA SDC block itself.
export const fetchReceipt = async (invoiceId) => {
    const orderMetaPromise = getCachedOrderMeta(invoiceId);
    let receipt;
    try {
        receipt = receiptFromFapi(await fapiGet("/takeposnew/fapi/receipt.php", { invoice_id: invoiceId }));
    } catch (err) {
        const cached = await getCachedReceipt(invoiceId);
        if (cached) return cached;
        throw err;
    }

    const orderMeta = await orderMetaPromise;
    const finalReceipt = {
        ...receipt,
        ...(receipt.zra_sdc ? { zra_sdc: await withQrDataUri(receipt.zra_sdc) } : {}),
        ...(orderMeta || {}),
    };
    cacheReceipt(invoiceId, finalReceipt);
    return finalReceipt;
};
