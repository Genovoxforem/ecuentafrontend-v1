import QRCode from "qrcode";
import { get } from "../../../services/axios";
import { fapiGet } from "../../../../api/fapiEnvelope";
import { cacheReceipt, getCachedReceipt, getCachedOrderMeta } from "../../../services/posCache";
import { fetchInvoiceDetail } from "./reportsApi";

// api/invoices/index.php's ?id= detail action returns `date` as a raw
// Dolibarr Unix timestamp (seconds, e.g. 1784246400), not a formatted
// string — confirmed by reading that file's source (`'date' => $invoice->date`,
// no dol_print_date() wrapping, unlike its own zra_sdc block a few lines
// below, which does format its date). Left as-is, this rendered the raw
// epoch number straight onto the receipt ("Date: 1784246400") — confirmed
// live 2026-07-17. Guards against a value that's already a date string too
// (defensive, in case this differs by Dolibarr version/config), since
// `Number("2026-07-17")` is NaN, not a false positive.
const formatUnixDate = (value) => {
    const num = Number(value);
    if (!Number.isFinite(num) || String(value) !== String(num)) return value;
    return new Date(num * 1000).toISOString().split("T")[0];
};

// Reshapes api/invoices/index.php's ?id= detail response into the shape
// InvoiceReceipt.jsx's buildReceiptHtml expects. Only used when
// api/pos/receipt/index.php itself is unavailable on the configured server
// — on some deployments that endpoint returns HTTP 200 with the raw PHP
// failure text "Include of main fails" (a broken include path, not
// fixable from this project). This fallback endpoint has no
// module_source/pos_source/terminal/sales-associate/change data and no
// `company` object of its own either — fetchReceipt below fills that gap
// in from fetchCompanyBranding instead, so a receipt built this way is
// missing terminal number, sales associate, and any change amount, but not
// the shop's letterhead.
const receiptFromInvoiceDetail = (invoice) => ({
    invoice_ref: invoice.ref,
    invoice_date: formatUnixDate(invoice.date),
    customer: { name: invoice.customer?.name, tpin: invoice.customer?.tpin },
    currency: invoice.currency,
    currency_symbol: invoice.currency_symbol,
    lines: (invoice.lines || []).map((line) => ({
        product_label: line.product_label,
        description: line.description,
        tva_tx: line.tva_tx,
        qty: line.qty,
        price_unit: line.subprice,
        total_ttc: line.total_ttc,
    })),
    total_ht: invoice.total_ht,
    total_tva: invoice.total_tva,
    total_ttc: invoice.total_ttc,
    payments: (invoice.payments || []).map((p) => ({
        payment_label: p.method_label,
        payment_code: p.method_code,
        amount: p.amount,
    })),
    // ZRA (Zambia Revenue Authority) fiscal e-invoicing data — unlike the
    // rest of this fallback, api/invoices/index.php's detail response
    // includes this (a populated zra_sdc block), api/pos/receipt/index.php
    // does NOT. So this is the one piece where the fallback path is
    // strictly more complete than the primary endpoint.
    zra_sdc: invoice.zra_sdc || null,
});

// api/invoices/details.php — a third, separate api/invoices/ file (not the
// same as api/invoices/index.php's own ?id= detail action) that carries
// fields the other two paths don't reliably have between them: a zra_sdc
// block, and a full company name/address/zip/town/phone/tpin block, same
// shape as api/pos/receipt/index.php's own. X-API-Key auth, proper CORS
// headers, same as every other api/* endpoint, reachable cross-origin with
// no same-origin trick needed. Best-effort and non-fatal: a receipt is
// still usable without any of this, so a failure here just means it's
// missing.
//
// This also returns a `company.logo` (built server-side from Dolibarr's
// MAIN_INFO_SOCIETE_LOGO config), deliberately dropped here rather than
// merged in — InvoiceReceipt.jsx always renders this app's own bundled
// logo instead (see that file's comment), so there's nothing to do with a
// per-merchant logo URL even when the backend has one configured.
const fetchCompanyBranding = async (invoiceId) => {
    try {
        const data = await get(`/api/invoices/details.php?id=${invoiceId}`);
        if (!data.success) return null;
        const company = data.data?.company || null;
        return { company, zra_sdc: data.data?.zra_sdc || null };
    } catch {
        return null;
    }
};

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

// Network-first: takeposnew/fapi/receipt.php; when it fails, the invoice detail reshaped (receiptFromInvoiceDetail above, with the company
// letterhead from api/invoices/details.php), and last the cached copy of this invoice (no network at all). A loaded receipt refreshes the
// cache. order_type / table_label of the cached order meta (posCache.js) win when present: the POS stored them when the sale was made.
export const fetchReceipt = async (invoiceId) => {
    const orderMetaPromise = getCachedOrderMeta(invoiceId);
    let receipt;
    try {
        receipt = receiptFromFapi(await fapiGet("/takeposnew/fapi/receipt.php", { invoice_id: invoiceId }));
    } catch (primaryErr) {
        try {
            const detail = await fetchInvoiceDetail(invoiceId);
            if (!detail.success) throw new Error(detail.error || "Failed to load invoice detail", { cause: primaryErr });
            const branding = await fetchCompanyBranding(invoiceId);
            const base = receiptFromInvoiceDetail(detail.invoice);
            receipt = {
                ...base,
                ...(branding ? { company: { ...branding.company } } : {}),
                zra_sdc: base.zra_sdc || branding?.zra_sdc || null,
            };
        } catch (fallbackErr) {
            const cached = await getCachedReceipt(invoiceId);
            if (cached) return cached;
            throw new Error(primaryErr.message, { cause: fallbackErr });
        }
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
