import { useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Image, ImageUp, Trash2, Wrench } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { useGeneralSettings, useCompanyAccountDetails } from '../settings.queries'
import { useCurrencyDictionary } from '../currencyDictionary.data'
import { useCustomerLookups } from '../../customers/thirdPartyOptions.queries'
import { constId, useCompanyConstants, useCountryStates } from '../companySetup.data'
import { useSaveConstant } from '../adminSetup.data'
import { SetupShell } from './SetupShell'

function Field({ label, required, hint, children }: { label: string; required?: boolean; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className={`block text-xs font-medium mb-1 ${required ? 'text-danger' : 'text-text-muted'}`}>
        {label}
        {required && '*'}
        {hint && <span className="ml-1 text-xs font-normal text-text-faint italic">({hint})</span>}
      </label>
      {children}
    </div>
  )
}

const inputCls = 'w-full h-7 px-2.5 rounded-md border border-input-border bg-input-bg text-text text-xs outline-none focus:ring-2 focus:ring-brand/30'
const selectCls = inputCls + ' appearance-none'

function SectionPill({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-center gap-3">
      <span className="h-px flex-1 bg-border" />
      <span className="rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-text">{children}</span>
      <span className="h-px flex-1 bg-border" />
    </div>
  )
}

function SectionGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-1 items-start gap-x-3 gap-y-2.5 sm:grid-cols-2 xl:grid-cols-3">{children}</div>
}

// The currency select lists the 127 currencies of accountancy/fapi/currency.php?action=dictionary (currencyDictionary.data.ts), as the classic
// company page does. This short list is only what shows while that answer loads or on a backend that does not have it. The real active currency
// (from /api/general/) is always included even if it isn't in the list.
const BASE_CURRENCIES = [
  { code: 'ZMW', label: 'Zambian Kwacha (ZMW)' },
  { code: 'USD', label: 'US Dollar (USD)' },
  { code: 'EUR', label: 'Euro (EUR)' },
  { code: 'GBP', label: 'British Pound (GBP)' },
  { code: 'INR', label: 'Indian Rupee (INR)' },
]

// The classic tab labels (admin/company.php head).
const TABS = ['Company', 'Opening hours', 'Accountant', 'Social networks', 'Update Commission', 'Zra Info'] as const
type Tab = (typeof TABS)[number]

const DAYS_OF_WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

// The twelve rows of the classic Social networks tab (the same list societe/fapi/meta.php social_networks sends).
const SOCIAL_NETWORKS = ['Facebook', 'Skype', 'Twitter', 'Linkedin', 'Instagram', 'Snapchat', 'Googleplus', 'Youtube', 'Whatsapp', 'Diaspora', 'Viber', 'Github']

// Company form field -> the constant it is read from (see companySetup.data.ts for which names are verified by a stored value).
const COMPANY_CONSTS = {
  fax: 'MAIN_INFO_SOCIETE_FAX',
  web: 'MAIN_INFO_SOCIETE_WEB',
  barcode: 'MAIN_INFO_SOCIETE_GENCOD',
  note: 'MAIN_INFO_SOCIETE_NOTE',
  managers: 'MAIN_INFO_SOCIETE_MANAGERS',
  gdpr: 'MAIN_INFO_GDPR',
  capital: 'MAIN_INFO_CAPITAL',
  formeJuridique: 'MAIN_INFO_SOCIETE_FORME_JURIDIQUE',
  tpin: 'MAIN_INFO_SIREN',
  trackingId: 'MAIN_INFO_SIRET',
  profId3: 'MAIN_INFO_APE',
  profId4: 'MAIN_INFO_RCS',
  profId5: 'MAIN_INFO_PROFID5',
  profId6: 'MAIN_INFO_PROFID6',
  invoiceBackDate: 'MAIN_INFO_INVOICE_VALID',
  tva: 'MAIN_INFO_TVAINTRA',
  object: 'MAIN_INFO_SOCIETE_OBJECT',
  fiscalMonth: 'SOCIETE_FISCAL_MONTH_START',
  limitTot: 'LIMIT_TOT',
  optionTva: 'FACTURE_TVAOPTION',
} as const

