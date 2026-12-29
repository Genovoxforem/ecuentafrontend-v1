import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// The stored values behind the classic Company/Organization tabs (admin/company.php, openinghours.php, accountant.php), read from
// admin/fapi/consts.php (key-authenticated, admin only). Checked on newecuenta on 11 Dec 2026 against the classic forms:
//  - MAIN_INFO_SOCIETE_STATE "1505:CBT:Copperbelt" = classic State/Province "CBT - Copperbelt"; MAIN_INFO_INVOICE_VALID 1 = Invoice Back Date 1;
//    SOCIETE_FISCAL_MONTH_START 1 = January; FACTURE_TVAOPTION 1 = "Sales tax used" checked; MAIN_INFO_SOCIETE_FORME_JURIDIQUE 0 = none selected.
//  - MAIN_INFO_OPENINGHOURS_<DAY> = the seven Opening hours boxes ("09.00 - 06.30").
//  - MAIN_INFO_ACCOUNTANT_* = the Accountant tab (NAME / ADDRESS / ZIP / TOWN / PHONE / MAIL "#####", CODE "vox1001", COUNTRY 239, STATE 0).
//  - MAIN_INFO_LICENSE_KEY (entity 0) is sent to admins since fapi round 17 (BUG-204): "3B29A-D74A4-45BA9-27CC5", the key the classic page prints (29 Dec 2026).
//  - MAIN_MONNAIE "ZMW" = Main currency.
// The other Company fields are empty on the classic page and have no constant on newecuenta; they are read under the standard Dolibarr
// names (MAIN_INFO_SOCIETE_FAX, _WEB, _NOTE, _GENCOD, _MANAGERS, MAIN_INFO_GDPR, MAIN_INFO_CAPITAL, MAIN_INFO_SIREN, _SIRET, _APE, _RCS,
// MAIN_INFO_PROFID5/6, MAIN_INFO_TVAINTRA, MAIN_INFO_SOCIETE_OBJECT, LIMIT_TOT): those names are NOT verified by a stored value.
// consts.php filters search_name as a substring; leaving `visible` out returns hidden rows too (visible=1 returns none of these).
export interface CompanyConstant {
  value: string
  redacted: boolean
  // the stored row's note, type and entity: a save sends them back unchanged (const_save.php blanks a note that is not sent, adminSetup.data.ts)
  note: string
  type: string
  entity: number
}

type FapiConst = { name: string; value: string | null; redacted?: boolean; note?: string | null; type?: string | null; entity?: number | string | null }

const SEARCHES = ['MAIN_INFO_', 'MAIN_MONNAIE', 'SOCIETE_FISCAL_MONTH_START', 'FACTURE_TVAOPTION', 'LIMIT_TOT']

export async function fetchCompanyConstants(): Promise<Record<string, CompanyConstant>> {
  const answers = await Promise.all(SEARCHES.map((name) => fapiGet<{ items?: FapiConst[] }>('/admin/fapi/consts.php', { search_name: name, limit: 200 })))
  const out: Record<string, CompanyConstant> = {}
  for (const a of answers)
    for (const c of a.items ?? []) {
      const row = { value: c.value ?? '', redacted: !!c.redacted, note: c.note ?? '', type: c.type || 'chaine', entity: Number(c.entity ?? 1) || 0 }
      // a name stored both for all entities (0) and for this one: this entity's own row is the one in force
      const had = out[c.name]
      if (!had || had.entity === 0) out[c.name] = row
    }
  return out
}

export function useCompanyConstants() {
  return useQuery({ queryKey: ['settings', 'companyConstants'], queryFn: fetchCompanyConstants, staleTime: 1000 * 60 })
}

// The stored Application Update settings (admin/update_settings.php) from admin/fapi/update_settings.php (API #589, key auth, admin only).
// newecuenta, 29 Dec 2026, the same values the classic page prints: url https://newecuenta.bizzexperts.com (url_is_default true -> the "default" tag),
// manifest_path /api/update/manifest.php, timeout 15, ssl_verify true = "On (recommended)", channel "stable" (channels stable, beta),
// auto_check 0 = "Disabled", token_set false = "Not set - only needed if the server requires it", last_change "20261112070541 UTC by vox_admin",
// the 44-character publisher_key, publisher_fingerprint "0b3a:13e3:4208:d01b:d7e7:dd1e:5368:665e" and installed_version "9.0.0".
// The API token itself is never sent. The save of this file is not documented (BUG-203), so the page does not write.
export interface UpdateSettings {
  url: string
  url_is_default: boolean
  default_url: string
  manifest_path: string
  timeout: number
  ssl_verify: boolean
  channel: string
  auto_check: number
  token_set: boolean
  token_hint: string
  last_change: string
  publisher_key: string
  publisher_fingerprint: string
  signature_available?: boolean
  channels?: string[]
  installed_version?: string
}

export function useUpdateSettings() {
  return useQuery({ queryKey: ['settings', 'updateSettings'], queryFn: () => fapiGet<UpdateSettings>('/admin/fapi/update_settings.php'), staleTime: 1000 * 60 })
}

// "1505:CBT:Copperbelt" -> "1505"; "239:ZM:Zambia" -> "239"; a bare id stays as it is.
export const constId = (v: string | undefined) => (v ?? '').split(':')[0]

// The State/Province choices of a country (societe/fapi/meta.php?action=states), labelled "CODE - Name" as the classic select prints them.
export function useCountryStates(countryId: string) {
  return useQuery({
    queryKey: ['settings', 'countryStates', countryId],
    queryFn: async (): Promise<Array<{ value: string; label: string; code: string; name: string }>> => {
      const d = await fapiGet<{ states?: Array<{ id: number; code: string; label: string }> }>('/societe/fapi/meta.php', { action: 'states', country_id: Number(countryId) })
      // the classic select lists them by code (CBT, CT, EN, LUA, ... for Zambia); the API sends them by id. code / name build the stored "1505:CBT:Copperbelt".
      return (d.states ?? [])
        .map((s) => ({ value: String(s.id), label: s.code ? `${s.code} - ${s.label}` : s.label, code: s.code ?? '', name: s.label ?? '' }))
        .sort((a, b) => a.label.localeCompare(b.label))
    },
    enabled: !!countryId && countryId !== '0',
    staleTime: 1000 * 60 * 10,
  })
}
