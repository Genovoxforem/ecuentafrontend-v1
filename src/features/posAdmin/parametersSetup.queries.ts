import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { loadPosSettings, posAction, posOn, posOptions, posValue, savePosSettings, type OptionRow } from './posAdminShared'

// POS Admin > Parameters (classic takepos/admin/setup.php), on takepos/fapi/settings.php (fields.setup): the 5 selects saved with the tab's Save,
// the switches (saved one by one by RealToggle), and the numbering module (action set_numbering).
export interface ParametersSetup {
  numTerminals: string
  rootCategoryId: string
  sortProductField: string
  numpad: string
  emailTemplate: string
  rootCategoryOptions: OptionRow[]
  sortProductFieldOptions: OptionRow[]
  numpadOptions: OptionRow[]
  emailTemplateOptions: OptionRow[]
  // 'mod_takepos_ref_simple' when Simple is active, 'other' when the Universal model (or another) is.
  activeNumberingModule: 'mod_takepos_ref_simple' | 'other'
  cashdeskServices: boolean
  ecuentaPosEnabled: boolean
  controlCashOpening: boolean
  delayedPayment: boolean
  directPayment: boolean
  giftReceipt: boolean
  groupSameProduct: boolean
  onscreenKeyboard: boolean
  quickSynchronize: boolean
  // kept for the tab's props: the fapi needs no form token
  token: string
}

export function useParametersSetup() {
  return useQuery({
    queryKey: ['pos-admin', 'parameters-setup'],
    queryFn: async (): Promise<ParametersSetup> => {
      const s = await loadPosSettings(1)
      return {
        numTerminals: posValue(s, 'TAKEPOS_NUM_TERMINALS', '1'),
        rootCategoryId: posValue(s, 'TAKEPOS_ROOT_CATEGORY_ID', '-1'),
        sortProductField: posValue(s, 'TAKEPOS_SORTPRODUCTFIELD', 'rowid'),
        numpad: posValue(s, 'TAKEPOS_NUMPAD', '0'),
        emailTemplate: posValue(s, 'TAKEPOS_EMAIL_TEMPLATE_INVOICE', '-1'),
        rootCategoryOptions: posOptions(s, 'TAKEPOS_ROOT_CATEGORY_ID'),
        sortProductFieldOptions: posOptions(s, 'TAKEPOS_SORTPRODUCTFIELD'),
        numpadOptions: posOptions(s, 'TAKEPOS_NUMPAD'),
        emailTemplateOptions: posOptions(s, 'TAKEPOS_EMAIL_TEMPLATE_INVOICE'),
        activeNumberingModule: (s.actions.set_numbering?.active ?? s.settings.TAKEPOS_REF_ADDON) === 'mod_takepos_ref_simple' ? 'mod_takepos_ref_simple' : 'other',
        cashdeskServices: posOn(s, 'CASHDESK_SERVICES'),
        ecuentaPosEnabled: posOn(s, 'ECUENTA_POS_ENABLED'),
        controlCashOpening: posOn(s, 'TAKEPOS_CONTROL_CASH_OPENING'),
        delayedPayment: posOn(s, 'TAKEPOS_DELAYED_PAYMENT'),
        directPayment: posOn(s, 'TAKEPOS_DIRECT_PAYMENT'),
        giftReceipt: posOn(s, 'TAKEPOS_GIFT_RECEIPT'),
        groupSameProduct: posOn(s, 'TAKEPOS_GROUP_SAME_PRODUCT'),
        onscreenKeyboard: posOn(s, 'TAKEPOS_ONSCREEN_KEYBOARD'),
        quickSynchronize: posOn(s, 'TAKEPOS_QUICK_SYNCHRONIZE'),
        token: '',
      }
    },
    staleTime: 1000 * 15,
  })
}

export interface SaveParametersInput {
  token: string
  numTerminals: string
  rootCategoryId: string
  sortProductField: string
  numpad: string
  emailTemplate: string
}
export function useSaveParametersSetup() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: SaveParametersInput) => {
      await savePosSettings(1, {
        TAKEPOS_NUM_TERMINALS: input.numTerminals,
        TAKEPOS_ROOT_CATEGORY_ID: input.rootCategoryId,
        TAKEPOS_SORTPRODUCTFIELD: input.sortProductField,
        TAKEPOS_NUMPAD: input.numpad,
        TAKEPOS_EMAIL_TEMPLATE_INVOICE: input.emailTemplate,
      })
      return { ok: true }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['pos-admin'] }),
  })
}

// The classic page's "activate Simple" link: the numbering module switch.
export function useSwitchNumberingModule() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (_input: { token: string }) => {
      await posAction('set_numbering', 'mod_takepos_ref_simple')
      return { ok: true }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['pos-admin', 'parameters-setup'] }),
  })
}
