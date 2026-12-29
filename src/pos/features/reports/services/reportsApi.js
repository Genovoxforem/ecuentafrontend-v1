import { fetchPosHistory, summarizePayments } from "./posHistory.data";

// The history rows come from JSON (compta/facture/fapi/list.php, compta/paiement/fapi/list.php, credit_notes.php): see posHistory.data.ts. The classic
// takeposnew/api/reports_data.php this used to read answers the login page to an API key, so it only worked on a same-origin deployment with a PHP session.
// terminal (optional): only the invoices sold on that POS terminal, as the classic report did.
export const getReportsInRange = ({ startDate, endDate, search, terminal }) => fetchPosHistory({ startDate, endDate, search, terminal });

// The payment-method cards: what the payments of the listed invoices settle, by payment type (summarizePayments). Every row from
// getReportsInRange carries its payments. The old per-invoice fallback (classic api/pos/receipt/index.php, then api/invoices/index.php, one
// request per invoice) and the classic api/invoices/index.php list are no longer called (28 Dec 2026): fetchPosHistory always answers or
// throws, so the list fallback never ran, and the per-invoice one only ran for an empty list, where it returned null.
export const getPaymentSummary = async (entries) => {
    const rows = (entries || []).filter((e) => Array.isArray(e.payments));
    return rows.length > 0 ? summarizePayments(rows) : null;
};
