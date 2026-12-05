import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { loadPosSettings, posOn, posOptions, posValue, savePosSettings, type OptionRow } from './posAdminShared'

// POS Admin > Bar Restaurant (classic takepos/admin/bar.php), on takepos/fapi/settings.php (fields.bar): the two category selects saved with the tab's
// Save; the switches are saved one by one (RealToggle).
export interface BarSetup {
  supplementsCategory: string
  modifierCategory: string
  categoryOptions: OptionRow[]
  barRestaurant: boolean
  orderPrinters: boolean
  orderNotes: boolean
  phoneBasicLayout: boolean
  supplements: boolean
  modifiers: boolean
  qrMenu: boolean
  autoOrder: boolean
  token: string
}

export function useBarSetup() {
  return useQuery({
    queryKey: ['pos-admin', 'bar-setup'],
    queryFn: async (): Promise<BarSetup> => {
      const s = await loadPosSettings(1)
      return {
        supplementsCategory: posValue(s, 'TAKEPOS_SUPPLEMENTS_CATEGORY', '-1'),
        modifierCategory: posValue(s, 'TAKEPOS_MODIFIER_CATEGORY', '-1'),
        categoryOptions: posOptions(s, 'TAKEPOS_SUPPLEMENTS_CATEGORY'),
        barRestaurant: posOn(s, 'TAKEPOS_BAR_RESTAURANT'),
        orderPrinters: posOn(s, 'TAKEPOS_ORDER_PRINTERS'),
        orderNotes: posOn(s, 'TAKEPOS_ORDER_NOTES'),
        phoneBasicLayout: posOn(s, 'TAKEPOS_PHONE_BASIC_LAYOUT'),
        supplements: posOn(s, 'TAKEPOS_SUPPLEMENTS'),
        modifiers: posOn(s, 'TAKEPOS_MODIFIERS'),
        qrMenu: posOn(s, 'TAKEPOS_QR_MENU'),
        autoOrder: posOn(s, 'TAKEPOS_AUTO_ORDER'),
        token: '',
      }
    },
    staleTime: 1000 * 15,
  })
}

export function useSaveBarSetup() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { token: string; supplementsCategory: string; modifierCategory: string }) => {
      await savePosSettings(1, { TAKEPOS_SUPPLEMENTS_CATEGORY: input.supplementsCategory, TAKEPOS_MODIFIER_CATEGORY: input.modifierCategory })
      return { ok: true }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['pos-admin', 'bar-setup'] }),
  })
}
