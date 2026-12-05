import { useEffect, useMemo, useState } from 'react'
import { Image, ImageUp, Trash2, Wrench } from 'lucide-react'
import { resolveBackendAsset } from '../../../api/backends'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { useGeneralSettings, useEntities, useCompanyAccountDetails } from '../settings.queries'
import { useCurrencyDictionary } from '../currencyDictionary.data'
import { useProductFormOptions } from '../../products/productFormOptions.queries'
import { SetupShell } from './SetupShell'

function Field({ label, required, hint, children }: { label: string; required?: boolean; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className={`block text-xs font-medium mb-1 ${required ? 'text-danger' : 'text-text-muted'}`}>
        {label}
        {required && '*'}
        {hint && <span className="ml-1 text-[10px] font-normal text-text-faint italic">({hint})</span>}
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

const TABS = ['Company', 'Opening Hours', 'Accountant', 'Social Networks', 'Update Commission', 'ZRA Info'] as const
type Tab = (typeof TABS)[number]

const BUSINESS_ENTITY_TYPES = ['Sole Proprietorship', 'Partnership', 'Limited Company', 'Public Limited Company', 'NGO / Non-Profit', 'Government']

const DAYS_OF_WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

const SOCIAL_NETWORKS = ['Facebook', 'Skype', 'Twitter', 'Linkedin', 'Instagram', 'Snapchat', 'Googleplus', 'Youtube', 'Whatsapp', 'Diaspora']

function SocialIcon({ platform }: { platform: string }) {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-input-border bg-surface text-xs font-bold text-text-muted">
      {platform.slice(0, 2).toUpperCase()}
    </span>
  )
}

function LogoUpload({ label, imageUrl }: { label: string; imageUrl?: string }) {
  const [preview, setPreview] = useState<string | null>(null)
  const [fileName, setFileName] = useState('')
  const displayedUrl = preview ?? (imageUrl ? resolveBackendAsset(imageUrl) : null)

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
            <div className="flex h-14 w-12 flex-col items-center justify-center bg-surface text-[7px] font-semibold leading-tight text-text-faint">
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

export function CompanyOrganizationSetup() {
  const { data: settings, isLoading, isError: settingsError, error: settingsQueryError, refetch: refetchSettings } = useGeneralSettings()
  // /api/general/ no longer carries the country, TPIN and branch code; core/fapi/company.php does (live: Zambia 239, 1003222835, 001).
  const { data: company, isError: companyError, error: companyQueryError, refetch: refetchCompany } = useCompanyAccountDetails()
  const { data: formOptions, isError: formOptionsError, error: formOptionsQueryError, refetch: refetchFormOptions } = useProductFormOptions()
  const { data: entities } = useEntities()

  const [tab, setTab] = useState<Tab>('Company')

  // Fields backed by GET /api/general/ (see AccountPanel's own use of this
  // same hook). Everything else on this page has no matching column on
  // that endpoint (its field list: app_name, tpin, branch_code, country,
  // currency, timezone, entity — nothing else), so it's local-only state,
  // same "demo only" convention as the rest of this app's forms.
  const [name, setName] = useState('')
  const [countryId, setCountryId] = useState('')
  const [currencyCode, setCurrencyCode] = useState('')
  const [tpin, setTpin] = useState('')

  useEffect(() => {
    if (!settings) return
    setName(settings.app_name || '')
    setCountryId((cur) => settings.country?.split(':')[0] || cur)
    setCurrencyCode(settings.currency || '')
    setTpin((cur) => settings.tpin || cur)
  }, [settings])

  useEffect(() => {
    if (!company) return
    setCountryId((cur) => cur || (company.countryId ? String(company.countryId) : ''))
    setTpin((cur) => cur || company.tpin)
  }, [company])

  const { data: currencyDictionary } = useCurrencyDictionary()
  const currencyOptions = useMemo(() => {
    const list = currencyDictionary && currencyDictionary.length ? currencyDictionary : BASE_CURRENCIES
    if (!currencyCode || list.some((c) => c.code === currencyCode)) return list
    return [...list, { code: currencyCode, label: currencyCode }]
  }, [currencyCode, currencyDictionary])
  const countryLabelFromSettings = settings?.country?.split(':').slice(2).join(':') || company?.country || ''
  const countryOptions = useMemo(() => {
    const options = formOptions?.countries ?? []
    if (!countryId || options.some((option) => option.value === countryId)) return options
    return [...options, { value: countryId, label: countryLabelFromSettings || `Country ${countryId}` }]
  }, [countryId, countryLabelFromSettings, formOptions?.countries])

  // Local-only fields (no backend column — see comment above).
  const [address, setAddress] = useState('')
  const [zip, setZip] = useState('')
  const [town, setTown] = useState('')
  const [stateProvince, setStateProvince] = useState('')
  const [phone, setPhone] = useState('')
  const [fax, setFax] = useState('')
  const [email, setEmail] = useState('')
  const [web, setWeb] = useState('')
  const [licenseKey, setLicenseKey] = useState('')
  const [barcode, setBarcode] = useState('')
  const [note, setNote] = useState('')
  const [managerName, setManagerName] = useState('')
  const [dpo, setDpo] = useState('')
  const [capital, setCapital] = useState('')
  const [entityType, setEntityType] = useState('')
  const [vrn, setVrn] = useState('')
  const [trackingId, setTrackingId] = useState('')
  const [profId3, setProfId3] = useState('')
  const [profId4, setProfId4] = useState('')
  const [profId5, setProfId5] = useState('')
  const [profId6, setProfId6] = useState('')
  const [invoiceBackDate, setInvoiceBackDate] = useState('1')
  const [vatId, setVatId] = useState('')
  const [companyObject, setCompanyObject] = useState('')
  const [fiscalYearStart, setFiscalYearStart] = useState('January')
  const [limitForTot, setLimitForTot] = useState('')
  const [salesTaxMode, setSalesTaxMode] = useState('standard')

  // Opening Hours tab — local-only, no scheduling backend.
  const [openingHours, setOpeningHours] = useState<Record<string, string>>(() => Object.fromEntries(DAYS_OF_WEEK.map((d) => [d, '09.00 - 06.30'])))

  // Accountant tab — an external bookkeeper's contact details, entirely
  // separate from the company's own (above) — no backend column for any of
  // this either.
  const [accountant, setAccountant] = useState({
    name: '',
    address: '',
    zip: '',
    town: '',
    countryId: '',
    stateProvince: '',
    phone: '',
    fax: '',
    email: '',
    web: '',
    accountantCode: '',
    note: '',
    commissionPercent: '',
  })
  function setAccountantField<K extends keyof typeof accountant>(key: K, value: string) {
    setAccountant((cur) => ({ ...cur, [key]: value }))
  }

  // Social Networks tab — local-only, no social-links backend.
  const [socialNetworks, setSocialNetworks] = useState<Record<string, { url: string; id: string }>>(
    () => Object.fromEntries(SOCIAL_NETWORKS.map((p) => [p, { url: '', id: '' }])),
  )
  function setSocialField(platform: string, field: 'url' | 'id', value: string) {
    setSocialNetworks((cur) => ({ ...cur, [platform]: { ...cur[platform], [field]: value } }))
  }

  // Update Commission tab — "Entity Name" is real (GET /api/entities/, the
  // same list AccountPanel's Switch Entity picker uses); the per-entity
  // commission % itself has no backend column, so it's a local map.
  const [entityCommission, setEntityCommission] = useState<Record<number, string>>({})

  // ZRA Info tab — TPIN/Branch Code mirror the same real /api/general/
  // fields used on the Company tab (kept in sync below); everything else
  // here has no backend column.
  const [zraInfo, setZraInfo] = useState({
    taxPayerName: '',
    scdId: '',
    mcrNo: '',
    lastInvoiceNo: '',
    lastPurchaseInvoiceNo: '',
    lastSalesInvoiceNo: '',
    address: '',
    province: '',
    jurisdiction: '',
    town: '',
    mobile: '',
    email: '',
  })
  function setZraField<K extends keyof typeof zraInfo>(key: K, value: string) {
    setZraInfo((cur) => ({ ...cur, [key]: value }))
  }
  const [branchCode, setBranchCode] = useState('')
  useEffect(() => {
    if (settings) setBranchCode((cur) => settings.branch_code || cur)
  }, [settings])
  useEffect(() => {
    if (company) setBranchCode((cur) => cur || company.branchCode)
  }, [company])

  // The contact fields core/fapi/company.php returns (empty on newecuenta, as on the classic Company page).
  useEffect(() => {
    if (!company) return
    setAddress((cur) => cur || company.address)
    setZip((cur) => cur || company.zip)
    setTown((cur) => cur || company.town)
    setPhone((cur) => cur || company.phone)
    setEmail((cur) => cur || company.email)
    setVrn((cur) => cur || company.vrn)
    setVatId((cur) => cur || company.vatId)
  }, [company])

  const [saved, setSaved] = useState(false)

  // Nothing on this page has a save endpoint wired: the old handler only edited the cached settings, so the page said "Saved" and the next reload brought the old
  // values back. It now says so and sends nothing (temporary until the fields are wired to the constants writer).
  function handleSave() {
    setSaved(true)
    setTimeout(() => setSaved(false), 4000)
  }

  return (
    <SetupShell
      icon={Wrench}
      title="Company/Organization"
      tabs={TABS.map((t) => (
        <button
          key={t}
          type="button"
          onClick={() => setTab(t)}
          className={`px-4 py-2 text-sm font-semibold uppercase tracking-wide border-b-2 ${
            tab === t ? 'border-brand text-brand' : 'border-transparent text-text-muted hover:text-text'
          }`}
        >
          {t}
        </button>
      ))}
      onSave={handleSave}
      saved={saved ? 'Not saved to the server — this page has no save endpoint wired yet, so nothing was changed.' : undefined}
    >

      {tab === 'Company' ? (
        <>
          <div className="rounded-lg border border-info/30 bg-info-bg px-3 py-2 text-xs text-info-fg">
            Company name, country, currency, TPIN, branch details, address, phone, email and VRN load from the backend. The remaining fields and logo uploads are local previews; this page has no save endpoint yet.
          </div>
          {settingsError && (
            <p role="alert" className="rounded-md border border-danger/30 bg-danger-bg px-3 py-2 text-xs text-danger-fg">
              Couldn’t load live company settings: {settingsQueryError instanceof Error ? settingsQueryError.message : 'Unknown error.'}{' '}
              <button type="button" onClick={() => void refetchSettings()} className="font-semibold underline">Retry</button>
            </p>
          )}
          {companyError && (
            <p role="alert" className="rounded-md border border-danger/30 bg-danger-bg px-3 py-2 text-xs text-danger-fg">
              Couldn’t load company tax details: {companyQueryError instanceof Error ? companyQueryError.message : 'Unknown error.'}{' '}
              <button type="button" onClick={() => void refetchCompany()} className="font-semibold underline">Retry</button>
            </p>
          )}
          {formOptionsError && (
            <p role="alert" className="rounded-md border border-danger/30 bg-danger-bg px-3 py-2 text-xs text-danger-fg">
              Couldn’t load country options: {formOptionsQueryError instanceof Error ? formOptionsQueryError.message : 'Unknown error.'}{' '}
              <button type="button" onClick={() => void refetchFormOptions()} className="font-semibold underline">Retry</button>
            </p>
          )}
          <Card className="!h-auto !p-1">
            <SectionPill>Company/Organization</SectionPill>
            <SectionGrid>
              <Field label="Company name" required>
                <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} disabled={isLoading} />
              </Field>
              <Field label="Address">
                <input value={address} onChange={(e) => setAddress(e.target.value)} className={inputCls} />
              </Field>
              <Field label="Zip">
                <input value={zip} onChange={(e) => setZip(e.target.value)} className={inputCls} />
              </Field>
              <Field label="Town">
                <input value={town} onChange={(e) => setTown(e.target.value)} className={inputCls} />
              </Field>
              <Field label="Country" required>
                <select value={countryId} onChange={(e) => setCountryId(e.target.value)} className={selectCls} disabled={isLoading}>
                  <option value="">Select…</option>
                  {countryOptions.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="State/Province" hint="demo only">
                <input value={stateProvince} onChange={(e) => setStateProvince(e.target.value)} className={inputCls} />
              </Field>
              <Field label="Main currency">
                <select value={currencyCode} onChange={(e) => setCurrencyCode(e.target.value)} className={selectCls} disabled={isLoading}>
                  {currencyOptions.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Phone">
                <input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} />
              </Field>
              <Field label="Fax" hint="demo only">
                <input value={fax} onChange={(e) => setFax(e.target.value)} className={inputCls} />
              </Field>
              <Field label="EMail">
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
              </Field>
              <Field label="Web" hint="demo only">
                <input value={web} onChange={(e) => setWeb(e.target.value)} className={inputCls} />
              </Field>
              <Field label="License Key" hint="demo only">
                <input value={licenseKey} onChange={(e) => setLicenseKey(e.target.value)} placeholder="Enter license key" className={inputCls} />
              </Field>
              <Field label="Barcode" hint="demo only">
                <input value={barcode} onChange={(e) => setBarcode(e.target.value)} className={inputCls} />
              </Field>
              <Field label="Note" hint="demo only">
                <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={1} className={`${inputCls} min-h-7 resize-y py-1.5`} />
              </Field>
            </SectionGrid>
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <LogoUpload label="Logo" imageUrl={settings?.company_logo} />
              <LogoUpload label="Logo (squared)" />
            </div>
          </Card>

          <Card className="!h-auto !p-1">
            <SectionPill>Account Details</SectionPill>
            <SectionGrid>
              <Field label="Manager(s) name (CEO, director, president...)" hint="demo only">
                <input value={managerName} onChange={(e) => setManagerName(e.target.value)} className={inputCls} />
              </Field>
              <Field label="Data Protection Officer (DPO, Data Privacy or GDPR contact)" hint="demo only">
                <input value={dpo} onChange={(e) => setDpo(e.target.value)} className={inputCls} />
              </Field>
              <Field label="Capital" hint="demo only">
                <input value={capital} onChange={(e) => setCapital(e.target.value)} className={inputCls} />
              </Field>
              <Field label="Business entity type" hint="demo only">
                <select value={entityType} onChange={(e) => setEntityType(e.target.value)} className={selectCls}>
                  <option value="">Select a business entity type</option>
                  {BUSINESS_ENTITY_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Tpin">
                <input value={tpin} onChange={(e) => setTpin(e.target.value)} className={inputCls} disabled={isLoading} />
              </Field>
              <Field label="VRN Number">
                <input value={vrn} onChange={(e) => setVrn(e.target.value)} className={inputCls} />
              </Field>
              <Field label="Tracking Id" hint="demo only">
                <input value={trackingId} onChange={(e) => setTrackingId(e.target.value)} className={inputCls} />
              </Field>
              <Field label="Professional ID 3" hint="demo only">
                <input value={profId3} onChange={(e) => setProfId3(e.target.value)} className={inputCls} />
              </Field>
              <Field label="Professional ID 4" hint="demo only">
                <input value={profId4} onChange={(e) => setProfId4(e.target.value)} className={inputCls} />
              </Field>
              <Field label="Professional ID 5" hint="demo only">
                <input value={profId5} onChange={(e) => setProfId5(e.target.value)} className={inputCls} />
              </Field>
              <Field label="Professional ID 6" hint="demo only">
                <input value={profId6} onChange={(e) => setProfId6(e.target.value)} className={inputCls} />
              </Field>
              <Field label="Invoice Back Date" hint="demo only">
                <input value={invoiceBackDate} onChange={(e) => setInvoiceBackDate(e.target.value)} className={inputCls} />
              </Field>
              <Field label="VAT ID">
                <input value={vatId} onChange={(e) => setVatId(e.target.value)} className={inputCls} />
              </Field>
              <Field label="Object of the company" hint="demo only">
                <input value={companyObject} onChange={(e) => setCompanyObject(e.target.value)} className={inputCls} />
              </Field>
            </SectionGrid>
          </Card>

          <Card className="!h-auto">
            <SectionPill>Fiscal Year</SectionPill>
            <div className="max-w-xs">
              <Field label="Starting month of the fiscal year" hint="demo only">
                <select value={fiscalYearStart} onChange={(e) => setFiscalYearStart(e.target.value)} className={selectCls}>
                  {['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </Card>

          <Card className="!h-auto">
            <SectionPill>Type of sales tax</SectionPill>
            <div className="max-w-xs mb-4">
              <Field label="Limit For TOT" hint="demo only">
                <input value={limitForTot} onChange={(e) => setLimitForTot(e.target.value)} className={inputCls} />
              </Field>
            </div>
            <label className="flex items-start gap-2 cursor-pointer">
              <input type="radio" name="sales-tax-mode" checked={salesTaxMode === 'standard'} onChange={() => setSalesTaxMode('standard')} className="mt-1 text-brand focus:ring-brand/30" />
              <span className="text-sm text-text!">Sales tax used</span>
            </label>
            <p className="text-xs text-text-muted mt-2 leading-relaxed">
              By default when creating prospects, invoices, orders etc. the Sales Tax rate follows the active standard rule:
              <br />
              If the seller is not subject to Sales tax, then the Sales tax by default equals 0. End of rule.
              <br />
              If the (seller's country = buyer's country), then the Sales tax by default equals the Sales tax of the product in the seller's country. End of rule.
              <br />
              If the seller and buyer are both in the European Community and goods are transport-related products (haulage, shipping, airline), the default VAT is 0. This rule is dependant on the
              seller's country — please consult with your accountant. The VAT should be paid by the buyer to the customs office in their country and not to the seller. End of rule.
              <br />
              If the seller and buyer are both in the European Community and the buyer is not a company (with a registered intra-Community VAT number) then the VAT defaults to the VAT rate of the
              seller's country. End of rule.
              <br />
              If the seller and buyer are both in the European Community and the buyer is a company (with a registered intra-Community VAT number), then the VAT is 0 by default. End of rule.
              <br />
              In any other case the proposed default is Sales tax=0. End of rule.
            </p>
          </Card>
        </>
      ) : tab === 'Opening Hours' ? (
        <Card className="!h-auto">
          <p className="text-sm text-info-fg bg-info-bg border border-info/30 rounded-md px-3 py-2 mb-4">Enter here the regular opening hours of your company.</p>
          <SectionGrid>
            {DAYS_OF_WEEK.map((day) => (
              <Field label={day} key={day} hint="demo only">
                <input
                  value={openingHours[day]}
                  onChange={(e) => setOpeningHours((cur) => ({ ...cur, [day]: e.target.value }))}
                  className={inputCls}
                />
              </Field>
            ))}
          </SectionGrid>
        </Card>
      ) : tab === 'Accountant' ? (
        <Card className="!h-auto">
          <p className="text-sm text-info-fg bg-info-bg border border-info/30 rounded-md px-3 py-2 mb-4">If you have an external accountant/bookkeeper, you can edit here its information.</p>
          <SectionGrid>
            <Field label="Name" hint="demo only">
              <input value={accountant.name} onChange={(e) => setAccountantField('name', e.target.value)} className={inputCls} />
            </Field>
            <Field label="Address" hint="demo only">
              <input value={accountant.address} onChange={(e) => setAccountantField('address', e.target.value)} className={inputCls} />
            </Field>
            <Field label="Zip" hint="demo only">
              <input value={accountant.zip} onChange={(e) => setAccountantField('zip', e.target.value)} className={inputCls} />
            </Field>
            <Field label="Town" hint="demo only">
              <input value={accountant.town} onChange={(e) => setAccountantField('town', e.target.value)} className={inputCls} />
            </Field>
            <Field label="Country" hint="demo only">
              <select value={accountant.countryId} onChange={(e) => setAccountantField('countryId', e.target.value)} className={selectCls}>
                <option value="">Select…</option>
                {(formOptions?.countries ?? []).map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="State/Province" hint="demo only">
              <input value={accountant.stateProvince} onChange={(e) => setAccountantField('stateProvince', e.target.value)} placeholder="Select a state / province" className={inputCls} />
            </Field>
            <Field label="Phone" hint="demo only">
              <input value={accountant.phone} onChange={(e) => setAccountantField('phone', e.target.value)} className={inputCls} />
            </Field>
            <Field label="Fax" hint="demo only">
              <input value={accountant.fax} onChange={(e) => setAccountantField('fax', e.target.value)} className={inputCls} />
            </Field>
            <Field label="EMail" hint="demo only">
              <input type="email" value={accountant.email} onChange={(e) => setAccountantField('email', e.target.value)} className={inputCls} />
            </Field>
            <Field label="Web" hint="demo only">
              <input value={accountant.web} onChange={(e) => setAccountantField('web', e.target.value)} className={inputCls} />
            </Field>
            <Field label="Accountant code" hint="demo only">
              <select value={accountant.accountantCode} onChange={(e) => setAccountantField('accountantCode', e.target.value)} className={selectCls}>
                <option value="">Select…</option>
              </select>
            </Field>
            <Field label="Note" hint="demo only">
              <input value={accountant.note} onChange={(e) => setAccountantField('note', e.target.value)} className={inputCls} />
            </Field>
          </SectionGrid>
          <div className="max-w-xs mt-3">
            <Field label="Sales Profit Commission %" hint="demo only">
              <input value={accountant.commissionPercent} onChange={(e) => setAccountantField('commissionPercent', e.target.value)} className={inputCls} />
            </Field>
          </div>
        </Card>
      ) : tab === 'Social Networks' ? (
        <Card className="!h-auto space-y-4">
          {SOCIAL_NETWORKS.map((platform) => (
            <div key={platform}>
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm text-text-muted">{platform}</span>
                <span className="text-xs text-brand cursor-default">Link</span>
              </div>
              <div className="flex items-stretch gap-0 max-w-2xl">
                <SocialIcon platform={platform} />
                <input
                  value={socialNetworks[platform].url}
                  onChange={(e) => setSocialField(platform, 'url', e.target.value)}
                  placeholder="URL"
                  className={inputCls + ' rounded-l-none border-l-0'}
                />
                <input
                  value={socialNetworks[platform].id}
                  onChange={(e) => setSocialField(platform, 'id', e.target.value)}
                  placeholder="ID"
                  className={inputCls + ' max-w-[10rem] rounded-l-none border-l-0'}
                />
              </div>
            </div>
          ))}
          <p className="text-[10px] text-text-faint italic">Demo only — no social-links endpoint exists yet.</p>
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
              {(entities ?? []).length === 0 ? (
                <tr>
                  <td colSpan={2} className="py-4 text-text-faint italic">
                    No entities.
                  </td>
                </tr>
              ) : (
                (entities ?? []).map((e) => (
                  <tr key={e.id} className="border-b border-border last:border-0">
                    <td className="py-2.5 pr-4 text-text!">{e.label}</td>
                    <td className="py-2.5">
                      <input
                        value={entityCommission[e.id] ?? ''}
                        onChange={(ev) => setEntityCommission((cur) => ({ ...cur, [e.id]: ev.target.value }))}
                        placeholder="0.00"
                        className={inputCls + ' max-w-[10rem]'}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </Card>
      ) : (
        <Card className="!h-auto">
          <p className="text-sm text-info-fg bg-info-bg border border-info/30 rounded-md px-3 py-2 mb-4">If you have an external accountant/bookkeeper, you can edit here its information.</p>
          <table className="w-full text-sm">
            <tbody>
              <tr className="border-b border-border">
                <td className="py-2.5 pr-4 font-semibold text-text! w-64">TPIN</td>
                <td className="py-2.5 text-text!">{tpin || '—'}</td>
              </tr>
              <tr className="border-b border-border">
                <td className="py-2.5 pr-4 font-semibold text-text!">Tax Payer Name</td>
                <td className="py-2.5">
                  <input value={zraInfo.taxPayerName} onChange={(e) => setZraField('taxPayerName', e.target.value)} className={inputCls + ' max-w-md'} />
                </td>
              </tr>
              <tr className="border-b border-border">
                <td className="py-2.5 pr-4 font-semibold text-text!">Scd ID</td>
                <td className="py-2.5">
                  <input value={zraInfo.scdId} onChange={(e) => setZraField('scdId', e.target.value)} className={inputCls + ' max-w-md'} />
                </td>
              </tr>
              <tr className="border-b border-border">
                <td className="py-2.5 pr-4 font-semibold text-text!">Mcr No</td>
                <td className="py-2.5">
                  <input value={zraInfo.mcrNo} onChange={(e) => setZraField('mcrNo', e.target.value)} className={inputCls + ' max-w-md'} />
                </td>
              </tr>
              <tr className="border-b border-border">
                <td className="py-2.5 pr-4 font-semibold text-text!">Branch Code</td>
                <td className="py-2.5">
                  <input value={branchCode} onChange={(e) => setBranchCode(e.target.value)} className={inputCls + ' max-w-md'} disabled={isLoading} />
                </td>
              </tr>
              <tr className="border-b border-border">
                <td className="py-2.5 pr-4 font-semibold text-text!">Last Invoice No</td>
                <td className="py-2.5">
                  <input value={zraInfo.lastInvoiceNo} onChange={(e) => setZraField('lastInvoiceNo', e.target.value)} className={inputCls + ' max-w-md'} />
                </td>
              </tr>
              <tr className="border-b border-border">
                <td className="py-2.5 pr-4 font-semibold text-text!">Last Purchase Invoice No</td>
                <td className="py-2.5">
                  <input value={zraInfo.lastPurchaseInvoiceNo} onChange={(e) => setZraField('lastPurchaseInvoiceNo', e.target.value)} className={inputCls + ' max-w-md'} />
                </td>
              </tr>
              <tr className="border-b border-border">
                <td className="py-2.5 pr-4 font-semibold text-text!">Last Sales Invoice No</td>
                <td className="py-2.5">
                  <input value={zraInfo.lastSalesInvoiceNo} onChange={(e) => setZraField('lastSalesInvoiceNo', e.target.value)} className={inputCls + ' max-w-md'} />
                </td>
              </tr>
              <tr className="border-b border-border align-top">
                <td className="py-2.5 pr-4 font-semibold text-text!">Address</td>
                <td className="py-2.5">
                  <div className="grid grid-cols-2 gap-2 max-w-md">
                    <input value={zraInfo.address} onChange={(e) => setZraField('address', e.target.value)} placeholder="Address" className={inputCls} />
                    <input value={zraInfo.province} onChange={(e) => setZraField('province', e.target.value)} placeholder="Province" className={inputCls} />
                    <input value={zraInfo.jurisdiction} onChange={(e) => setZraField('jurisdiction', e.target.value)} placeholder="Jurisdiction" className={inputCls} />
                    <input value={zraInfo.town} onChange={(e) => setZraField('town', e.target.value)} placeholder="Town" className={inputCls} />
                  </div>
                </td>
              </tr>
              <tr className="border-b border-border">
                <td className="py-2.5 pr-4 font-semibold text-text!">Mobile</td>
                <td className="py-2.5">
                  <input value={zraInfo.mobile} onChange={(e) => setZraField('mobile', e.target.value)} className={inputCls + ' max-w-md'} />
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-semibold text-text!">E-Mail</td>
                <td className="py-2.5">
                  <input type="email" value={zraInfo.email} onChange={(e) => setZraField('email', e.target.value)} className={inputCls + ' max-w-md'} />
                </td>
              </tr>
            </tbody>
          </table>
        </Card>
      )}

    </SetupShell>
  )
}
