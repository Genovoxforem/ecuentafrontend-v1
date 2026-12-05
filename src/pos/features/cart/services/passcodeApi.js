import { post } from "../../../services/axios";

// Price-change passcode on takepos/fapi/passcode.php (API #478, key-authenticated, 3 Dec 2026; POS-7): the rule of the classic takepos/authenticate.php
// (TAKEPOS_TERMINAL_PASSCODE{N}, bcrypt or plain match). A wrong passcode is a 200 with authenticated false. It replaces both the session-only
// authenticate.php and the earlier fallback api/pos/index.php?action=verify_passcode, which does not exist on the backend (400 "Invalid action"),
// so from the deployed site the passcode was never really checked.
export const verifyPricePasscode = async (terminal, passcode) => {
    const res = await post("/takepos/fapi/passcode.php", { terminal: Number(terminal) || 1, passcode });
    return { authenticated: res?.data?.authenticated === true };
};
