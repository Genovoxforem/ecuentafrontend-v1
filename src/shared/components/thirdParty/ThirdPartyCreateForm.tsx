import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Check,
  X,
  LoaderCircle,
  ChevronLeft,
  ChevronRight,
  Contact,
  Phone,
  Mail,
  Tag,
  Tags,
  Hash,
  Globe,
  Link2,
  MapPin,
  Coins,
  Layers,
  IdCard,
  Truck,
  User,
  UserCheck,
  Users,
  Building2,
  CircleDot,
  UserCog,
  UserRound,
  BadgeCheck,
  Shield,
  Map as MapIcon,
  Printer,
  Briefcase,
  FileText,
  FileUp,
  Percent,
  Receipt,
  Landmark,
  Ship,
  ScanLine,
  Paperclip,
} from 'lucide-react'
import { Card } from '../dashboard/DashboardKit'
import { StickyFormShell, WizardStepper } from '../layout/StickyFormShell'
import { SOCIAL_LINK_FIELDS, SocialLinksStep } from '../forms/SocialLinksStep'
import { type IconType, type FieldSpec, StepFields } from '../forms/StepFormFields'
import { createThirdParty, deleteThirdPartyLogo, updateThirdParty, uploadThirdPartyLogo } from '../../../api/customers'
import type { CustomerProfile, ThirdPartyExtra } from '../../../features/customers/customerDetail.queries'
import { useClientTypes, useThirdPartyFormOptions, useStatesByCountry } from '../../../features/customers/thirdPartyOptions.queries'
import { ROUTES } from '../../../routes'
import { isZambia, serverError, validateTpin } from './thirdPartyFormValidation'
import { CompanyLogoField } from './CompanyLogoField'

// A refusal the form can point at: `step` is the wizard step that holds the field (0 = Basic details, where the Tpin and the logo are).
class FormStepError extends Error {
  step?: number
  constructor(message: string, step?: number) {
    super(message)
    this.step = step
  }
}

const TITLE_OPTIONS = ['Mr', 'Mrs', 'Ms', 'Miss']

// The 10-digit check is a client-side format rule; the backend contract does
// not currently document an authoritative TPIN format.

// Dolibarr's societe/card.php?type=c|f|p — same "New Third Party" wizard for
// customers, vendors, and prospects, just with the Prospect/Customer +
// Vendor dropdown defaults flipped, and vendors getting an extra Branch
// Code field. Prospects behave exactly like customers on the backend (no
// separate prospect flag exists in the create payload — see the mutationFn
// below); the only difference is which value this dropdown starts on.
type Variant = 'customer' | 'vendor' | 'prospect'

// Icon shown next to each subsection heading — grouping is presentational
// only, fields still submit the same as one flat set.
const SECTION_ICONS: Record<string, IconType> = {
  'Name and role': Contact,
  'Tax registration and codes': Hash,
  'Contact and address': MapPin,
  'Status & Assignment': Briefcase,
  'Address Details': MapPin,
  'Business & Tax': Landmark,
  'Tags & Documents': Paperclip,
}

function buildStep1(variant: Variant, formOptions: ReturnType<typeof useThirdPartyFormOptions>['data'] | null): FieldSpec[] {
  const isVendor = variant === 'vendor'
  const prospectCustomerDefault = isVendor ? 'Not prospect, Not customer' : variant === 'prospect' ? 'Prospect' : 'Customer'
  
  // Options come entirely from the backend's form-options endpoint — no
  // static fallbacks. If the backend hasn't loaded yet, the selects will be
  // empty, which is the honest state rather than showing fake data.
  const countryOptions = formOptions?.countries?.map(c => c.label) ?? []
  const currencyOptions = formOptions?.currencies?.map(c => c.label) ?? []
  const defaultCurrencyLabel = currencyOptions.find((label) => /zambia/i.test(label)) ?? currencyOptions[0] ?? ''
  const customerGroupOptions = formOptions?.customerGroups?.map(g => g.label) ?? []
  const thirdPartyTypeOptions = formOptions?.thirdPartyTypes?.map(t => t.label) ?? []
  
  // Basic details as the live wizard lays it out (societe/list.php#create, newecuenta 10 Dec 2026): "Name and role" (Name, Company name,
  // Prospect / Customer, Vendor, Customer group, Third-party type), "Tax registration and codes" (TPIN, ID Prof 2, Customer code, Supplier
  // code) and "Contact and address" (Phone, Email, Country, Currency, Address). The live form leaves the two codes empty ("Automatic when
  // empty"); this one fills in the next code the backend will give, as before, since an empty code on create has not been tested here.
  const fields: FieldSpec[] = [
    // the compound Title / First name / Last name row (see NameField below); it still submits the single `name` the create endpoint requires
    { key: 'name', label: 'Name', type: 'name', required: true, section: 'Name and role' },
    { key: 'aliasName', label: 'Company name', type: 'text', icon: Tag, section: 'Name and role' },
    {
      key: 'prospectCustomer',
      label: 'Prospect / Customer',
      type: 'select',
      options: ['Customer', 'Prospect', 'Not prospect, Not customer'],
      defaultValue: prospectCustomerDefault,
      icon: UserCheck,
      section: 'Name and role',
    },
    { key: 'vendor', label: 'Vendor', type: 'select', options: ['No', 'Yes'], defaultValue: isVendor ? 'Yes' : 'No', icon: Truck, section: 'Name and role' },
    { key: 'customerGroup', label: 'Customer group', type: 'select', options: customerGroupOptions, icon: Users, placeholder: 'Select a group', section: 'Name and role' },
    { key: 'thirdPartyType', label: 'Third-party type', type: 'select', options: thirdPartyTypeOptions, icon: Layers, placeholder: 'Select type', section: 'Name and role' },
    {
      key: 'tpin',
      label: 'TPIN',
      type: 'text',
      required: true,
      icon: IdCard,
      placeholder: '10 digits',
      section: 'Tax registration and codes',
      digitsOnly: true,
      maxLength: 10,
      validate: (v) => validateTpin(v),
    },
    // Dolibarr's idprof2 (the create payload sends it as idprof2)
    { key: 'trackingId', label: 'ID Prof 2', type: 'text', icon: Hash, section: 'Tax registration and codes' },
    { key: 'customerCode', label: 'Customer code', type: 'text', defaultValue: formOptions?.nextCustomerCode ?? '', icon: Hash, placeholder: 'Automatic when empty', section: 'Tax registration and codes' },
    // "Supplier code": Dolibarr's word for a vendor code (supplier_code in the payload)
    { key: 'vendorCode', label: 'Supplier code', type: 'text', defaultValue: formOptions?.nextVendorCode ?? '', icon: Hash, placeholder: 'Automatic when empty', section: 'Tax registration and codes' },
  ]
  if (isVendor) {
    // The real backend rejects a non-empty branch_code that isn't exactly 3
    // characters (societe/api/societes.php's sc_societes_validate_create,
    // read directly) — validating this client-side surfaces that rule
    // immediately instead of only after a failed submission.
    fields.push({
      key: 'branchCode',
      label: 'Branch Code',
      type: 'text',
      icon: Building2,
      section: 'Tax registration and codes',
      validate: (v) => (v === '' || v.length === 3 ? null : 'Must be exactly 3 characters'),
    })
  }
  fields.push(
    { key: 'phone', label: 'Phone', type: 'text', icon: Phone, section: 'Contact and address' },
    { key: 'email', label: 'Email', type: 'text', icon: Mail, section: 'Contact and address' },
    { key: 'country', label: 'Country', type: 'select', options: countryOptions, defaultValue: countryOptions[0] ?? '', icon: Globe, section: 'Contact and address' },
    { key: 'currency', label: 'Currency', type: 'select', options: currencyOptions, defaultValue: defaultCurrencyLabel, icon: Coins, section: 'Contact and address' },
    { key: 'address', label: 'Address', type: 'text', icon: MapPin, section: 'Contact and address' },
  )
  return fields
}

