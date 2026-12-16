import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { loadPosSettings, posOptions, posValue, savePosSettings, type OptionRow } from './posAdminShared'

// POS Admin > Terminal N (classic takepos/admin/terminal.php?terminal=N), on takepos/fapi/settings.php?terminal=N (fields.terminal): the values, every
// select's choices (default customer, the bank account per payment mode, warehouse, users, COM ports, baud rates) and the save (POST {terminal, values}).
// Every terminal constant carries the terminal number, terminal 1 included (CASHDESK_ID_WAREHOUSE1); user keys use "-N" (CASHDESK_ID_USER-1).
// The bank account rows follow the classic page: 041 Bank cheque, 081 Bank transfer, 051 Debit card, 061 Mobile money, 071 Other (labels from the endpoint).

export interface TerminalBankAccount {
  // the constant, e.g. CASHDESK_ID_BANKACCOUNT_CASH1 or CASHDESK_ID_BANKACCOUNT_041
  name: string
  label: string
  value: string
  options: OptionRow[]
}

export interface TerminalSetup {
  socid: string
  customerOptions: OptionRow[]
  bankAccounts: TerminalBankAccount[]
  warehouseId: string
  warehouseOptions: OptionRow[]
  forceDecreaseStock: '0' | '1'
  noDecreaseStock: '0' | '1'
  keycodeForEnter: string
  enablePasscode: '0' | '1'
  connectorUrl: string
  scaleComPort: string
  comPortOptions: OptionRow[]
  scaleBaudRate: string
  baudRateOptions: OptionRow[]
  assignUserId: string
  adminUserId: string
  userOptions: OptionRow[]
  header: string
  footer: string
  token: string
}

export function useTerminalSetup(terminal: number) {
  return useQuery({
    queryKey: ['pos-admin', 'terminal-setup', terminal],
    queryFn: async (): Promise<TerminalSetup> => {
      const s = await loadPosSettings(terminal)
      const n = String(terminal)
      const bankAccounts = (s.fields.terminal ?? [])
        .filter((f) => f.name.startsWith('CASHDESK_ID_BANKACCOUNT_') && f.visible !== false)
        .map((f) => ({ name: f.name, label: f.label, value: posValue(s, f.name, '-1'), options: posOptions(s, f.name) }))
      return {
        socid: posValue(s, `CASHDESK_ID_THIRDPARTY${n}`, '-1'),
        customerOptions: posOptions(s, `CASHDESK_ID_THIRDPARTY${n}`),
        bankAccounts,
        warehouseId: posValue(s, `CASHDESK_ID_WAREHOUSE${n}`, '-1'),
        warehouseOptions: posOptions(s, `CASHDESK_ID_WAREHOUSE${n}`),
        forceDecreaseStock: posValue(s, 'CASHDESK_FORCE_DECREASE_STOCK', '0') as '0' | '1',
        noDecreaseStock: posValue(s, `CASHDESK_NO_DECREASE_STOCK${n}`, '0') as '0' | '1',
        keycodeForEnter: posValue(s, `CASHDESK_READER_KEYCODE_FOR_ENTER${n}`),
        enablePasscode: posValue(s, `TAKEPOS_ENABLE_PASSCODE${n}`, '0') as '0' | '1',
        connectorUrl: posValue(s, `CASHDESK_ID_CONNECTOR_URL${n}`),
        scaleComPort: posValue(s, `TAKEPOS_WEIGHING_SCALE_COM_PORT${n}`),
        comPortOptions: posOptions(s, `TAKEPOS_WEIGHING_SCALE_COM_PORT${n}`),
        scaleBaudRate: posValue(s, `TAKEPOS_WEIGHING_SCALE_BAUD_RATE${n}`, '9600'),
        baudRateOptions: posOptions(s, `TAKEPOS_WEIGHING_SCALE_BAUD_RATE${n}`),
        assignUserId: posValue(s, `CASHDESK_ID_USER-${n}`, '-1'),
        adminUserId: posValue(s, `CASHDESK_ID_Admin-${n}`, '-1'),
        userOptions: posOptions(s, `CASHDESK_ID_USER-${n}`),
        header: posValue(s, `TAKEPOS_HEADER${n}`),
        footer: posValue(s, `TAKEPOS_FOOTER${n}`),
        token: '',
      }
    },
    staleTime: 1000 * 15,
  })
}

export interface SaveTerminalSetupInput {
  terminal: number
  token: string
  socid: string
  // constant -> bank account id, one per payment mode
  bankAccounts: Record<string, string>
  warehouseId: string
  forceDecreaseStock: '0' | '1'
  noDecreaseStock: '0' | '1'
  keycodeForEnter: string
  enablePasscode: '0' | '1'
  // Blank = keep the stored passcode (it is not sent).
  terminalPasscode: string
  connectorUrl: string
  scaleComPort: string
  scaleBaudRate: string
  assignUserId: string
  adminUserId: string
  header: string
  footer: string
}

export function terminalValues(input: SaveTerminalSetupInput): Record<string, string> {
  const n = String(input.terminal)
  const values: Record<string, string> = {
    [`CASHDESK_ID_THIRDPARTY${n}`]: input.socid,
    ...input.bankAccounts,
    [`CASHDESK_ID_WAREHOUSE${n}`]: input.warehouseId,
    CASHDESK_FORCE_DECREASE_STOCK: input.forceDecreaseStock,
    [`CASHDESK_NO_DECREASE_STOCK${n}`]: input.noDecreaseStock,
    [`CASHDESK_READER_KEYCODE_FOR_ENTER${n}`]: input.keycodeForEnter,
    [`TAKEPOS_ENABLE_PASSCODE${n}`]: input.enablePasscode,
    [`CASHDESK_ID_CONNECTOR_URL${n}`]: input.connectorUrl,
    [`TAKEPOS_WEIGHING_SCALE_COM_PORT${n}`]: input.scaleComPort,
    [`TAKEPOS_WEIGHING_SCALE_BAUD_RATE${n}`]: input.scaleBaudRate,
    [`CASHDESK_ID_USER-${n}`]: input.assignUserId,
    [`CASHDESK_ID_Admin-${n}`]: input.adminUserId,
    [`TAKEPOS_HEADER${n}`]: input.header,
    [`TAKEPOS_FOOTER${n}`]: input.footer,
  }
  if (input.terminalPasscode.trim() !== '') values[`TAKEPOS_TERMINAL_PASSCODE${n}`] = input.terminalPasscode
  return values
}

export function useSaveTerminalSetup() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: SaveTerminalSetupInput) => {
      await savePosSettings(input.terminal, terminalValues(input))
      return { ok: true }
    },
    onSuccess: (_r, { terminal }) => qc.invalidateQueries({ queryKey: ['pos-admin', 'terminal-setup', terminal] }),
  })
}
