import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// The stored values behind the classic Company/Organization tabs (admin/company.php, openinghours.php, accountant.php), read from
// admin/fapi/consts.php (key-authenticated, admin only). Checked on newecuenta on 11 Dec 2026 against the classic forms:
//  - MAIN_INFO_SOCIETE_STATE "1505:CBT:Copperbelt" = classic State/Province "CBT - Copperbelt"; MAIN_INFO_INVOICE_VALID 1 = Invoice Back Date 1;
//    SOCIETE_FISCAL_MONTH_START 1 = January; FACTURE_TVAOPTION 1 = "Sales tax used" checked; MAIN_INFO_SOCIETE_FORME_JURIDIQUE 0 = none selected.
//  - MAIN_INFO_OPENINGHOURS_<DAY> = the seven Opening hours boxes ("09.00 - 06.30").
//  - MAIN_INFO_ACCOUNTANT_* = the Accountant tab (NAME / ADDRESS / ZIP / TOWN / PHONE / MAIL "#####", CODE "vox1001", COUNTRY 239, STATE 0).
//  - MAIN_INFO_LICENSE_KEY comes back redacted (value null), so the License Key the classic page prints cannot be shown.
// The other Company fields are empty on the classic page and have no constant on newecuenta; they are read under the standard Dolibarr
// names (MAIN_INFO_SOCIETE_FAX, _WEB, _NOTE, _GENCOD, _MANAGERS, MAIN_INFO_GDPR, MAIN_INFO_CAPITAL, MAIN_INFO_SIREN, _SIRET, _APE, _RCS,
// MAIN_INFO_PROFID5/6, MAIN_INFO_TVAINTRA, MAIN_INFO_SOCIETE_OBJECT, LIMIT_TOT): those names are NOT verified by a stored value.
// consts.php filters search_name as a substring; leaving `visible` out returns hidden rows too (visible=1 returns none of these).
export interface CompanyConstant {
  value: string
  redacted: boolean
}

type FapiConst = { name: string; value: string | null; redacted?: boolean }

const SEARCHES = ['MAIN_INFO_', 'SOCIETE_FISCAL_MONTH_START', 'FACTURE_TVAOPTION', 'LIMIT_TOT']

export async function fetchCompanyConstants(): Promise<Record<string, CompanyConstant>> {
  const answers = await Promise.all(SEARCHES.map((name) => fapiGet<{ items?: FapiConst[] }>('/admin/fapi/consts.php', { search_name: name, limit: 200 })))
  const out: Record<string, CompanyConstant> = {}
  for (const a of answers) for (const c of a.items ?? []) out[c.name] = { value: c.value ?? '', redacted: !!c.redacted }
  return out
}

export function useCompanyConstants() {
  return useQuery({ queryKey: ['settings', 'companyConstants'], queryFn: fetchCompanyConstants, staleTime: 1000 * 60 })
}

// The stored Application Update settings (admin/update_settings.php), read the same way. Checked on newecuenta on 12 Dec 2026:
// ECUENTA_UPDATE_MANIFEST_PATH "/api/update/manifest.php", _TIMEOUT 15, _SSL_VERIFY 1 = "On (recommended)", _CHANNEL "stable",
// _AUTO_CHECK 0 = "Disabled", _LAST_CHANGE "20261112070541 UTC by vox_admin" (the classic "Last changed:" line, printed as stored).
// _PUBLISHER_KEY comes back redacted, and the server URL lives in an update-source row (_ACTIVE_SOURCE 6) that no API sends.
export function useApplicationUpdateConstants() {
  return useQuery({
    queryKey: ['settings', 'applicationUpdateConstants'],
    queryFn: async (): Promise<Record<string, CompanyConstant>> => {
      const a = await fapiGet<{ items?: FapiConst[] }>('/admin/fapi/consts.php', { search_name: 'ECUENTA_UPDATE_', limit: 100 })
      const out: Record<string, CompanyConstant> = {}
      for (const c of a.items ?? []) out[c.name] = { value: c.value ?? '', redacted: !!c.redacted }
      return out
    },
    staleTime: 1000 * 60,
  })
}

// "1505:CBT:Copperbelt" -> "1505"; "239:ZM:Zambia" -> "239"; a bare id stays as it is.
export const constId = (v: string | undefined) => (v ?? '').split(':')[0]

// The State/Province choices of a country (societe/fapi/meta.php?action=states), labelled "CODE - Name" as the classic select prints them.
export function useCountryStates(countryId: string) {
  return useQuery({
    queryKey: ['settings', 'countryStates', countryId],
    queryFn: async (): Promise<Array<{ value: string; label: string }>> => {
      const d = await fapiGet<{ states?: Array<{ id: number; code: string; label: string }> }>('/societe/fapi/meta.php', { action: 'states', country_id: Number(countryId) })
      // the classic select lists them by code (CBT, CT, EN, LUA, ... for Zambia); the API sends them by id
      return (d.states ?? []).map((s) => ({ value: String(s.id), label: s.code ? `${s.code} - ${s.label}` : s.label })).sort((a, b) => a.label.localeCompare(b.label))
    },
    enabled: !!countryId && countryId !== '0',
    staleTime: 1000 * 60 * 10,
  })
}
