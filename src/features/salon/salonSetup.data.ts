import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { listBankAccounts } from '../../api/bank'
import { constantIsOn } from '../settings/settingConstants.data'
import { SALON_BANK_FIELDS, SALON_CONFIG_FIELDS, SALON_FLAGS } from './salonSetup.labels'

// Salon & Spa > Setup. JSON only:
//  - the stored value of every SALON_* setting: core/fapi/constants.php?names=… (flags, bank mode and accounts, the activation fields; a secret is not sent);
//  - the bank accounts of the selects: compta/bank/fapi/list.php.
// Checked on newecuenta, 18 Nov 2026: the values equal those of the classic page (close time 19:30, reminders on at 17:00, late grace 10, hold 1440, bank mode
// one account, every flag off). There is no JSON for the page's texts (salonSetup.labels.ts) and none that saves, so nothing here writes.
export interface SalonFlagState {
  code: string
  description: string
  on: boolean
}

export interface BankSelect {
  name: string
  label: string
  hint: string
  value: string
  options: Array<{ value: string; label: string }>
}

export interface ConfigRow {
  name: string
  description: string
  secret: boolean
  value: string
}

export interface SalonSetup {
  flags: SalonFlagState[]
  bankMode: string
  mainBank: BankSelect
  methodBanks: BankSelect[]
  config: ConfigRow[]
}

const MODE_NAME = 'SALON_BANK_MODE'
const NAMES = Array.from(new Set([...SALON_FLAGS.map((f) => f.code), MODE_NAME, ...SALON_BANK_FIELDS.map((b) => b.name), ...SALON_CONFIG_FIELDS.map((c) => c.name)]))

export function useSalonSetup() {
  const constants = useQuery({
    queryKey: ['salon', 'constants'],
    queryFn: async () => (await fapiGet<{ values: Record<string, string | null> }>('/core/fapi/constants.php', { names: NAMES.join(',') })).values,
    retry: false,
  })
  const banks = useQuery({ queryKey: ['salon', 'banks'], queryFn: () => listBankAccounts(), retry: false })

  const values = constants.data
  const accounts = banks.data
  const data: SalonSetup | undefined =
    values && accounts
      ? (() => {
          const bankOptions = (blank: string) => [{ value: '', label: blank }, ...accounts.map((a) => ({ value: String(a.id), label: `${a.label} (${a.ref})` }))]
          const select = (f: (typeof SALON_BANK_FIELDS)[number]): BankSelect => ({ name: f.name, label: f.label, hint: f.hint, value: values[f.name] ?? '', options: bankOptions(f.blank) })
          const [main, ...methods] = SALON_BANK_FIELDS
          return {
            flags: SALON_FLAGS.map((f) => ({ ...f, on: constantIsOn(values[f.code]) })),
            bankMode: values[MODE_NAME] ?? '',
            mainBank: select(main),
            methodBanks: methods.map(select),
            // A secret is never shown: its field stays blank ("(unchanged)").
            config: SALON_CONFIG_FIELDS.map((c) => ({ ...c, value: c.secret ? '' : (values[c.name] ?? '') })),
          }
        })()
      : undefined
  const failure = constants.error ?? banks.error
  return {
    data,
    isLoading: constants.isLoading || banks.isLoading,
    isError: Boolean(failure),
    error: failure,
    refetch: () => Promise.all([constants.refetch(), banks.refetch()]),
  }
}