function buildStep2(formOptions: ReturnType<typeof useThirdPartyFormOptions>['data'] | null, stateOptions: string[]): FieldSpec[] {
  // Safe defaults if formOptions is null or properties are missing
  const businessEntityOptions = formOptions?.businessEntityTypes?.map(b => b.label) ?? []
  const nrcOptions = formOptions?.nrcTypes?.map(n => n.label) ?? []
  const workforceOptions = formOptions?.workforce?.map(w => w.label) ?? []
  const incotermOptions = formOptions?.incoterms?.map(i => i.label) ?? []
  const salesRepOptions = formOptions?.salesReps?.map(r => r.label) ?? []
  const custCategoryOptions = formOptions?.custCategories?.map(c => c.label) ?? []
  const vendorCategoryOptions = formOptions?.vendorCategories?.map(c => c.label) ?? []

  return [
    { key: 'status', label: 'Status', type: 'select', options: ['Open', 'Closed'], defaultValue: 'Open', icon: CircleDot, section: 'Status & Assignment' },
    { key: 'supervisorDetails', label: 'Supervisor Details', type: 'text', icon: UserCog, section: 'Status & Assignment' },
    { key: 'employerName', label: 'Employer Name', type: 'text', icon: Building2, section: 'Status & Assignment' },
    { key: 'employeeNumber', label: 'Employee Number', type: 'text', icon: BadgeCheck, section: 'Status & Assignment' },
    { key: 'thirdPartyMode', label: 'Third-party Mode', type: 'select', options: ['unprivileged', 'privileged'], defaultValue: 'unprivileged', icon: Shield, section: 'Status & Assignment' },
    // Labeled "Allocate commercial" on the real legacy wizard (confirmed
    // live: <select name="commercial">) — same field, same payload key
    // (commercial) as this app's read-only "Sales Reps" row on the Customer
    // detail tab (societe/api/customer.php's sales_reps), not a separate
    // concept from "sales representative".
    { key: 'salesRep', label: 'Allocate commercial', type: 'select', options: salesRepOptions, icon: UserRound, section: 'Status & Assignment' },

    { key: 'zipCode', label: 'Zip Code', type: 'text', icon: MapPin, section: 'Address Details' },
    // Labeled "Town" on the real legacy wizard — Dolibarr's own town field
    // (same `town` payload key this form already sends).
    { key: 'city', label: 'Town', type: 'text', icon: MapPin, section: 'Address Details' },
    { key: 'stateProvince', label: 'State', type: 'select', options: stateOptions, icon: MapIcon, section: 'Address Details' },
    { key: 'fax', label: 'Fax', type: 'text', icon: Printer, section: 'Address Details' },

    // Labeled "Juridical status" on the real legacy wizard — Dolibarr's
    // forme_juridique_code field (same payload key this form already
    // sends), not a separate "business entity type" concept.
    { key: 'businessEntityType', label: 'Juridical status', type: 'select', options: businessEntityOptions, icon: Briefcase, section: 'Business & Tax' },
    { key: 'nrc', label: 'NRC', type: 'select', options: nrcOptions, icon: FileText, section: 'Business & Tax' },
    { key: 'nrcNumber', label: 'NRC Number', type: 'text', icon: Hash, section: 'Business & Tax' },
    { key: 'documentUpload', label: 'Document upload', type: 'file', icon: FileUp, section: 'Business & Tax' },
    // Labeled "VAT is used" on the real legacy wizard — same
    // assujtva_value payload field this form already sends.
    { key: 'salesTaxUsed', label: 'VAT is used', type: 'select', options: ['Yes', 'No'], defaultValue: 'Yes', icon: Percent, section: 'Business & Tax' },
    // Labeled "VAT Intra" on the real legacy wizard — this is Dolibarr's
    // tva_intra field (EU-style VAT/intracommunity number), confirmed by
    // this form's own create payload already sending it as tva_intra.
    { key: 'vatId', label: 'VAT Intra', type: 'text', icon: Receipt, section: 'Business & Tax' },
    { key: 'workforce', label: 'Workforce', type: 'select', options: workforceOptions, icon: Users, section: 'Business & Tax' },
    { key: 'capital', label: 'Capital', type: 'text', icon: Landmark, section: 'Business & Tax' },

    // Labeled "Customers/Prospects categories" and "Suppliers categories"
    // on the real legacy wizard — same custcats/suppcats payload fields
    // this form already sends.
    { key: 'custProspTags', label: 'Customers/Prospects categories', type: 'select', options: custCategoryOptions, icon: Tags, section: 'Categories & Links' },
    { key: 'vendorTags', label: 'Suppliers categories', type: 'select', options: vendorCategoryOptions, icon: Tags, section: 'Categories & Links' },
    { key: 'incoterms', label: 'Incoterm', type: 'select', options: incotermOptions, icon: Ship, section: 'Categories & Links' },
    { key: 'incotermLocation', label: 'Incoterm location', type: 'text', icon: MapPin, section: 'Categories & Links' },
    { key: 'barcode', label: 'Barcode', type: 'text', icon: ScanLine, section: 'Categories & Links' },
    { key: 'web', label: 'Web', type: 'text', icon: Link2, section: 'Categories & Links' },
  ]
}


