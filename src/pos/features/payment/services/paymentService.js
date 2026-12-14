import { fapiGet, fapiPost } from "../../../../api/fapiEnvelope";
import { loadBankAccountOptions, loadPaymentTypeOptions } from "../../../../api/paymentLists";


// takepos/fapi/payment.php (API #538, 5 Dec 2026) replaces /api/pos/payment/: the same input names and the same answer keys (invoice_id, invoice_ref,
// remain_to_pay, pos_change, is_paid, ...) inside the fapi envelope. The callers read { success, invoice_id, invoice_ref }, so the data block is handed on
// flat with success: true; a refusal (422 / 409 / 503 with ZRA unreachable) throws an Error carrying the server's own message. The wait is 2 minutes, not
// the 15 s default: a new sale is validated and sent to ZRA inside this call.
export const submitPayment = async (payload) => ({ success: true, ...(await fapiPost("/takepos/fapi/payment.php", payload, undefined, 120000)) });


// Both lists come from the POS's own key-authenticated takepos/fapi/bank_accounts.php and payment_types.php (API #528 / #529, 4 Dec 2026),
// which replace the session APIs /api/bank_accounts.php and /api/payment_types.php (same rows and order as the classic, compared live on
// newecuenta). They are given in the shape this screen already reads (payment type id = the c_paiement row id, code = the payment code; bank
// account text = its label). compta/bank/various_payment/fapi/meta.php stays the fallback.
export const fetchBankAccounts = async () => {
    try {
        const d = await fapiGet("/takepos/fapi/bank_accounts.php");
        return (d.items ?? []).map((b) => ({ id: b.id, text: b.label || b.ref, label: b.label || b.ref }));
    } catch {
        // fall back to meta.php below
    }
    try {
        return await loadBankAccountOptions();
    } catch {
        return [];
    }
};


export const fetchPaymentTypes = async () => {
    try {
        const d = await fapiGet("/takepos/fapi/payment_types.php");
        return (d.items ?? []).map((p) => ({ id: String(p.rowid ?? p.id), text: p.text, code: p.code ?? p.id }));
    } catch {
        // fall back to meta.php below
    }
    try {
        return await loadPaymentTypeOptions();
    } catch {
        return [];
    }
};


export const TAX_RATE = 0.16;


const lineTaxRate = (item) => (item.tvaRate ?? TAX_RATE * 100) / 100;


export const buildPaymentLines = (cart) =>
    cart.map((item) => {
        const rate = lineTaxRate(item);
        const priceTtc = item.price;
        const priceHt = priceTtc / (1 + rate);
        return {
            fk_product: item.id,
            qty: item.qty,
            price: priceHt,
            subprice: priceTtc,
            tva_tx: String(Math.round(rate * 100)),
            vat_src_code: item.vatSrcCode || "",
            description: item.name,
        };
    });


export const computeCartTotals = (cart) => {
    let subtotalExcl = 0;
    let tax = 0;
    let total = 0;
    cart.forEach((item) => {
        const rate = lineTaxRate(item);
        const lineTtc = item.price * item.qty;
        const lineHt = lineTtc / (1 + rate);
        subtotalExcl += lineHt;
        tax += lineTtc - lineHt;
        total += lineTtc;
    });
    return { subtotalExcl, tax, total };
};