// What Save calls each field in its message.
const FIELD_LABELS: Record<string, string> = {
  name: 'Company name',
  address: 'Address',
  zip: 'Zip',
  town: 'Town',
  countryId: 'Country',
  stateId: 'State/Province',
  currency: 'Main currency',
  phone: 'Phone',
  fax: 'Fax',
  email: 'EMail',
  web: 'Web',
  licenseKey: 'License Key',
  barcode: 'Barcode',
  note: 'Note',
  managers: 'Manager(s) name',
  gdpr: 'Data Protection Officer',
  capital: 'Capital',
  formeJuridique: 'Business entity type',
  tpin: 'Tpin',
  vrn: 'VRN Number',
  trackingId: 'Tracking Id',
  profId3: 'Professional ID 3',
  profId4: 'Professional ID 4',
  profId5: 'Professional ID 5',
  profId6: 'Professional ID 6',
  invoiceBackDate: 'Invoice Back Date',
  tva: 'VAT ID',
  object: 'Object of the company',
  fiscalMonth: 'Starting month of the fiscal year',
  limitTot: 'Limit For TOT',
  optionTva: 'Type of sales tax',
  'acct.countryId': 'Accountant country',
  'acct.stateId': 'Accountant state/province',
  'acct.commission': 'Sales Profit Commission %',
}

// a select whose empty choice is stored as "0" (no state, no business entity type)
const ZERO_WHEN_EMPTY = new Set(['stateId', 'acct.stateId', 'formeJuridique'])
const normalised = (key: string, value: string | undefined) => (ZERO_WHEN_EMPTY.has(key) && !value ? '0' : (value ?? ''))

const ACCOUNTANT_FIELDS = [
  ['name', 'Company name', 'NAME'],
  ['address', 'Address', 'ADDRESS'],
  ['zip', 'Zip', 'ZIP'],
  ['town', 'Town', 'TOWN'],
  ['phone', 'Phone', 'PHONE'],
  ['fax', 'Fax', 'FAX'],
  ['mail', 'EMail', 'MAIL'],
  ['web', 'Web', 'WEB'],
  ['code', 'Accountant code', 'CODE'],
  ['note', 'Note', 'NOTE'],
] as const

