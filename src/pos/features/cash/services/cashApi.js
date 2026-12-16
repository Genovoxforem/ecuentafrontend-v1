import { getStoredToken, notifyUnauthorized } from "../../../../api/axios";

// POS cash sessions on takepos/fapi/cash_control.php (API #530, 4 Dec 2026), replacing api/pos/cash_control/index.php: the same actions and
// input names (getActiveSession, getSummary, getTheoreticalAmount by GET; openSession, closeSession by POST). The backend compared every GET
// with the classic on newecuenta (getSummary of sessions 1, 20, 24 equal) and open / close on its whtest clone (identical rows). One fix over
// the classic: getTheoreticalAmount reads the last close date (the classic always answered 0).
// The fapi envelope {success, data, message, errors} is flattened to the classic answer the cash modal reads ({success, error, session,
// summary, theoretical_amount}); the summary's invoice counts (nb_invoices_*) are also given under the modal's names (*_invoices).
const ENDPOINT = "/takepos/fapi/cash_control.php";

const authHeaders = () => {
    const token = getStoredToken();
    return token ? { "X-API-Key": token } : {};
};

const CONNECTION_ERROR_MESSAGE = "Unable to connect to the server. Please check your network connection and try again.";

const flatten = (env) => {
    const data = env && typeof env.data === "object" && env.data !== null ? env.data : {};
    const out = { ...data, success: !!env?.success };
    if (!out.success) {
        const reasons = env?.errors && typeof env.errors === "object" ? Object.values(env.errors).flat().map(String) : [];
        out.error = [env?.message, ...reasons].filter(Boolean).join(" — ") || "Request failed";
    }
    if (out.summary) {
        const s = out.summary;
        out.summary = { ...s, cash_invoices: s.nb_invoices_cash, cheque_invoices: s.nb_invoices_cheque, card_invoices: s.nb_invoices_card };
    }
    return out;
};

const send = async (url, init) => {
    let response;
    try {
        response = await fetch(url, init);
    } catch {
        throw new Error(CONNECTION_ERROR_MESSAGE);
    }
    if (response.status === 401) {
        notifyUnauthorized();
        throw new Error("Session expired — please log in again");
    }
    try {
        return flatten(await response.json());
    } catch {
        throw new Error(CONNECTION_ERROR_MESSAGE);
    }
};

const get = (params) => send(`${ENDPOINT}?${new URLSearchParams(params).toString()}`, { headers: authHeaders() });

const post = (action, body) =>
    send(`${ENDPOINT}?${new URLSearchParams({ action }).toString()}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify(body),
    });

export const getActiveSession = (terminal) => get({ action: "getActiveSession", terminal });

export const getTheoreticalAmount = (terminal) => get({ action: "getTheoreticalAmount", terminal });

export const openSession = (terminal, initialAmount) => post("openSession", { terminal, initial_amount: initialAmount });

export const getSummary = (sessionId, terminal) => get({ action: "getSummary", session_id: sessionId, terminal });

export const closeSession = (sessionId, terminal, { closingCash, closingCheque, closingCard }) =>
    post("closeSession", {
        terminal,
        session_id: sessionId,
        closing_cash: closingCash,
        closing_cheque: closingCheque,
        closing_card: closingCard,
    });
