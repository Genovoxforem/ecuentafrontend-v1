import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { loadPosSettings, posOn, posValue, savePosSettings } from './posAdminShared'

// POS Admin > Appearance (classic takepos/admin/appearance.php), on takepos/fapi/settings.php (fields.appearance).
export interface AppearanceSetup {
  colorTheme: string
  linesToShow: string
  hideCategoryImages: boolean
  hideProductImages: boolean
  token: string
}

export function useAppearanceSetup() {
  return useQuery({
    queryKey: ['pos-admin', 'appearance-setup'],
    queryFn: async (): Promise<AppearanceSetup> => {
      const s = await loadPosSettings(1)
      return {
        colorTheme: posValue(s, 'TAKEPOS_COLOR_THEME', '0'),
        linesToShow: posValue(s, 'TAKEPOS_LINES_TO_SHOW', '2'),
        hideCategoryImages: posOn(s, 'TAKEPOS_HIDE_CATEGORY_IMAGES'),
        hideProductImages: posOn(s, 'TAKEPOS_HIDE_PRODUCT_IMAGES'),
        token: '',
      }
    },
    staleTime: 1000 * 15,
  })
}

export function useSaveAppearanceSetup() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { token: string; colorTheme: string; linesToShow: string }) => {
      await savePosSettings(1, { TAKEPOS_COLOR_THEME: input.colorTheme, TAKEPOS_LINES_TO_SHOW: input.linesToShow })
      return { ok: true }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['pos-admin', 'appearance-setup'] }),
  })
}