// The server's wizard has three steps since 30 Nov 2026 (Basic details, Professional details, Social Media; societe/assets/js/components/societe-wizard.js). Basic details holds the name,
// Prospect / Customer, Tpin, ID Prof 2, company name, group, phone, code, email, vendor, country, address, currency and type; Professional details the rest; Social Media the links.
const STEP_SECTIONS: string[][] = [
  ['Name and role', 'Tax registration and codes', 'Contact and address'],
  ['Address Details', 'Status & Assignment', 'Business & Tax', 'Categories & Links', 'Tags & Documents'],
  [],
]

// Matches the reference wizard's compound Title + First Name + Last Name
// row — the two name parts are joined into `values.name` on every keystroke
// so the rest of the form (validation, submission) keeps reading a single
// combined name field, same as before this was split out.
// The live client values and their wording (societe/fapi/meta.php client_types, newecuenta 10 Dec 2026).
const NOT_CUSTOMER = 'Not prospect, Not customer'
const CLIENT_LABELS: Record<number, string> = { 0: NOT_CUSTOMER, 1: 'Customer', 2: 'Prospect', 3: 'Prospect / Customer' }
// Fields the live wizard marks sc-customer-only: hidden while "Not prospect, Not customer" is picked.
const CUSTOMER_ONLY = ['customerGroup', 'customerCode', 'custProspTags']

// societe/fapi create.php / update.php take `client` (0 none, 1 customer, 2 prospect, 3 prospect + customer) and `fournisseur` (0/1), which
// win over `type` (get.php `writable`, checked 11 Dec 2026), so every "Prospect / Customer" + Vendor choice of the wizard is saved as picked.
function clientValue(label: string): number | undefined {
  const found = Object.entries(CLIENT_LABELS).find(([, l]) => l === label)
  return found ? Number(found[0]) : undefined
}

// "Prospect / Customer" as the live wizard draws it: one radio tile per offered choice. A current value that is not offered stays as it is
// with no tile picked, as the live page keeps it in a hidden input.
function ClientTiles({ label, options, value, onChange }: { label: string; options: string[]; value: string; onChange: (value: string) => void }) {
  return (
    <div className="flex flex-col gap-0.5" role="radiogroup" aria-label={label}>
      <span className="text-xs font-medium text-text-muted">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <label
            key={o}
            className={`cursor-pointer rounded-lg border px-3 py-1.5 text-sm transition-colors ${
              value === o ? 'border-brand bg-brand font-medium text-white' : 'border-input-border bg-input-bg text-text hover:bg-surface-hover'
            }`}
          >
            <input type="radio" name="prospectCustomer" value={o} checked={value === o} onChange={() => onChange(o)} className="sr-only" />
            {o}
          </label>
        ))}
      </div>
    </div>
  )
}

function NameField({
  values,
  setValues,
  required,
}: {
  values: Record<string, string>
  setValues: Dispatch<SetStateAction<Record<string, string>>>
  required?: boolean
}) {
  const updateNamePart = (part: 'firstName' | 'lastName') => (value: string) =>
    setValues((prev) => {
      const next = { ...prev, [part]: value }
      next.name = `${next.firstName} ${next.lastName}`.trim()
      return next
    })
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-text-muted">
        Name
        {required && <span className="text-danger ml-0.5">*</span>}
      </span>
      <div className="flex items-stretch w-full rounded-lg border border-input-border bg-input-bg overflow-hidden transition-shadow focus-within:outline-none focus-within:ring-2 focus-within:ring-brand/30 focus-within:border-brand">
        <span className="flex items-center pl-2.5 pr-1 text-text-faint">
          <User size={15} />
        </span>
        <select
          value={values.nameTitle}
          onChange={(e) => setValues((prev) => ({ ...prev, nameTitle: e.target.value }))}
          className="shrink-0 w-14 appearance-none border-r border-input-border bg-transparent pl-1 pr-1 text-sm text-text focus:outline-none"
        >
          {TITLE_OPTIONS.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={values.firstName}
          onChange={(e) => updateNamePart('firstName')(e.target.value)}
          placeholder="First name"
          className="min-w-0 flex-1 border-r border-input-border bg-transparent px-2 py-1.5 text-sm text-text placeholder:text-text-faint focus:outline-none"
        />
        <input
          type="text"
          value={values.lastName}
          onChange={(e) => updateNamePart('lastName')(e.target.value)}
          placeholder="Last name"
          className="min-w-0 flex-1 bg-transparent px-2 py-1.5 text-sm text-text placeholder:text-text-faint focus:outline-none"
        />
      </div>
    </label>
  )
}

