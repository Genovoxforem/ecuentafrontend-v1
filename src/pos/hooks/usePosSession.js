import { useEffect } from "react";
import { loadPosSession } from "../services/terminalConfig";
import useAuthStore from "../stores/authStore";

// POS used to run its own login/session — now it's mounted inside the main
// app's authenticated tree (see src/App.tsx's /pos route), so the bearer
// token is already sitting in the main app's storage (src/api/axios.ts) by
// the time this mounts. This just derives `user` and `terminalConfig` from
// it: the signed-in user the app already holds, the company name from
// core/fapi/company.php and the terminal config from takepos/fapi/settings.php
// (see loadPosSession), the same call PosSidebar's own refresh makes via
// fetchCurrentTerminalConfig().
export function usePosSession() {
  useEffect(() => {
    let cancelled = false;
    loadPosSession()
      .then((session) => {
        if (cancelled) return;
        if (session.user) useAuthStore.getState().setUser(session.user);
        useAuthStore.getState().setCompanyName(session.companyName);
        const tc = session.terminalConfig;
        if (tc && tc.customer_id !== undefined) {
          useAuthStore.getState().setTerminalConfig({
            terminalNumber: tc.terminal_number,
            defaultCustomerId: tc.customer_id,
            customer_id: tc.customer_id,
            warehouse_id: tc.warehouse_id,
            payment_methods: tc.payment_methods,
            passcode_enabled: !!tc.passcode_enabled,
          });
        }
      })
      .catch((err) => {
        console.warn("[pos-session] failed to load terminal session:", err.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);
}
