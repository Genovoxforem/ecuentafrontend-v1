import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { loadPosSettings, posAction, posOn, posValue, savePosSettings } from './posAdminShared'

// POS Admin > Receipt (classic takepos/admin/receipt.php), on takepos/fapi/settings.php (fields.receipt): the text fields and yes / no selects saved
// with the tab's Save, the VAT switch (RealToggle), and the print method (action set_print_method).
export type PrintMethod = 'browser' | 'receiptprinter' | 'takeposconnector'

export interface ReceiptSetup {
  header: string
  footer: string
  receiptName: string
  showCustomer: '0' | '1'
  printPaymentMethod: '0' | '1'
  autoPrintTickets: '0' | '1'
  vatGrouped: boolean
  activeMethod: PrintMethod
  token: string
}

const asMethod = (v: string | null | undefined): PrintMethod => (v === 'receiptprinter' || v === 'takeposconnector' ? v : 'browser')

export function useReceiptSetup() {
  return useQuery({
    queryKey: ['pos-admin', 'receipt-setup'],
    queryFn: async (): Promise<ReceiptSetup> => {
      const s = await loadPosSettings(1)
      return {
        header: posValue(s, 'TAKEPOS_HEADER'),
        footer: posValue(s, 'TAKEPOS_FOOTER'),
        receiptName: posValue(s, 'TAKEPOS_RECEIPT_NAME'),
        showCustomer: posValue(s, 'TAKEPOS_SHOW_CUSTOMER', '0') as '0' | '1',
        printPaymentMethod: posValue(s, 'TAKEPOS_PRINT_PAYMENT_METHOD', '0') as '0' | '1',
        autoPrintTickets: posValue(s, 'TAKEPOS_AUTO_PRINT_TICKETS', '0') as '0' | '1',
        vatGrouped: posOn(s, 'TAKEPOS_TICKET_VAT_GROUPPED'),
        activeMethod: asMethod(s.actions.set_print_method?.value ?? s.settings.TAKEPOS_PRINT_METHOD),
        token: '',
      }
    },
    staleTime: 1000 * 15,
  })
}

export interface SaveReceiptInput {
  token: string
  header: string
  footer: string
  receiptName: string
  showCustomer: '0' | '1'
  printPaymentMethod: '0' | '1'
  autoPrintTickets: '0' | '1'
}
export function useSaveReceiptSetup() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: SaveReceiptInput) => {
      await savePosSettings(1, {
        TAKEPOS_HEADER: input.header,
        TAKEPOS_FOOTER: input.footer,
        TAKEPOS_RECEIPT_NAME: input.receiptName,
        TAKEPOS_SHOW_CUSTOMER: input.showCustomer,
        TAKEPOS_PRINT_PAYMENT_METHOD: input.printPaymentMethod,
        TAKEPOS_AUTO_PRINT_TICKETS: input.autoPrintTickets,
      })
      return { ok: true }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['pos-admin', 'receipt-setup'] }),
  })
}

export function useSetPrintMethod() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ value }: { token: string; value: 'receiptprinter' | 'takeposconnector' | 'browser' }) => {
      await posAction('set_print_method', value)
      return { ok: true }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['pos-admin', 'receipt-setup'] }),
  })
}