// Response shape from societe/api/societes.php?action=create:
// {"ok":true,"message":"Third party created","id":2071,
// "societe":{...},"redirect":"/.../societe/card.php?socid=2071"}. Errors
// use `error` in place of `ok:true` (not verified; matches this endpoint's
// list.php sibling's own {ok, error} convention).
interface CreateThirdPartyResponse {
  ok: boolean
  id?: number
  error?: string
  message?: string
}

// `profile` turns the wizard into the Edit page: the same steps, prefilled from the saved third party, and only the
// fields the user changed are sent to societe/fapi/update.php (so a field this form cannot show never gets blanked).
export function ThirdPartyCreateForm({ variant, cancelPath, profile, extra }: { variant: Variant; cancelPath: string; profile?: CustomerProfile; extra?: ThirdPartyExtra }) {
  // Fetch form options
  const { data: formOptions, isLoading: formOptionsLoading } = useThirdPartyFormOptions()
  const { data: clientTypes } = useClientTypes(variant === 'prospect' ? 'p' : variant === 'vendor' ? 'f' : 'c')
  const clientTypeLabels = clientTypes?.map((t) => t.label) ?? []

  const [step, setStep] = useState(0)
  // Company logo (societe/fapi/logo.php): a chosen file is sent after the third party is saved; `removeLogo` deletes the saved one (edit only).
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [removeLogo, setRemoveLogo] = useState(false)
  // Once created, a retry (e.g. after a refused logo) must not create the third party again.
  const createdIdRef = useRef<number | null>(null)

  const [values, setValues] = useState<Record<string, string>>(() => {
    // firstName/lastName/nameTitle back the compound NameField below; `name`
    // itself is kept in sync as their combined value on every keystroke.
    const init: Record<string, string> = { firstName: '', lastName: '', nameTitle: 'Mr' }
    // Initialize with buildStep1/buildStep2 with null formOptions to get base fields
    for (const f of [...buildStep1(variant, null), ...buildStep2(null, [])]) {
      init[f.key] = f.defaultValue ?? ''
    }
    for (const f of SOCIAL_LINK_FIELDS) {
      init[f.key] = ''
    }
    return init
  })

  // Customer Code / Vendor Code start out blank (formOptions is still
  // loading when `values` above is first initialized) — fill in the real
  // live-preview code once it arrives, same as legacy's own next-code
  // preview, but only if the user hasn't already typed something over it.
  useEffect(() => {
    // Editing a saved record: its own codes are shown, never a freshly previewed next code.
    if (!formOptions || profile) return
    setValues((prev) => ({
      ...prev,
      customerCode: prev.customerCode || formOptions.nextCustomerCode,
      vendorCode: prev.vendorCode || formOptions.nextVendorCode,
    }))
  }, [formOptions?.nextCustomerCode, formOptions?.nextVendorCode])

  // Country starts out as the bare fallback string 'Zambia' (same reason as
  // above — real formOptions isn't loaded yet when `values` is initialized),
  // which never matches any real "<Name> (<CODE>)" country label once the
  // real list arrives. Left alone, the <select> just falls back to visually
  // showing its first option while `values.country` stays stuck on the
  // unmatched fallback string underneath — which breaks selectedCountryId
  // below (State/Province would never load) and would silently submit the
  // wrong country if the user never happens to touch this field.
  //
  // Once real data loads, snap it to the installation's actual configured
  // home country (formOptions.defaultCountryId, sourced from the real
  // MAIN_INFO_SOCIETE_COUNTRY constant) — matching societe/card.php's own
  // default (`$mysoc->country_id`) exactly, rather than just picking
  // whichever country happens to sort first alphabetically. Falls back to
  // the first country in the list only if that constant is somehow unset.
  // Never overwrites an actual user selection.
  useEffect(() => {
    if (!formOptions?.countries?.length || profile) return
    const isRealCountry = formOptions.countries.some((c) => c.label === values.country)
    if (isRealCountry) return
    const home = formOptions.countries.find((c) => c.value === String(formOptions.defaultCountryId))
    setValues((prev) => ({ ...prev, country: (home ?? formOptions.countries[0]).label }))
  }, [formOptions?.countries, formOptions?.defaultCountryId])

  // Same stale-fallback problem as Country above: `values.currency` starts
  // out as the bare fallback string 'Zambian Kwacha (ZMW)' (buildStep1's
  // own fallback, used before formOptions loads), which doesn't exactly
  // match any real option once the live dict.php currency list arrives
  // (its real label is just 'Zambian Kwacha', no code suffix) — left alone
  // the <select> silently falls back to its first (alphabetical) option,
  // "Afghanistan Afghani". Snap to the real Zambian Kwacha entry once real
  // data loads, same "never overwrite an actual user selection" guard.
  useEffect(() => {
    if (!formOptions?.currencies?.length || profile) return
    const isRealCurrency = formOptions.currencies.some((c) => c.label === values.currency)
    if (isRealCurrency) return
    const zmw = formOptions.currencies.find((c) => /zambia/i.test(c.label))
    setValues((prev) => ({ ...prev, currency: (zmw ?? formOptions.currencies[0]).label }))
  }, [formOptions?.currencies])

  // State/Province is reactive to the selected Country — legacy's own field
  // (select_state($country_code), societe/card.php) works the same way — so
  // it's fetched separately from the rest of useThirdPartyFormOptions rather
  // than baked into that combined bundle.
  const selectedCountryId = formOptions?.countries?.find((c) => c.label === values.country)?.value
  const { data: stateOptionsData } = useStatesByCountry(selectedCountryId)
  const stateOptions = stateOptionsData?.map((s) => s.label) ?? []
  const selectedStateId = stateOptionsData?.find((s) => s.label === values.stateProvince)?.value
  const selectedCurrencyCode = formOptions?.currencies?.find((c) => c.label === values.currency)?.value
  const selectedThirdPartyTypeId = formOptions?.thirdPartyTypes?.find((t) => t.label === values.thirdPartyType)?.value
  const selectedWorkforceId = formOptions?.workforce?.find((w) => w.label === values.workforce)?.value
  const selectedCustomerGroupId = formOptions?.customerGroups?.find((g) => g.label === values.customerGroup)?.value
  const selectedBusinessEntityId = formOptions?.businessEntityTypes?.find((b) => b.label === values.businessEntityType)?.value
  const selectedIncotermId = formOptions?.incoterms?.find((i) => i.label === values.incoterms)?.value
  const selectedSalesRepId = formOptions?.salesReps?.find((r) => r.label === values.salesRep)?.value
  const selectedCustCategoryId = formOptions?.custCategories?.find((c) => c.label === values.custProspTags)?.value
  const selectedVendorCategoryId = formOptions?.vendorCategories?.find((c) => c.label === values.vendorTags)?.value

  // ── Edit mode: prefill once the dropdown options are in, remember what was loaded so only changes are saved ──
  const [prefilled, setPrefilled] = useState(!profile)
  // `extra` arrives with the profile (the edit module waits for both), so one prefill covers everything.
  const initialRef = useRef<Record<string, string>>({})
  const stateDone = useRef(false)
  useEffect(() => {
    if (!profile || prefilled || !formOptions) return
    const labelOf = (list: { value: string; label: string }[] | undefined, id: string | number | null | undefined) =>
      id === null || id === undefined || id === '' || id === 0 || id === '0' ? '' : (list?.find((o) => String(o.value) === String(id))?.label ?? '')
    const loaded: Record<string, string> = {
      nameTitle: TITLE_OPTIONS.includes(profile.nameTitle) ? profile.nameTitle : 'Mr',
      firstName: profile.name,
      lastName: profile.lastname,
      name: `${profile.name} ${profile.lastname}`.trim(),
      prospectCustomer: CLIENT_LABELS[profile.client] ?? (profile.isCustomer ? 'Customer' : NOT_CUSTOMER),
      vendor: profile.isVendor ? 'Yes' : 'No',
      tpin: profile.tpin,
      trackingId: profile.trackingId,
      aliasName: profile.nameAlias,
      customerGroup: labelOf(formOptions.customerGroups, profile.groupId),
      phone: profile.phone,
      customerCode: profile.codeClient,
      vendorCode: profile.codeFournisseur,
      email: profile.email,
      branchCode: profile.branchCode,
      country: labelOf(formOptions.countries, profile.countryId),
      address: profile.address,
      currency: labelOf(formOptions.currencies, profile.currencyCode),
      thirdPartyType: labelOf(formOptions.thirdPartyTypes, profile.typentId),
      status: profile.status === 0 ? 'Closed' : 'Open',
      supervisorDetails: profile.supervisorDetails,
      employerName: profile.employerName,
      employeeNumber: profile.employeeNum,
      zipCode: profile.zip,
      city: profile.town,
      fax: profile.fax,
      businessEntityType: labelOf(formOptions.businessEntityTypes, profile.formeJuridiqueCode),
      nrc: labelOf(formOptions.nrcTypes, profile.nrcId),
      nrcNumber: profile.nrcNum,
      vatId: profile.vatId,
      workforce: labelOf(formOptions.workforce, profile.effectifId),
      capital: profile.capital,
      barcode: profile.barcode,
      web: profile.web,
    }
    // The rest comes from societe/fapi/get.php's `extended` block: sales rep, tags, incoterm, VAT, mode, social links.
    if (extra) {
      const e = extra.extended
      loaded.salesRep = labelOf(formOptions.salesReps, e.sales_reps?.[0])
      loaded.custProspTags = labelOf(formOptions.custCategories, e.custcats?.[0])
      loaded.vendorTags = labelOf(formOptions.vendorCategories, e.suppcats?.[0])
      loaded.incoterms = labelOf(formOptions.incoterms, e.incoterm_id)
      loaded.incotermLocation = e.location_incoterms ?? ''
      loaded.salesTaxUsed = e.assujtva_value === 0 ? 'No' : 'Yes'
      loaded.thirdPartyMode = e.usermode === 0 ? 'privileged' : 'unprivileged'
      for (const sf of SOCIAL_LINK_FIELDS) loaded[sf.key] = e.social_networks?.[sf.key.toLowerCase()] ?? ''
    }
    setValues((prev) => {
      const merged = { ...prev, ...Object.fromEntries(Object.entries(loaded).filter(([k, v]) => v !== '' || prev[k] === undefined)) }
      // A saved value with no matching option (or an empty one) must not keep a create-time default.
      for (const [k, v] of Object.entries(loaded)) if (v === '') merged[k] = ''
      initialRef.current = { ...merged }
      return merged
    })
    setPrefilled(true)
  }, [profile, extra, prefilled, formOptions])
  // State/Province options depend on the country, so it is matched once they arrive.
  useEffect(() => {
    if (!profile || !prefilled || stateDone.current || !stateOptionsData) return
    stateDone.current = true
    const label = stateOptionsData.find((o) => String(o.value) === String(profile.stateId))?.label ?? ''
    initialRef.current = { ...initialRef.current, stateProvince: label }
    setValues((prev) => ({ ...prev, stateProvince: label }))
  }, [profile, prefilled, stateOptionsData])

  // Build steps with dynamic form options — cheap pure functions, no need to
  // memoize across every field-level state update this component makes.
  // The classic create wizard has no Employer Name / Employee Number (read 17 Nov 2026), so a new third party does not show them; editing one still does.
  const CREATE_HIDDEN = ['employerName', 'employeeNumber']
  const allFields = [...buildStep1(variant, formOptions), ...buildStep2(formOptions, stateOptions)].filter((f) => profile || !CREATE_HIDDEN.includes(f.key))
    .filter((f) => values.prospectCustomer !== NOT_CUSTOMER || !CUSTOMER_ONLY.includes(f.key))
  const assigned = new Set(STEP_SECTIONS.flat())
  const stepFields = (i: number) => allFields.filter((fl) => (fl.section ? STEP_SECTIONS[i].includes(fl.section) : i === 0 && !assigned.has(fl.section ?? '')))
  const steps = [
    { title: 'Basic details', subtitle: 'Setup basic details', fields: stepFields(0) },
    { title: 'Professional details', subtitle: 'Add professional info', fields: stepFields(1) },
    { title: 'Social Media', subtitle: 'Add social links', fields: stepFields(2) },
  ]

  const [formError, setFormError] = useState('')
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const setField = (key: string) => (value: string) => setValues((prev) => ({ ...prev, [key]: value }))

  // POST societe/fapi/create.php (key-authenticated, no CSRF token): the two choices go as client (0-3) and fournisseur (0/1).
  const createMutation = useMutation({
    mutationFn: async (): Promise<CreateThirdPartyResponse> => {
      const isVendorNow = values.vendor === 'Yes'
      const customerOnly = values.prospectCustomer !== NOT_CUSTOMER
      const selectedNrcValue = formOptions?.nrcTypes?.find((n) => n.label === values.nrc)?.value

      // societe/fapi/create.php takes the main fields and, since 16 Oct 2026, the 29 extended ones the wizard collects
      // (last name, group, sales rep, tags, legal form, workforce, incoterms, state, barcode, social links ...). Empty
      // values are left out; the response lists anything the class could not apply under `notes`.
      // Already created by an earlier attempt whose logo was refused: only the logo is sent again.
      if (createdIdRef.current) {
        if (logoFile) await sendLogo(createdIdRef.current)
        return { ok: true, id: createdIdRef.current }
      }
      try {
        const social = Object.fromEntries(SOCIAL_LINK_FIELDS.map((sf) => [sf.key.toLowerCase(), values[sf.key]?.trim() ?? '']).filter(([, v]) => v))
        const num = (v: string | undefined) => (v ? Number(v) : undefined)
        const created = await createThirdParty({
          name: values.firstName.trim() || values.name.trim(),
          client: clientValue(values.prospectCustomer),
          fournisseur: isVendorNow ? 1 : 0,
          name_alias: values.aliasName || undefined,
          email: values.email || undefined,
          phone: values.phone || undefined,
          fax: values.fax || undefined,
          url: values.web || undefined,
          address: values.address || undefined,
          zip: values.zipCode || undefined,
          town: values.city || undefined,
          country_id: selectedCountryId ? Number(selectedCountryId) : undefined,
          tpin: values.tpin.trim(),
          tracking: values.trackingId || undefined,
          vat_number: values.vatId || undefined,
          currency: selectedCurrencyCode || undefined,
          status: values.status === 'Closed' ? 0 : 1,
          lastname: values.lastName.trim() || undefined,
          name_title: values.nameTitle || undefined,
          group_id: customerOnly ? num(selectedCustomerGroupId) : undefined,
          typent_id: num(selectedThirdPartyTypeId),
          effectif_id: num(selectedWorkforceId),
          forme_juridique_code: num(selectedBusinessEntityId),
          state_id: num(selectedStateId),
          incoterm_id: num(selectedIncotermId),
          location_incoterms: values.incotermLocation || undefined,
          capital: num(values.capital),
          branch_code: values.branchCode || undefined,
          barcode: values.barcode || undefined,
          nrc_id: selectedNrcValue || undefined,
          nrc_num: values.nrcNumber || undefined,
          supervisor_det: values.supervisorDetails || undefined,
          employer_name: values.employerName || undefined,
          employee_num: values.employeeNumber || undefined,
          usermode: values.thirdPartyMode === 'privileged' ? 0 : 1,
          assujtva_value: values.salesTaxUsed === 'No' ? 0 : 1,
          commercial: selectedSalesRepId ? [Number(selectedSalesRepId)] : undefined,
          custcats: customerOnly && selectedCustCategoryId ? [Number(selectedCustCategoryId)] : undefined,
          suppcats: selectedVendorCategoryId ? [Number(selectedVendorCategoryId)] : undefined,
          ...social,
        })
        createdIdRef.current = created.id
        if (logoFile) await sendLogo(created.id)
        return { ok: true, id: created.id }
      } catch (err) {
        if (err instanceof FormStepError) throw err
        const e = serverError(err)
        throw new FormStepError(e.message, e.field === 'tpin' ? 0 : undefined)
      }
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: [variant === 'vendor' ? 'vendors' : 'customers', 'summary'] })
      // Land on the real detail page (native rebuild of societe/card.php)
      // instead of the list — matches what the legacy wizard itself does on
      // create. Falls back to cancelPath only if the response somehow
      // didn't carry an id (shouldn't happen given data.ok was already
      // checked above, but this mutation's return type marks id optional).
      navigate(data.id ? ROUTES.customerDetail.replace(':id', String(data.id)) : cancelPath)
    },
    onError: (err: unknown) => {
      setFormError(err instanceof Error ? err.message : 'Failed to create third party')
      if (err instanceof FormStepError && err.step !== undefined) setStep(err.step)
    },
  })

  // The chosen logo, after the third party is saved; a refusal names the reason (not an image: 415, too large: 413) and keeps the form open.
  async function sendLogo(id: number) {
    try {
      await uploadThirdPartyLogo(id, logoFile!)
    } catch (err) {
      throw new FormStepError(`The third party is saved, but the logo was not: ${serverError(err).message}`, 0)
    }
  }

  // POST societe/fapi/update.php?id= with only the fields that differ from what was loaded.
  const updateMutation = useMutation({
    mutationFn: async (): Promise<number> => {
      const initial = initialRef.current
      const changed = (k: string) => (values[k] ?? '') !== (initial[k] ?? '')
      const body: Record<string, string | number | number[]> = {}
      const text: [string, string][] = [
        ['aliasName', 'name_alias'],
        ['email', 'email'],
        ['phone', 'phone'],
        ['fax', 'fax'],
        ['web', 'url'],
        ['address', 'address'],
        ['zipCode', 'zip'],
        ['city', 'town'],
        ['tpin', 'tpin'],
        ['trackingId', 'tracking'],
        ['vatId', 'vat_number'],
        ['lastName', 'lastname'],
        ['nameTitle', 'name_title'],
        ['branchCode', 'branch_code'],
        ['barcode', 'barcode'],
        ['nrcNumber', 'nrc_num'],
        ['supervisorDetails', 'supervisor_det'],
        ['employerName', 'employer_name'],
        ['employeeNumber', 'employee_num'],
        ['incotermLocation', 'location_incoterms'],
        ['customerCode', 'code_client'],
        ['vendorCode', 'code_fournisseur'],
        ['capital', 'capital'],
        ...SOCIAL_LINK_FIELDS.map((sf): [string, string] => [sf.key, sf.key.toLowerCase()]),
      ]
      for (const [formKey, apiKey] of text) if (changed(formKey)) body[apiKey] = (values[formKey] ?? '').trim()
      if (changed('firstName')) body.name = values.firstName.trim()
      if (changed('status')) body.status = values.status === 'Closed' ? 0 : 1
      const client = clientValue(values.prospectCustomer)
      if (changed('prospectCustomer') && client !== undefined) body.client = client
      if (changed('vendor')) {
        body.fournisseur = values.vendor === 'Yes' ? 1 : 0
        // A new vendor needs a supplier code; 'auto' asks the backend to number it.
        if (body.fournisseur === 1 && !values.vendorCode.trim() && !changed('vendorCode')) body.code_fournisseur = 'auto'
      }
      if (changed('thirdPartyMode')) body.usermode = values.thirdPartyMode === 'privileged' ? 0 : 1
      if (changed('salesTaxUsed')) body.assujtva_value = values.salesTaxUsed === 'No' ? 0 : 1
      const ids: [string, string | undefined, string][] = [
        ['country', selectedCountryId, 'country_id'],
        ['currency', selectedCurrencyCode, 'currency'],
        ['customerGroup', selectedCustomerGroupId, 'group_id'],
        ['thirdPartyType', selectedThirdPartyTypeId, 'typent_id'],
        ['workforce', selectedWorkforceId, 'effectif_id'],
        ['businessEntityType', selectedBusinessEntityId, 'forme_juridique_code'],
        ['stateProvince', selectedStateId, 'state_id'],
        ['incoterms', selectedIncotermId, 'incoterm_id'],
        ['nrc', formOptions?.nrcTypes?.find((n) => n.label === values.nrc)?.value, 'nrc_id'],
      ]
      for (const [formKey, id, apiKey] of ids) if (changed(formKey) && id) body[apiKey] = apiKey === 'currency' || apiKey === 'nrc_id' ? id : Number(id)
      if (changed('salesRep') && selectedSalesRepId) body.commercial = [Number(selectedSalesRepId)]
      if (changed('custProspTags') && selectedCustCategoryId) body.custcats = [Number(selectedCustCategoryId)]
      if (changed('vendorTags') && selectedVendorCategoryId) body.suppcats = [Number(selectedVendorCategoryId)]
      if (Object.keys(body).length > 0) {
        try {
          await updateThirdParty({ id: profile!.id, ...body })
        } catch (err) {
          const e = serverError(err)
          throw new FormStepError(e.message, e.field === 'tpin' ? 0 : undefined)
        }
      }
      if (logoFile) await sendLogo(profile!.id)
      else if (removeLogo) {
        try {
          await deleteThirdPartyLogo(profile!.id)
        } catch (err) {
          throw new FormStepError(`The changes are saved, but the logo was not removed: ${serverError(err).message}`, 0)
        }
      }
      return profile!.id
    },
    onSuccess: (id) => {
      queryClient.invalidateQueries({ queryKey: ['customers'] })
      navigate(ROUTES.customerDetail.replace(':id', String(id)))
    },
    onError: (err: unknown) => {
      setFormError(err instanceof Error ? err.message : 'Failed to save the third party')
      if (err instanceof FormStepError && err.step !== undefined) setStep(err.step)
    },
  })
  const submitting = createMutation.isPending || updateMutation.isPending

  function validateBasicDetails() {
    if (!values.name.trim()) return 'First name is required.'
    // An older record may have no TPIN: only insist on it when creating or when it is being changed.
    const tpinRequired = !profile || values.tpin !== (initialRef.current.tpin ?? '')
    return validateTpin(values.tpin, tpinRequired, isZambia(values.country))
  }

  function handleSubmit() {
    setFormError('')
    const basicDetailsError = validateBasicDetails()
    if (basicDetailsError) {
      setFormError(basicDetailsError)
      setStep(0)
      return
    }
    // Matches the reference wizard: Third-party type only turns mandatory
    // (red label) once Prospect/Customer is set to "Prospect" — confirmed
    // by comparing societe/card.php?type=c vs type=p directly. The `> 0`
    // guard is defensive, not currently load-bearing: thirdPartyTypes now
    // comes from the real admin/dict.php?id=8 scrape (13 real options), so
    // this requirement is satisfiable again. Left in place in case that
    // source ever goes down the way /customers/lookups/ already has —
    // requiring a value nothing can satisfy would permanently block every
    // Prospect submission with no way forward, same failure mode this line
    // was originally added to fix.
    if (values.prospectCustomer === 'Prospect' && !values.thirdPartyType && (formOptions?.thirdPartyTypes?.length ?? 0) > 0) {
      setFormError('Third-party type is required for prospects.')
      setStep(0)
      return
    }
    if (profile) updateMutation.mutate()
    else createMutation.mutate()
  }

  function handleNextStep() {
    setFormError('')
    if (step === 0) {
      const basicDetailsError = validateBasicDetails()
      if (basicDetailsError) {
        setFormError(basicDetailsError)
        return
      }
    }
    setStep((current) => current + 1)
  }

  const isLastStep = step === steps.length - 1

  // Show loading state only while data is actively loading (not just when null)
  if ((formOptionsLoading && !formOptions) || !prefilled) {
    return (
      <StickyFormShell
        header={
          <div className="flex items-center gap-3">
            <span className="flex items-center justify-center w-11 h-10 rounded-xl bg-brand/10 text-brand shrink-0">
              <LoaderCircle size={22} className="animate-spin" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-text!">Loading form...</h2>
            </div>
          </div>
        }
        footerLeft={null}
        footerRight={null}
      >
        <Card className="!h-auto flex-1 flex items-center justify-center min-h-96">
          <div className="flex flex-col items-center gap-3">
            <LoaderCircle size={32} className="animate-spin text-brand" />
            <p className="text-text-muted">Loading dropdown options...</p>
          </div>
        </Card>
      </StickyFormShell>
    )
  }

  return (
    <StickyFormShell
      headerClassName="pt-1.5 pb-2.5"
      header={
        <>
          <WizardStepper steps={steps} step={step} onStep={setStep} />
        </>
      }
      // the live wizard's buttons, right-aligned in this order: Next, Cancel, Add Third Party
      footerRight={
        <>
          {step > 0 && (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="flex items-center gap-1.5 rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-text hover:bg-surface-hover transition-colors"
            >
              <ChevronLeft size={14} /> Previous
            </button>
          )}
          {!isLastStep && (
            <button
              type="button"
              onClick={handleNextStep}
              className="flex items-center gap-1.5 rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-text hover:bg-surface-hover transition-colors"
            >
              Next <ChevronRight size={14} />
            </button>
          )}
          <Link to={cancelPath} className="flex items-center gap-1.5 rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-text hover:bg-surface-hover transition-colors">
            <X size={14} /> Cancel
          </Link>
          <button
            type="button"
            disabled={submitting}
            onClick={handleSubmit}
            className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60 transition-colors"
          >
            {submitting ? <LoaderCircle size={14} className="animate-spin" /> : <Check size={14} />}
            {submitting ? (profile ? 'Saving…' : 'Creating…') : profile ? 'Save' : 'Add Third Party'}
          </button>
        </>
      }
    >
      {/* !h-auto overrides Card's default h-full — inside this flex-1 wrapper (a flex
          item with a real computed height), h-full would actually apply and clip this
          card to that height, letting its field grid visually overflow past the box
          without affecting the scroll height, which is what let the sticky footer below
          stick early and cover the last couple of rows.

          !pb-20: !h-auto alone isn't enough once a step has this many rows (step 2 grew
          past what fits) — the sticky footer overlays rather than pushes content, so
          without extra bottom clearance equal to roughly its own height, the footer still
          visually covers the Business & Tax section's last row and the Tags & Documents
          section header sitting right above it. */}
      <Card className="!h-auto flex-1 min-h-0 !pb-20">
        <>
          <StepFields
            fields={steps[step].fields}
            values={values}
            setValues={setValues}
            sectionIcons={SECTION_ICONS}
            columns={4}
            renderField={(field) =>
              field.type === 'name' ? (
                <NameField key={field.key} values={values} setValues={setValues} required={field.required} />
              ) : field.key === 'prospectCustomer' ? (
                <ClientTiles key={field.key} label={field.label} options={clientTypeLabels} value={values.prospectCustomer} onChange={setField('prospectCustomer')} />
              ) : undefined
            }
          />
          {step === 0 && (
            <CompanyLogoField
              file={logoFile}
              onFile={(f) => {
                setLogoFile(f)
                if (f) setRemoveLogo(false)
              }}
              currentUrl={profile?.logoUrl || ''}
              remove={removeLogo}
              onRemove={setRemoveLogo}
            />
          )}
          {step === 2 && <SocialLinksStep values={values} onChange={setField} />}
        </>
      </Card>

      {formError && <p className="text-sm text-danger">{formError}</p>}
    </StickyFormShell>
  )
}
