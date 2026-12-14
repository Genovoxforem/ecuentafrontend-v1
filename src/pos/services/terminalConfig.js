import { fapiGet } from "../../api/fapiEnvelope";
import { getSignedInUser } from "../../features/auth/AuthContext";

// Re-derives this terminal's config (default customer, payment methods,
// warehouse) from whatever Dolibarr's CASHDESK_ID_* constants currently say.
// Legacy gets this for free every page load — index.php is server-rendered
// PHP, so a browser refresh re-runs its
// `getDolGlobalString('CASHDESK_ID_THIRDPARTY'.$terminal)` lookup from
// scratch. This SPA only fetches terminal_config on entering /pos and then
// persists it, so without a call like this a plain refresh would keep
// showing whatever was configured last even after an admin changes it in
// Dolibarr — see PosSidebar.jsx, which calls this on every mount and merges
// the result back in. Key-authenticated, no password needed, so it's
// safe to call silently.
//
// Read from takepos/fapi/settings.php (API #372, with user_terminal added 5 Dec 2026), which replaces the terminal part of the classic
// /api/general/index.php (BUG-95 / BUG-69). The answer is the entity's constant map: for terminal N the default customer is CASHDESK_ID_THIRDPARTY{N},
// the warehouse CASHDESK_ID_WAREHOUSE{N}, and the bank account of a payment method is CASHDESK_ID_BANKACCOUNT_<CASH|CHEQUE|CB>{N} (cash, cheque,
// card) or CASHDESK_ID_BANKACCOUNT_0<code>{N} for the payment codes 04-08. That reading gave the same payment_methods, customer and warehouse as
// /api/general for terminal 1 on newecuenta (7 Dec 2026). user_terminal is the caller's terminal as the classic finds it (1 when none).
const METHOD_KEYS = { cash: "CASH", cheque: "CHEQUE", card: "CB" };
const CODE_METHODS = ["04", "05", "06", "07", "08"];

const asNumber = (v) => (v === undefined || v === null || v === "" ? undefined : Number(v));

export const terminalConfigFromSettings = (settings, terminal) => {
  const s = settings ?? {};
  const payment_methods = {};
  for (const [name, key] of Object.entries(METHOD_KEYS)) {
    const id = asNumber(s[`CASHDESK_ID_BANKACCOUNT_${key}${terminal}`]);
    if (id !== undefined) payment_methods[name] = id;
  }
  for (const code of CODE_METHODS) {
    const id = asNumber(s[`CASHDESK_ID_BANKACCOUNT_${code}${terminal}`]);
    if (id !== undefined) payment_methods[code] = id;
  }
  return {
    terminal_number: terminal,
    customer_id: asNumber(s[`CASHDESK_ID_THIRDPARTY${terminal}`]),
    warehouse_id: asNumber(s[`CASHDESK_ID_WAREHOUSE${terminal}`]),
    payment_methods,
    passcode_enabled: Number(s[`TAKEPOS_ENABLE_PASSCODE${terminal}`]) ? 1 : 0,
  };
};

// The settings of the caller's own terminal: the first read answers user_terminal (terminal 1's constants by default); another terminal needs its own read.
const loadTerminalSettings = async () => {
  const first = await fapiGet("/takepos/fapi/settings.php");
  const terminal = Number(first.user_terminal) || 1;
  if (terminal === Number(first.terminal)) return { terminal, settings: first.settings };
  const own = await fapiGet("/takepos/fapi/settings.php", { terminal });
  return { terminal, settings: own.settings };
};

export const fetchCurrentTerminalConfig = async () => {
  const { terminal, settings } = await loadTerminalSettings();
  const tc = terminalConfigFromSettings(settings, terminal);
  if (tc.customer_id === undefined) return null;
  return {
    terminalNumber: tc.terminal_number,
    defaultCustomerId: tc.customer_id,
    customer_id: tc.customer_id,
    warehouse_id: tc.warehouse_id,
    payment_methods: tc.payment_methods,
  };
};

// What usePosSession needs on entering /pos: the signed-in user (already known to the app: core/fapi/user.php at start-up), the company name
// (core/fapi/company.php name; /api/general called it settings.app_name) and the terminal config above.
export const loadPosSession = async () => {
  const [terminal, company] = await Promise.all([
    loadTerminalSettings(),
    fapiGet("/core/fapi/company.php").catch(() => null),
  ]);
  const user = getSignedInUser();
  return {
    user: user
      ? {
          id: user.id,
          login: user.login,
          fullname: [user.firstname, user.lastname].filter(Boolean).join(" ") || user.login,
          admin: user.admin,
          entity: user.entity,
        }
      : null,
    companyName: company?.name,
    terminalConfig: terminalConfigFromSettings(terminal.settings, terminal.terminal),
  };
};
