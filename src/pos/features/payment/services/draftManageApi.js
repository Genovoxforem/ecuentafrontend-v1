import { post } from "../../../services/axios";

// POS draft invoices on takepos/fapi/draft.php (API #474, key-authenticated, 3 Dec 2026; POS-5 / POS-6). It replaces the classic-session
// takeposnew/ajax/ajax.php saveDraft / deleteDraftInvoice, so a true draft (statut 0, (PROVn) ref, no stock movement) is also saved from the deployed
// site. The backend checked it against ajax.php on its clone: the same facture / facturedet rows; every input is checked first (422), one transaction.
//   POST {action: "save", cart, customer_id, terminal, place, invoice_id?} -> {invoice_id, ref, totals, lines}
//   POST {action: "delete", invoice_id}                                     -> drafts only (409 otherwise)
const DRAFT = "/takepos/fapi/draft.php";

export const saveLegacyDraftInvoice = async ({ cart, customerId, terminal, place, invoiceId }) => {
    const items = cart.map((item) => ({
        label: item.name,
        product_id: item.id,
        qty: item.qty,
        price: item.price,
        price_ttc: item.price,
        price_base_type: "TTC",
        tva_tx: String(item.tvaRate ?? 0),
        vat_src_code: item.vatSrcCode || "",
        discount_percent: item.discountPercent || 0,
    }));
    const res = await post(DRAFT, {
        action: "save",
        cart: items,
        customer_id: Number(customerId) || 0,
        terminal: Number(terminal) || 1,
        place: Number(place) || 0,
        ...(invoiceId ? { invoice_id: Number(invoiceId) } : {}),
    });
    const d = res?.data ?? {};
    if (!d.invoice_id) throw new Error(res?.message || "Failed to save draft");
    // the shape the payment hook reads (the earlier saveDraft answer)
    return { success: true, invoice_id: d.invoice_id, invoice_ref: d.ref, totals: d.totals, lines: d.lines };
};

export const deleteLegacyDraftInvoice = async (invoiceId) => {
    const res = await post(DRAFT, { action: "delete", invoice_id: Number(invoiceId) });
    return { success: true, ...(res?.data ?? {}) };
};