// No key API serves the stored company logo (core/fapi/company.php has none; the old /api/general/ URL served a stock placeholder,
// 28 Dec 2026), so the box shows only a file picked here.
function LogoUpload({ label }: { label: string }) {
  const [preview, setPreview] = useState<string | null>(null)
  const [fileName, setFileName] = useState('')
  const displayedUrl = preview

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview)
    }
  }, [preview])

  return (
    <div className="min-w-0">
      <label className="mb-1 block text-xs font-medium text-text-muted">{label}</label>
      <div className="overflow-hidden rounded-md border border-input-border bg-input-bg">
        <div className="flex h-[4.5rem] items-start p-1">
          {displayedUrl ? (
            <img src={displayedUrl} alt={label} className="h-16 w-16 object-contain" />
          ) : (
            <div className="flex h-14 w-12 flex-col items-center justify-center bg-surface text-xs font-semibold leading-tight text-text-faint">
              <Image size={20} strokeWidth={1.5} />
              <span className="mt-0.5 text-center">NO IMAGE<br />AVAILABLE</span>
            </div>
          )}
        </div>
        <div className="flex h-7 items-center border-t border-input-border bg-surface text-xs">
          <label className="flex h-full cursor-pointer items-center border-r border-input-border px-2 text-text hover:bg-surface-hover">
            <ImageUp size={12} className="mr-1.5" /> Choose File
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (!file) return
                setPreview(URL.createObjectURL(file))
                setFileName(file.name)
              }}
            />
          </label>
          <span className="min-w-0 flex-1 truncate px-2 text-text-faint">{fileName || 'No file chosen'}</span>
          {preview && (
            <button
              type="button"
              aria-label={`Remove ${label.toLowerCase()}`}
              onClick={() => {
                setPreview(null)
                setFileName('')
              }}
              className="px-2 text-text-faint hover:text-danger"
            >
              <Trash2 size={12} />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

// The setting constant a field is stored in (the same names the form is read from). Address, Zip, Town, Phone, EMail and VRN come from
// core/fapi/company.php and have no constant row on newecuenta, so the name they are saved under is not known: null.
function constantOf(key: string): string | null {
  if (key === 'name') return 'MAIN_INFO_SOCIETE_NOM'
  if (key === 'countryId') return 'MAIN_INFO_SOCIETE_COUNTRY'
  if (key === 'stateId') return 'MAIN_INFO_SOCIETE_STATE'
  if (key === 'currency') return 'MAIN_MONNAIE'
  if (key === 'licenseKey') return 'MAIN_INFO_LICENSE_KEY'
  if (key in COMPANY_CONSTS) return COMPANY_CONSTS[key as keyof typeof COMPANY_CONSTS]
  if (key.startsWith('hours.')) return `MAIN_INFO_OPENINGHOURS_${key.slice(6).toUpperCase()}`
  if (key === 'acct.countryId') return 'MAIN_INFO_ACCOUNTANT_COUNTRY'
  if (key === 'acct.stateId') return 'MAIN_INFO_ACCOUNTANT_STATE'
  if (key.startsWith('acct.')) {
    const field = ACCOUNTANT_FIELDS.find(([k]) => `acct.${k}` === key)
    return field ? `MAIN_INFO_ACCOUNTANT_${field[2]}` : null
  }
  if (key.startsWith('social.')) {
    const [, net, part] = key.split('.')
    return part === 'url' ? `MAIN_INFO_SOCIETE_${net.toUpperCase()}_URL` : `MAIN_INFO_SOCIETE_${net.toUpperCase()}`
  }
  return null
}

function labelOf(key: string): string {
  if (FIELD_LABELS[key]) return FIELD_LABELS[key]
  if (key.startsWith('hours.')) return `Opening hours ${key.slice(6)}`
  if (key.startsWith('acct.')) return `Accountant ${(ACCOUNTANT_FIELDS.find(([k]) => `acct.${k}` === key)?.[1] ?? key.slice(5)).toLowerCase()}`
  if (key.startsWith('social.')) {
    const [, net, part] = key.split('.')
    return `${net} ${part === 'url' ? 'URL' : 'ID'}`
  }
  return key
}

const listOf = (keys: string[]) => keys.map(labelOf).join(', ')

function ErrorLine({ what, error, retry }: { what: string; error: unknown; retry: () => void }) {
  return (
    <p role="alert" className="rounded-md border border-danger/30 bg-danger-bg px-3 py-2 text-xs text-danger-fg">
      Couldn’t load {what}: {error instanceof Error ? error.message : 'Unknown error.'}{' '}
      <button type="button" onClick={retry} className="font-semibold underline">
        Retry
      </button>
    </p>
  )
}

const NOT_AVAILABLE = 'Not available'

export function CompanyOrganizationSetup() {
  const settingsQuery = useGeneralSettings()
  const settings = settingsQuery.data
  // core/fapi/company.php: name, country, TPIN (the ZRA one), branch code, address, town, zip, email, phone, VRN, VAT ID.
  const companyQuery = useCompanyAccountDetails()
  const company = companyQuery.data
  const zra = company?.zra ?? null
  // admin/fapi/consts.php: every other value of the classic tabs (companySetup.data.ts).
  const constsQuery = useCompanyConstants()
  const consts = constsQuery.data
  // societe/fapi/meta.php: the country list (English names, as the classic select) and the business entity types.
  const lookupsQuery = useCustomerLookups()
  const lookups = lookupsQuery.data
  const { data: currencyDictionary } = useCurrencyDictionary()

  const [tab, setTab] = useState<Tab>('Company')
  const [form, setForm] = useState<Record<string, string>>({})
  // the values as stored on the server (as first read, then as last saved): Save sends only what differs from them
  const [baseline, setBaseline] = useState<Record<string, string>>({})
  const [loadedFrom, setLoadedFrom] = useState<string>('')
  const set = (key: string, value: string) => setForm((cur) => ({ ...cur, [key]: value }))
  const v = (key: string) => form[key] ?? ''

  // Fill the form once every source has answered (an edit in progress is not overwritten by a refetch).
  useEffect(() => {
    if (!consts || !company || !settings) return
    const stamp = 'loaded'
    if (loadedFrom === stamp) return
    const c = (name: string): string => consts[name]?.value ?? ''
    const next: Record<string, string> = {
      name: c('MAIN_INFO_SOCIETE_NOM') || settings.app_name || '',
      address: company.address,
      zip: company.zip,
      town: company.town,
      countryId: constId(c('MAIN_INFO_SOCIETE_COUNTRY')) || (company.countryId ? String(company.countryId) : ''),
      stateId: constId(c('MAIN_INFO_SOCIETE_STATE')),
      currency: settings.currency || '',
      phone: company.phone,
      email: company.email,
      vrn: company.vrn,
    }
    for (const [key, name] of Object.entries(COMPANY_CONSTS)) next[key] = c(name)
    if (!next.tva) next.tva = company.vatId
    next.licenseKey = c('MAIN_INFO_LICENSE_KEY')
    for (const day of DAYS_OF_WEEK) next[`hours.${day}`] = c(`MAIN_INFO_OPENINGHOURS_${day.toUpperCase()}`)
    for (const [key, , suffix] of ACCOUNTANT_FIELDS) next[`acct.${key}`] = c(`MAIN_INFO_ACCOUNTANT_${suffix}`)
    next['acct.countryId'] = constId(c('MAIN_INFO_ACCOUNTANT_COUNTRY'))
    next['acct.stateId'] = constId(c('MAIN_INFO_ACCOUNTANT_STATE'))
    for (const net of SOCIAL_NETWORKS) {
      next[`social.${net}.url`] = c(`MAIN_INFO_SOCIETE_${net.toUpperCase()}_URL`)
      next[`social.${net}.id`] = c(`MAIN_INFO_SOCIETE_${net.toUpperCase()}`)
    }
    setForm(next)
    setBaseline(next)
    setLoadedFrom(stamp)
  }, [consts, company, settings, loadedFrom])

  const licenseHidden = !!consts?.MAIN_INFO_LICENSE_KEY?.redacted

  const currencyOptions = useMemo(() => {
    const list = currencyDictionary && currencyDictionary.length ? currencyDictionary : BASE_CURRENCIES
    const code = v('currency')
    if (!code || list.some((c) => c.code === code)) return list
    return [...list, { code, label: code }]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currencyDictionary, form.currency])

  // "Zambia (ZM)", as the classic country select prints a country.
  const countryOptions = useMemo(() => (lookups?.countries ?? []).filter((c) => c.id > 0).map((c) => ({ value: String(c.id), label: c.code ? `${c.label} (${c.code})` : c.label })), [lookups])
  const countryName = (lookups?.countries ?? []).find((c) => String(c.id) === v('countryId'))?.label ?? ''
  // The business entity types of the company's country (the classic select lists Zambia's four, highest code first).
  const entityTypes = useMemo(() => {
    const prefix = `[${countryName}] `
    return (lookups?.legalForms ?? [])
      .filter((f) => countryName && f.label.startsWith(prefix))
      .map((f) => ({ value: f.code, label: f.label.slice(prefix.length) }))
      .sort((a, b) => b.value.localeCompare(a.value))
  }, [lookups, countryName])
  const states = useCountryStates(v('countryId')).data ?? []
  const accountantStates = useCountryStates(v('acct.countryId')).data ?? []

  // Save writes each changed field into its setting constant with admin/fapi/const_save.php (API #376; the backend named it the writer of these tabs
  // under BUG-204), one call per field, sending back the row's own note, type and entity. Only a field whose constant already has a stored row is
  // written: for the others (Address, Phone, Fax, ... are empty on newecuenta and have no row) the name is not confirmed, so they are listed as not saved.
  // Country and State are stored as "239:ZM:Zambia" / "1505:CBT:Copperbelt", like the rows the classic page wrote. The logos have no upload API.
  const queryClient = useQueryClient()
  const saveConstant = useSaveConstant()
  const [saving, setSaving] = useState(false)
  const [saveResult, setSaveResult] = useState<{ saved: string[]; skipped: string[]; failed: string[]; error?: string } | null>(null)

  const storedValue = (key: string, value: string): string => {
    if (key === 'countryId') {
      const c = (lookups?.countries ?? []).find((x) => String(x.id) === value)
      return c ? `${c.id}:${c.code}:${c.label}` : value
    }
    if (key === 'stateId' && value !== '0') {
      const st = states.find((x) => x.value === value)
      return st ? `${st.value}:${st.code}:${st.name}` : value
    }
    return value
  }

  async function handleSave() {
    const changed = Object.keys(form).filter((k) => normalised(k, form[k]) !== normalised(k, baseline[k]))
    if (changed.length === 0) {
      setSaveResult({ saved: [], skipped: [], failed: [] })
      return
    }
    const skipped = changed.filter((k) => {
      const name = constantOf(k)
      const row = name ? consts?.[name] : undefined
      return !row || row.redacted
    })
    const toSave = changed.filter((k) => !skipped.includes(k))
    const saved: string[] = []
    const failed: string[] = []
    let error: string | undefined
    setSaving(true)
    for (const key of toSave) {
      const name = constantOf(key) as string
      const row = consts![name]
      try {
        await saveConstant.mutateAsync({ name, value: storedValue(key, normalised(key, form[key])), note: row.note, type: row.type, entity: row.entity })
        saved.push(key)
      } catch (e) {
        failed.push(key)
        error ??= e instanceof Error ? e.message : 'Unknown error.'
      }
    }
    setSaving(false)
    if (saved.length) {
      setBaseline((cur) => ({ ...cur, ...Object.fromEntries(saved.map((k) => [k, form[k]])) }))
      void queryClient.invalidateQueries({ queryKey: ['settings', 'companyConstants'] })
      void queryClient.invalidateQueries({ queryKey: ['settings', 'general'] })
    }
    setSaveResult({ saved, skipped, failed, error })
  }

  const saveMessage = saveResult && (
    <span>
      {saveResult.saved.length + saveResult.skipped.length + saveResult.failed.length === 0 && 'Nothing to save: no field was changed.'}
      {saveResult.saved.length > 0 && `Saved: ${listOf(saveResult.saved)}. `}
      {saveResult.skipped.length > 0 && <span className="text-warning-fg">Not saved (the server has no stored setting for it yet): {listOf(saveResult.skipped)}. </span>}
      {saveResult.failed.length > 0 && (
        <span className="text-danger-fg">
          Could not save {listOf(saveResult.failed)}: {saveResult.error}
        </span>
      )}
    </span>
  )

  const loading = !loadedFrom && (constsQuery.isLoading || companyQuery.isLoading || settingsQuery.isLoading)

  const text = (key: string, label: string, opts: { required?: boolean; textarea?: boolean } = {}) => (
    <Field label={label} required={opts.required} key={key}>
      {opts.textarea ? (
        // one line high with a resize grip, like the live boxes (the theme's 5rem textarea minimum is overridden here)
        <textarea value={v(key)} onChange={(e) => set(key, e.target.value)} rows={1} className={`${inputCls} !min-h-9 resize-y py-1.5`} disabled={loading} />
      ) : (
        <input value={v(key)} onChange={(e) => set(key, e.target.value)} className={inputCls} disabled={loading} />
      )}
    </Field>
  )

  return (
    <SetupShell
      icon={Wrench}
      title="Company/Organization"
      tabs={TABS.map((t) => (
        <button
          key={t}
          type="button"
          onClick={() => setTab(t)}
          className={`px-4 py-2 text-sm font-semibold uppercase tracking-wide border-b-2 ${tab === t ? 'border-brand text-brand' : 'border-transparent text-text-muted hover:text-text'}`}
        >
          {t}
        </button>
      ))}
      onSave={tab === 'Zra Info' ? undefined : () => void handleSave()}
      saving={saving}
      saveDisabled={saving || loading || !loadedFrom}
      saved={saveMessage || undefined}
    >
      {settingsQuery.isError && <ErrorLine what="the company settings" error={settingsQuery.error} retry={() => void settingsQuery.refetch()} />}
      {companyQuery.isError && <ErrorLine what="the company details" error={companyQuery.error} retry={() => void companyQuery.refetch()} />}
      {constsQuery.isError && <ErrorLine what="the stored company values" error={constsQuery.error} retry={() => void constsQuery.refetch()} />}
      {lookupsQuery.isError && <ErrorLine what="the country list" error={lookupsQuery.error} retry={() => void lookupsQuery.refetch()} />}

      {tab === 'Company' ? (
        <>
          <div className="rounded-lg border border-info/30 bg-info-bg px-3 py-2 text-xs text-info-fg">
            Edit the information of your company/organization. Click on &quot;Save&quot; button at the bottom of the page when done.
          </div>
          <Card className="!h-auto !p-1">
            <SectionPill>Company/Organization</SectionPill>
            <SectionGrid>
              {text('name', 'Company name', { required: true })}
              {text('address', 'Address', { textarea: true })}
              {text('zip', 'Zip')}
              {text('town', 'Town')}
              <Field label="Country" required>
                <select value={v('countryId')} onChange={(e) => { set('countryId', e.target.value); set('stateId', '') }} className={selectCls} disabled={loading}>
                  <option value="">Select…</option>
                  {countryOptions.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="State/Province">
                <select value={v('stateId') === '0' ? '' : v('stateId')} onChange={(e) => set('stateId', e.target.value)} className={selectCls} disabled={loading}>
                  <option value="">Select a state / province</option>
                  {states.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Main currency">
                <select value={v('currency')} onChange={(e) => set('currency', e.target.value)} className={selectCls} disabled={loading}>
                  {currencyOptions.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </Field>
              {text('phone', 'Phone')}
              {text('fax', 'Fax')}
              {text('email', 'EMail')}
              {text('web', 'Web')}
              <Field label="License Key">
                {/* MAIN_INFO_LICENSE_KEY (admin/fapi/consts.php, entity 0): the key the classic page prints */}
                <input
                  value={v('licenseKey')}
                  onChange={(e) => set('licenseKey', e.target.value)}
                  placeholder={licenseHidden ? 'Not available: the server hides the license key' : 'Enter license key'}
                  className={inputCls}
                  disabled={loading}
                />
              </Field>
              {text('barcode', 'Barcode')}
              {text('note', 'Note', { textarea: true })}
            </SectionGrid>
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <LogoUpload label="Logo" />
              <LogoUpload label="Logo (squarred)" />
            </div>
          </Card>

          <Card className="!h-auto !p-1">
            <SectionPill>Account Details</SectionPill>
            <SectionGrid>
              {text('managers', 'Manager(s) name (CEO, director, president...)')}
              {text('gdpr', 'Data Protection Officer (DPO, Data Privacy or GDPR contact)')}
              {text('capital', 'Capital')}
              <Field label="Business entity type">
                <select value={v('formeJuridique') === '0' ? '' : v('formeJuridique')} onChange={(e) => set('formeJuridique', e.target.value)} className={selectCls} disabled={loading}>
                  <option value="">Select a business entity type</option>
                  {entityTypes.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </Field>
              {text('tpin', 'Tpin')}
              {text('vrn', 'VRN Number')}
              {text('trackingId', 'Tracking Id')}
              {text('profId3', 'Professional ID 3')}
              {text('profId4', 'Professional ID 4')}
              {text('profId5', 'Professional ID 5')}
              {text('profId6', 'Professional ID 6')}
              {text('invoiceBackDate', 'Invoice Back Date')}
              {text('tva', 'VAT ID')}
              {text('object', 'Object of the company', { textarea: true })}
            </SectionGrid>
          </Card>

          <Card className="!h-auto">
            <SectionPill>Fiscal Year</SectionPill>
            <div className="max-w-xs">
              <Field label="Starting month of the fiscal year">
                <select value={v('fiscalMonth') || '1'} onChange={(e) => set('fiscalMonth', e.target.value)} className={selectCls} disabled={loading}>
                  {MONTHS.map((m, i) => (
                    <option key={m} value={String(i + 1)}>
                      {m}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </Card>

          <Card className="!h-auto">
            <SectionPill>Type of sales tax</SectionPill>
            <div className="max-w-xs mb-4">{text('limitTot', 'Limit For TOT')}</div>
            <label className="flex items-start gap-2 cursor-pointer">
              <input type="radio" name="optiontva" checked={v('optionTva') !== '0'} onChange={() => set('optionTva', '1')} className="mt-1 text-brand focus:ring-brand/30" />
              <span className="text-sm text-text!">Sales tax used</span>
            </label>
            <p className="text-xs text-text-muted mt-2 mb-4 leading-relaxed">
              By default when creating prospects, invoices, orders etc. the Sales Tax rate follows the active standard rule:
              <br />
              If the seller is not subject to Sales tax, then Sales tax defaults to 0. End of rule.
              <br />
              If the (seller&apos;s country = buyer&apos;s country), then the Sales tax by default equals the Sales tax of the product in the seller&apos;s country. End of rule.
              <br />
              If the seller and buyer are both in the European Community and goods are transport-related products (haulage, shipping, airline), the default VAT is 0. This rule is dependant on the
              seller&apos;s country - please consult with your accountant. The VAT should be paid by the buyer to the customs office in their country and not to the seller. End of rule.
              <br />
              If the seller and buyer are both in the European Community and the buyer is not a company (with a registered intra-Community VAT number) then the VAT defaults to the VAT rate of the
              seller&apos;s country. End of rule.
              <br />
              If the seller and buyer are both in the European Community and the buyer is a company (with a registered intra-Community VAT number), then the VAT is 0 by default. End of rule.
              <br />
              In any other case the proposed default is Sales tax=0. End of rule.
            </p>
            <label className="flex items-start gap-2 cursor-pointer">
              <input type="radio" name="optiontva" checked={v('optionTva') === '0'} onChange={() => set('optionTva', '0')} className="mt-1 text-brand focus:ring-brand/30" />
              <span className="text-sm text-text!">Sales tax is not used</span>
            </label>
            <p className="text-xs text-text-muted mt-2 leading-relaxed">By default the proposed Sales tax is 0 which can be used for cases like associations, individuals or small companies.</p>
          </Card>
        </>
      ) : tab === 'Opening hours' ? (
        <Card className="!h-auto">
          <p className="text-sm text-info-fg bg-info-bg border border-info/30 rounded-md px-3 py-2 mb-4">Enter here the regular opening hours of your company.</p>
          <SectionGrid>{DAYS_OF_WEEK.map((day) => text(`hours.${day}`, day))}</SectionGrid>
        </Card>
      ) : tab === 'Accountant' ? (
        <Card className="!h-auto">
          <p className="text-sm text-info-fg bg-info-bg border border-info/30 rounded-md px-3 py-2 mb-4">If you have an external accountant/bookkeeper, you can edit here its information.</p>
          <SectionGrid>
            {ACCOUNTANT_FIELDS.slice(0, 4).map(([key, label]) => text(`acct.${key}`, label, { textarea: key === 'address' }))}
            <Field label="Country">
              <select value={v('acct.countryId')} onChange={(e) => { set('acct.countryId', e.target.value); set('acct.stateId', '') }} className={selectCls} disabled={loading}>
                <option value="">Select…</option>
                {countryOptions.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="State/Province">
              <select value={v('acct.stateId') === '0' ? '' : v('acct.stateId')} onChange={(e) => set('acct.stateId', e.target.value)} className={selectCls} disabled={loading}>
                <option value="">Select a state / province</option>
                {accountantStates.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </Field>
            {ACCOUNTANT_FIELDS.slice(4).map(([key, label]) => text(`acct.${key}`, label, { textarea: key === 'note' }))}
          </SectionGrid>
          <div className="max-w-xs mt-3">
            {/* the classic box is empty on newecuenta; which constant holds it is not known, so it is not read */}
            {text('acct.commission', 'Sales Profit Commission %')}
          </div>
        </Card>
      ) : tab === 'Social networks' ? (
        <Card className="!h-auto space-y-4">
          {SOCIAL_NETWORKS.map((net) => (
            <div key={net}>
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm text-text-muted">{net}</span>
                <span className="text-xs text-brand cursor-default">Link</span>
              </div>
              <div className="flex items-stretch gap-0 max-w-2xl">
                <span className="flex h-7 w-9 shrink-0 items-center justify-center rounded-l-md border border-input-border bg-surface text-xs font-bold text-text-muted">{net.slice(0, 2).toUpperCase()}</span>
                <input value={v(`social.${net}.url`)} onChange={(e) => set(`social.${net}.url`, e.target.value)} placeholder="URL" aria-label={`${net} URL`} className={inputCls + ' rounded-none border-l-0'} />
                <input value={v(`social.${net}.id`)} onChange={(e) => set(`social.${net}.id`, e.target.value)} placeholder="ID" aria-label={`${net} ID`} className={inputCls + ' max-w-[10rem] rounded-l-none border-l-0'} />
              </div>
            </div>
          ))}
        </Card>
      ) : tab === 'Update Commission' ? (
        <Card className="!h-auto">
          <p className="text-sm text-info-fg bg-info-bg border border-info/30 rounded-md px-3 py-2 mb-4">If you have an external accountant/bookkeeper, you can edit here its information.</p>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs font-semibold text-text! uppercase tracking-wide border-b border-border">
                <th className="py-2 pr-4">Entity Name</th>
                <th className="py-2">Sales Profit Commission %</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={2} className="py-4 text-text-faint italic normal-case">
                  {NOT_AVAILABLE}: no API gives the commission rows (the classic table lists none on this server).
                </td>
              </tr>
            </tbody>
          </table>
        </Card>
      ) : (
        <Card className="!h-auto">
          <p className="text-sm text-info-fg bg-info-bg border border-info/30 rounded-md px-3 py-2 mb-4">If you have an external accountant/bookkeeper, you can edit here its information.</p>
          {/* the whole ZRA registration comes from core/fapi/company.php `zra` (fapi round 15, 17 Dec 2026); a row the server leaves blank prints blank, as the classic tab does */}
          <table className="w-full text-sm">
            <tbody>
              {(
                [
                  ['TPIN', zra ? zra.tpin : company?.tpin || '—'],
                  ['Tax Payer Name', zra ? zra.taxPayerName : NOT_AVAILABLE],
                  ['Scd ID', zra ? zra.sdcId : NOT_AVAILABLE],
                  ['Mcr No', zra ? zra.mrcNo : NOT_AVAILABLE],
                  ['Branch Code', zra ? zra.branchCode : company?.branchCode || '—'],
                  ['Last Invoice No', zra ? zra.lastInvoiceNo : NOT_AVAILABLE],
                  ['Last Purchase Invoice No', zra ? zra.lastPurchaseInvoiceNo : NOT_AVAILABLE],
                  ['Last Sales Invoice No', zra ? zra.lastSalesInvoiceNo : NOT_AVAILABLE],
                  ['Address', zra ? zra.address : NOT_AVAILABLE],
                  ['Province', zra ? zra.province : NOT_AVAILABLE],
                  ['Jurisdiction', zra ? zra.jurisdiction : NOT_AVAILABLE],
                  ['Town', zra ? zra.town : NOT_AVAILABLE],
                  ['Mobile', zra ? zra.mobile : NOT_AVAILABLE],
                  ['E-mail', zra ? zra.email : NOT_AVAILABLE],
                ] as const
              ).map(([label, value]) => (
                <tr key={label} className="border-b border-border last:border-0">
                  <td className="py-2.5 pr-4 font-semibold text-text! w-64 normal-case">{label}</td>
                  <td className={`py-2.5 normal-case ${value === NOT_AVAILABLE ? 'text-text-faint italic' : 'text-text!'}`}>{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </SetupShell>
  )
}
