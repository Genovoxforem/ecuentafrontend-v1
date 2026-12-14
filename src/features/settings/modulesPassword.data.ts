import { getStoredToken } from '../../api/axios'
import { fapiPost } from '../../api/fapiEnvelope'

// "Login for Modules" and the Modules Setup writer on admin/fapi/modules.php (4 Dec 2026, AN-186 / AN-210), replacing the classic admin/modules.php
// password gate (pas_Name, kept in the PHP session) and its set / reset / reload / bulk actions:
//   POST {action: 'unlock', password}                    -> {unlocked}: the caller's module password (md5 = llx_user.zrapassword); a wrong one answers unlocked false
//   POST {action: 'set' | 'reset' | 'reload', value, password}   activateModule() / unActivateModule() as the page; 409 when the page refuses
//        (a disabled module, switching off an always-enabled one, a deactivation warning that needs a confirm), 403 wrong password, 404 unknown module
//   POST {action: 'bulk_enable' | 'bulk_disable', value, password}
// Admin only. The backend tested every action on its whtest clone; none was run on newecuenta (a module switch changes the live instance).
// Not printed in the API document, so not verified: the shape of `value` for the bulk actions (sent here as the list of module class names) and
// the parameter that confirms a deactivation warning (not sent: the 409 message is shown and nothing is retried).
export const MODULES_PASSWORD_CHECK_WIRED = true

const PATH = '/admin/fapi/modules.php'

// The password the user typed in the gate, kept in memory only (never stored) for the writes of the module page. The classic page keeps the unlock
// in the PHP session ($_SESSION['modulessession']) until sign-out, so it is kept here for the sign-in it was typed in: tied to the API key, so a
// sign-out, another user or a reload asks again.
let unlocked: { token: string | null; password: string } | null = null

function currentPassword(): string | null {
  return unlocked && unlocked.token === getStoredToken() ? unlocked.password : null
}

export function isModulesUnlocked(): boolean {
  return currentPassword() !== null
}

export async function verifyModulesPassword(password: string): Promise<boolean> {
  const d = await fapiPost<{ unlocked?: boolean }>(PATH, { action: 'unlock', password })
  unlocked = d?.unlocked ? { token: getStoredToken(), password } : null
  return !!d?.unlocked
}

export function forgetModulesPassword() {
  unlocked = null
}

export type ModuleAction = 'set' | 'reset' | 'reload' | 'bulk_enable' | 'bulk_disable'

export interface ModuleActionResult {
  module?: string
  enabled?: boolean
  warnings?: string[]
}

export async function runModuleAction(action: ModuleAction, value: string | string[]): Promise<ModuleActionResult> {
  const password = currentPassword()
  if (!password) throw new Error('Enter the modules password again (Login for Modules).')
  return fapiPost<ModuleActionResult>(PATH, { action, value, password })
}
