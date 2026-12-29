import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  ArrowRight,
  BookUser,
  Briefcase,
  Check,
  ChevronDown,
  Hash,
  IdCard,
  Image,
  Landmark,
  LoaderCircle,
  MapPin,
  Scale,
  Share2,
  Tags,
  UserCheck,
  X,
} from 'lucide-react'
import { Card } from '../dashboard/DashboardKit'
import { StickyFormShell, WizardStepper } from '../layout/StickyFormShell'
import { inputClasses } from '../forms/StepFormFields'
import { createThirdParty, deleteThirdPartyLogo, updateThirdParty, uploadThirdPartyLogo } from '../../../api/customers'
import { fetchCapitalOptions, postCapitalPayment, uploadThirdPartyDocument } from '../../../api/thirdPartyCapital'
import type { CustomerProfile, ThirdPartyExtra } from '../../../features/customers/customerDetail.queries'
import { useStatesByCountry, useThirdPartyFormOptions, useThirdPartyWizardMeta } from '../../../features/customers/thirdPartyOptions.queries'
import { ROUTES } from '../../../routes'
import { serverError } from './thirdPartyFormValidation'
import { CompanyLogoField } from './CompanyLogoField'
import { MultiChoiceField } from './MultiChoiceField'
import { CapitalPaymentPanel, type CapitalPanelHandle } from './CapitalPaymentPanel'

// The "New Third Party" wizard as newecuenta draws it (societe/list.php?type=c#create, societe-wizard-v8.js, read 28 Dec 2026): four steps
// — Identity, Contact, Business, Social — each a set of titled sections in a two-column grid, with the same fields, wording, hints and
// defaults. The options come from societe/fapi/meta.php (the key twin of the session meta.php the live wizard reads); the third party is
// saved through societe/fapi/create.php / update.php, then the logo, the document and the capital payment are sent, as live does.
// Customers, prospects and vendors share it; only the "Prospect / Customer" choices and the Vendor default differ. `profile` opens it on
// a saved third party (Edit): prefilled, and only the fields the user changed are sent.

// A refusal the form can point at: `step` is the wizard step that holds the field.
class FormStepError extends Error {
  step?: number
  constructor(message: string, step?: number) {
    super(message)
    this.step = step
  }
}

type Variant = 'customer' | 'vendor' | 'prospect'
type IconType = ComponentType<{ size?: number; className?: string }>

const STEPS = ['Identity', 'Contact', 'Business', 'Social'] as const
const ZAMBIA_ID = '239'
const MULTI_KEYS = ['commercial', 'custcats', 'suppcats'] as const
type MultiKey = (typeof MULTI_KEYS)[number]

// ── Layout pieces (the live .scw-section / .scw-field) ──
function Section({ icon: Icon, title, note, children }: { icon: IconType; title: string; note?: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-surface p-4">
      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-text">
        <span className="grid h-6 w-6 place-items-center rounded-md bg-brand/10 text-brand">
          <Icon size={13} />
        </span>
        {title}
      </h3>
      {note && <p className="-mt-1 mb-3 text-xs text-text-muted">{note}</p>}
      <div className="grid grid-cols-1 gap-x-5 gap-y-3.5 sm:grid-cols-2">{children}</div>
    </section>
  )
}

function Fld({ id, label, req, hint, error, wide, children }: { id: string; label: string; req?: boolean; hint?: string; error?: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${wide ? 'sm:col-span-2' : ''}`}>
      <label htmlFor={id} className="text-xs font-medium text-text-muted">
        {label}
        {req && <span className="ml-0.5 text-danger">*</span>}
      </label>
      {children}
      {hint && <span className="text-xs text-text-faint">{hint}</span>}
      {error && (
        <span className="text-xs text-danger" role="alert">
          {error}
        </span>
      )}
    </div>
  )
}

function Sel({ id, value, onChange, options, placeholder }: { id: string; value: string; onChange: (v: string) => void; options: Array<{ value: string; label: string }>; placeholder?: string }) {
  return (
    <div className="relative">
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={`${inputClasses} appearance-none pr-8`}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown size={14} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-text-faint" />
    </div>
  )
}

// "Prospect / Customer" as the live wizard draws it: one tile per offered choice. A saved value that is not offered stays as it is with no
// tile picked (live keeps it in a hidden input).
function ClientTiles({ options, value, onChange }: { options: Array<{ value: string; label: string }>; value: string; onChange: (value: string) => void }) {
  return (
    <div role="radiogroup" aria-labelledby="tp-client-label" className="grid gap-1 rounded-lg border border-input-border bg-input-bg p-1" style={{ gridTemplateColumns: `repeat(${Math.max(1, options.length)}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <label
          key={o.value}
          className={`cursor-pointer rounded-md px-3 py-1 text-center text-sm transition-colors ${value === o.value ? 'bg-brand font-medium text-white' : 'text-text hover:bg-surface-hover'}`}
        >
          <input type="radio" name="client" value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="sr-only" />
          {o.label}
        </label>
      ))}
    </div>
  )
}

const opts = (list: Array<{ id: string | number; label: string }> | undefined) => (list ?? []).map((o) => ({ value: String(o.id), label: o.label }))
const blank = (v: string | number | null | undefined) => (v === null || v === undefined || v === '' || v === 0 || v === '0' ? '' : String(v))

export function ThirdPartyCreateForm({ variant, cancelPath, profile, extra }: { variant: Variant; cancelPath: string; profile?: CustomerProfile; extra?: ThirdPartyExtra }) {
  const type = variant === 'prospect' ? 'p' : variant === 'vendor' ? 'f' : 'c'
  const { data: formOptions, isLoading: formOptionsLoading } = useThirdPartyFormOptions()
  const metaQuery = useThirdPartyWizardMeta(type)
  const meta = metaQuery.data
  const capitalQuery = useQuery({
    queryKey: ['societe', 'capital-options', profile?.id ?? 0],
    queryFn: ({ signal }) => fetchCapitalOptions(profile?.id, signal),
    staleTime: 60 * 1000,
  })
  const capitalRef = useRef<CapitalPanelHandle | null>(null)

  const [step, setStep] = useState(0)
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [removeLogo, setRemoveLogo] = useState(false)
  const [docFile, setDocFile] = useState<File | null>(null)
  // Once created, a retry (after a refused logo, document or capital payment) must not create the third party again, nor resend what went through.
  const createdIdRef = useRef<number | null>(null)
  const doneRef = useRef({ logo: false, doc: false, capital: false })
  // the request key that stops a double capital post (capital-posting.js uid())
  const [capitalKey] = useState(() => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`)

  // The live defaults() for a new record: Mr, Customer / Prospect / none by list, vendor only from the vendor list, open, unprivileged, VAT used.
  const [values, setValues] = useState<Record<string, string>>(() => ({
    nameTitle: 'Mr',
    client: type === 'p' ? '2' : type === 'f' ? '0' : '1',
    vendor: type === 'f' ? '1' : '0',
    status: '1',
    usermode: '1',
    vat: '1',
  }))
  const [multi, setMulti] = useState<Record<MultiKey, string[]>>({ commercial: [], custcats: [], suppcats: [] })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const v = (k: string) => values[k] ?? ''
  const setField = (k: string) => (val: string) => {
    setValues((prev) => ({ ...prev, [k]: val }))
    if (errors[k]) setErrors((e) => ({ ...e, [k]: '' }))
  }

  // New record: the home country (default_country_id) and the default currency once the options are in; never over a user's pick.
  useEffect(() => {
    if (profile || !formOptions || !meta) return
    setValues((prev) => ({
      ...prev,
      countryId: prev.countryId || (formOptions.defaultCountryId ? String(formOptions.defaultCountryId) : ''),
      currency: prev.currency || meta.defaultCurrency,
    }))
  }, [profile, formOptions?.defaultCountryId, meta?.defaultCurrency])

  const { data: stateOptions } = useStatesByCountry(v('countryId') || undefined)

  // ── Edit: prefill once the options are in; remember what was loaded so only changes are saved ──
  const [prefilled, setPrefilled] = useState(!profile)
  const initialRef = useRef<Record<string, string>>({})
  const initialMultiRef = useRef<Record<MultiKey, string[]>>({ commercial: [], custcats: [], suppcats: [] })
  useEffect(() => {
    if (!profile || prefilled || !formOptions || !meta) return
    const e = extra?.extended
    const pick = (list: Array<{ value: string }>, id: string | number | null | undefined) => {
      const s = blank(id)
      return s && list.some((o) => o.value === s) ? s : ''
    }
    const loaded: Record<string, string> = {
      nameTitle: meta.nameTitles.some((t) => String(t.id) === profile.nameTitle) ? profile.nameTitle : 'Mr',
      firstName: profile.name,
      lastName: profile.lastname,
      aliasName: profile.nameAlias,
      client: String(profile.client ?? (profile.isCustomer ? 1 : 0)),
      vendor: profile.isVendor ? '1' : '0',
      groupId: pick(formOptions.customerGroups, profile.groupId),
      typentId: pick(formOptions.thirdPartyTypes, profile.typentId),
      tpin: profile.tpin,
      idprof2: profile.trackingId,
      customerCode: profile.codeClient,
      vendorCode: profile.codeFournisseur,
      branchCode: profile.branchCode,
      phone: profile.phone,
      email: profile.email,
      fax: profile.fax,
      web: profile.web,
      countryId: blank(profile.countryId),
      currency: profile.currencyCode,
      stateId: blank(e?.state_id || profile.stateId),
      town: profile.town,
      zip: profile.zip,
      address: profile.address,
      status: profile.status === 0 ? '0' : '1',
      usermode: e?.usermode === 0 ? '0' : '1',
      supervisorDetails: profile.supervisorDetails,
      formeJuridique: pick(formOptions.businessEntityTypes, profile.formeJuridiqueCode),
      effectifId: pick(formOptions.workforce, profile.effectifId),
      nrcId: pick(formOptions.nrcTypes, profile.nrcId),
      nrcNum: profile.nrcNum,
      vat: e?.assujtva_value === 0 ? '0' : '1',
      tvaIntra: profile.vatId,
      capital: profile.capital,
      incotermId: pick(formOptions.incoterms, e?.incoterm_id),
      incotermLocation: e?.location_incoterms ?? '',
      barcode: profile.barcode,
    }
    for (const n of meta.socialNetworks) loaded[`sn_${n.key}`] = e?.social_networks?.[n.key] ?? ''
    for (const [k, val] of Object.entries(loaded)) if (val === null || val === undefined) loaded[k] = ''
    const loadedMulti = {
      commercial: (e?.sales_reps ?? []).map(String),
      custcats: (e?.custcats ?? []).map(String),
      suppcats: (e?.suppcats ?? []).map(String),
    }
    initialRef.current = { ...loaded }
    initialMultiRef.current = loadedMulti
    setValues(loaded)
    setMulti(loadedMulti)
    setPrefilled(true)
  }, [profile, extra, prefilled, formOptions, meta])

  // ── What the live wizard shows or hides ──
  const countryId = v('countryId')
  const showTpin = !countryId || countryId === ZAMBIA_ID
  const isCustomer = (Number(v('client')) || 0) > 0
  const isVendor = v('vendor') === '1'
  const zra = !!meta?.zraEnabled
  const currencyCode = v('currency') || meta?.defaultCurrency || ''
  const capitalSide: 'customer' | 'vendor' = v('client') === '1' || v('client') === '3' ? 'customer' : isVendor ? 'vendor' : 'customer'

  // Step 1 gate (live validateStep1): first name always; with ZRA, TPIN (10 digits) when shown, and Branch code (3 characters) for a vendor.
  function validateIdentity(): Record<string, string> {
    const errs: Record<string, string> = {}
    if (!v('firstName').trim()) errs.firstName = 'First name is required'
    const tpin = v('tpin').trim()
    // An older record may have no TPIN: on Edit it is only insisted on when it is being changed.
    const tpinRequired = !profile || tpin !== (initialRef.current.tpin ?? '')
    if (zra && showTpin && tpinRequired) {
      if (!tpin) errs.tpin = 'TPIN is required'
      else if (!/^\d{10}$/.test(tpin)) errs.tpin = 'TPIN must be exactly 10 digits'
    }
    if (meta?.supplierEnabled && isVendor) {
      const b = v('branchCode').trim()
      if (!b && zra) errs.branchCode = 'Branch code is required'
      else if (b && b.length !== 3) errs.branchCode = 'Branch code must be exactly 3 characters'
    }
    return errs
  }

  function goStep(n: number) {
    setFormError('')
    const target = Math.max(0, Math.min(STEPS.length - 1, n))
    // Moving forward past step 1 requires a valid step 1.
    if (target > step && step === 0) {
      const errs = validateIdentity()
      setErrors(errs)
      const first = Object.values(errs).find(Boolean)
      if (first) {
        setFormError(first)
        return
      }
    }
    setStep(target)
  }

  const [formError, setFormError] = useState('')
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const num = (s: string | undefined) => (s ? Number(s) : undefined)

  // After the save, as live: the logo, the Document upload file, then the capital payment. A refusal keeps the form open (the third party
  // is saved, so a retry only sends what did not go through).
  async function afterSave(id: number, editing: boolean) {
    const fails: string[] = []
    let failStep: number | undefined
    if (!doneRef.current.logo) {
      try {
        if (logoFile) await uploadThirdPartyLogo(id, logoFile)
        else if (editing && removeLogo) await deleteThirdPartyLogo(id)
        doneRef.current.logo = true
      } catch (err) {
        fails.push(`the logo was not ${logoFile ? 'uploaded' : 'removed'}: ${serverError(err).message}`)
        failStep = 1
      }
    }
    if (!doneRef.current.doc) {
      try {
        if (docFile) await uploadThirdPartyDocument(id, docFile)
        doneRef.current.doc = true
      } catch (err) {
        fails.push(`the document was not uploaded: ${serverError(err).message}`)
        failStep ??= 2
      }
    }
    if (!doneRef.current.capital) {
      const pay = capitalRef.current?.payload() ?? null
      try {
        if (pay) await postCapitalPayment(id, pay, capitalKey)
        doneRef.current.capital = true
      } catch (err) {
        fails.push(`the capital payment was not posted: ${serverError(err).message} — record it from the Capital tile of the third party`)
        failStep ??= 2
      }
    }
    if (fails.length) throw new FormStepError(`Saved, but ${fails.join('; ')}.`, failStep)
  }

  const socialBody = () => Object.fromEntries((meta?.socialNetworks ?? []).map((n) => [n.key, v(`sn_${n.key}`).trim()]).filter(([, val]) => val))

  // POST societe/fapi/create.php (key-authenticated): client (0-3) and fournisseur (0/1) as picked, the extended fields, empty ones left out.
  const createMutation = useMutation({
    mutationFn: async (): Promise<number> => {
      if (!createdIdRef.current) {
        try {
          const created = await createThirdParty({
            name: v('firstName').trim(),
            lastname: v('lastName').trim() || undefined,
            name_title: v('nameTitle') || undefined,
            name_alias: v('aliasName').trim() || undefined,
            client: Number(v('client')) || 0,
            fournisseur: isVendor ? 1 : 0,
            group_id: isCustomer ? num(v('groupId')) : undefined,
            typent_id: num(v('typentId')),
            tpin: showTpin ? v('tpin').trim() || undefined : undefined,
            tracking: showTpin ? v('idprof2').trim() || undefined : undefined,
            code_client: isCustomer ? v('customerCode').trim() || undefined : undefined,
            code_fournisseur: meta?.supplierEnabled ? v('vendorCode').trim() || undefined : undefined,
            branch_code: isVendor ? v('branchCode').trim() || undefined : undefined,
            phone: v('phone').trim() || undefined,
            email: v('email').trim() || undefined,
            fax: v('fax').trim() || undefined,
            url: v('web').trim() || undefined,
            country_id: num(countryId),
            currency: meta?.multicurrencyEnabled ? currencyCode || undefined : undefined,
            state_id: num(v('stateId')),
            town: v('town').trim() || undefined,
            zip: v('zip').trim() || undefined,
            address: v('address').trim() || undefined,
            status: v('status') === '0' ? 0 : 1,
            usermode: v('usermode') === '0' ? 0 : 1,
            commercial: multi.commercial.length ? multi.commercial.map(Number) : undefined,
            supervisor_det: v('supervisorDetails').trim() || undefined,
            forme_juridique_code: num(v('formeJuridique')),
            effectif_id: num(v('effectifId')),
            nrc_id: v('nrcId') || undefined,
            nrc_num: v('nrcNum').trim() || undefined,
            assujtva_value: v('vat') === '0' ? 0 : 1,
            vat_number: v('tvaIntra').trim() || undefined,
            capital: num(v('capital').replace(/[\s,]/g, '')),
            custcats: isCustomer && multi.custcats.length ? multi.custcats.map(Number) : undefined,
            suppcats: multi.suppcats.length ? multi.suppcats.map(Number) : undefined,
            incoterm_id: num(v('incotermId')),
            location_incoterms: v('incotermLocation').trim() || undefined,
            barcode: v('barcode').trim() || undefined,
            ...socialBody(),
          })
          createdIdRef.current = created.id
        } catch (err) {
          const e = serverError(err)
          throw new FormStepError(e.message, e.field === 'tpin' ? 0 : undefined)
        }
      }
      await afterSave(createdIdRef.current, false)
      return createdIdRef.current
    },
    onSuccess: (id) => {
      queryClient.invalidateQueries({ queryKey: [variant === 'vendor' ? 'vendors' : 'customers', 'summary'] })
      // Live opens the new third party's card once saved.
      navigate(ROUTES.customerDetail.replace(':id', String(id)))
    },
    onError: (err: unknown) => {
      setFormError(err instanceof Error ? err.message : 'Failed to create third party')
      if (err instanceof FormStepError && err.step !== undefined) setStep(err.step)
    },
  })

  // POST societe/fapi/update.php?id= with only the fields that differ from what was loaded.
  const savedRef = useRef(false)
  const updateMutation = useMutation({
    mutationFn: async (): Promise<number> => {
      const id = profile!.id
      if (!savedRef.current) {
        const initial = initialRef.current
        const changed = (k: string) => v(k) !== (initial[k] ?? '')
        const body: Record<string, string | number | number[]> = {}
        const text: [string, string][] = [
          ['firstName', 'name'],
          ['lastName', 'lastname'],
          ['nameTitle', 'name_title'],
          ['aliasName', 'name_alias'],
          ['tpin', 'tpin'],
          ['idprof2', 'tracking'],
          ['customerCode', 'code_client'],
          ['vendorCode', 'code_fournisseur'],
          ['branchCode', 'branch_code'],
          ['phone', 'phone'],
          ['email', 'email'],
          ['fax', 'fax'],
          ['web', 'url'],
          ['town', 'town'],
          ['zip', 'zip'],
          ['address', 'address'],
          ['supervisorDetails', 'supervisor_det'],
          ['nrcId', 'nrc_id'],
          ['nrcNum', 'nrc_num'],
          ['tvaIntra', 'vat_number'],
          ['capital', 'capital'],
          ['incotermLocation', 'location_incoterms'],
          ['barcode', 'barcode'],
          ['currency', 'currency'],
          ...(meta?.socialNetworks ?? []).map((n): [string, string] => [`sn_${n.key}`, n.key]),
        ]
        for (const [k, apiKey] of text) if (changed(k)) body[apiKey] = v(k).trim()
        const ids: [string, string][] = [
          ['client', 'client'],
          ['vendor', 'fournisseur'],
          ['status', 'status'],
          ['usermode', 'usermode'],
          ['vat', 'assujtva_value'],
          ['groupId', 'group_id'],
          ['typentId', 'typent_id'],
          ['countryId', 'country_id'],
          ['stateId', 'state_id'],
          ['formeJuridique', 'forme_juridique_code'],
          ['effectifId', 'effectif_id'],
          ['incotermId', 'incoterm_id'],
        ]
        for (const [k, apiKey] of ids) if (changed(k)) body[apiKey] = Number(v(k)) || 0
        // A new vendor needs a supplier code; 'auto' asks the backend to number it (live sends the same).
        if (changed('vendor') && isVendor && !v('vendorCode').trim()) body.code_fournisseur = 'auto'
        for (const k of MULTI_KEYS) {
          if (multi[k].join(',') !== initialMultiRef.current[k].join(',')) body[k] = multi[k].map(Number)
        }
        if (Object.keys(body).length > 0) {
          try {
            await updateThirdParty({ id, ...body })
          } catch (err) {
            const e = serverError(err)
            throw new FormStepError(e.message, e.field === 'tpin' ? 0 : undefined)
          }
        }
        savedRef.current = true
      }
      await afterSave(id, true)
      return id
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

  function handleSubmit() {
    setFormError('')
    const errs = validateIdentity()
    setErrors(errs)
    const first = Object.values(errs).find(Boolean)
    if (first) {
      setFormError(first)
      setStep(0)
      return
    }
    const capErr = capitalRef.current?.validate() ?? ''
    if (capErr) {
      setFormError(capErr)
      setStep(2)
      return
    }
    if (profile) updateMutation.mutate()
    else createMutation.mutate()
  }

  const isLastStep = step === STEPS.length - 1

  if ((formOptionsLoading && !formOptions) || (metaQuery.isLoading && !meta) || !prefilled) {
    return (
      <StickyFormShell
        header={
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-11 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
              <LoaderCircle size={22} className="animate-spin" />
            </span>
            <h2 className="text-lg font-bold text-text!">Loading form...</h2>
          </div>
        }
        footerLeft={null}
        footerRight={null}
      >
        <Card className="!h-auto flex min-h-96 flex-1 items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <LoaderCircle size={32} className="animate-spin text-brand" />
            <p className="text-text-muted">Loading dropdown options...</p>
          </div>
        </Card>
      </StickyFormShell>
    )
  }

  const fo = formOptions
  const text = (id: string, extraProps: Record<string, unknown> = {}) => (
    <input id={`tp-${id}`} type="text" value={v(id)} onChange={(e) => setField(id)(e.target.value)} className={`${inputClasses} ${errors[id] ? 'border-danger' : ''}`} {...extraProps} />
  )
  const stepState = (i: number) => (i < step ? 'Done' : i === step ? 'Current' : 'Pending')
  const steps = STEPS.map((title, i) => ({ title, subtitle: stepState(i) }))
  const btn = 'flex items-center gap-1.5 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors disabled:opacity-60'
  const primary = `${btn} bg-brand text-white hover:bg-brand-hover`
  const outline = `${btn} border border-border text-text hover:bg-surface-hover`

  return (
    <StickyFormShell
      headerClassName="pt-1.5 pb-2.5"
      header={
        <>
          <p className="text-xs font-semibold uppercase tracking-wide text-text-muted" aria-live="polite">
            Step <b className="text-brand">{step + 1}</b> of {STEPS.length} · <span className="text-text">{STEPS[step]}</span>
          </p>
          <WizardStepper steps={steps} step={step} onStep={goStep} />
        </>
      }
      // live: Cancel on the left; Previous, Next and Add Third Party (primary on the last step) on the right
      footerLeft={
        <Link to={cancelPath} className={outline}>
          <X size={14} /> Cancel
        </Link>
      }
      footerRight={
        <>
          {step > 0 && (
            <button type="button" onClick={() => goStep(step - 1)} className={outline}>
              <ArrowLeft size={14} /> Previous
            </button>
          )}
          {!isLastStep && (
            <button type="button" onClick={() => goStep(step + 1)} className={primary}>
              Next <ArrowRight size={14} />
            </button>
          )}
          <button type="button" disabled={submitting} onClick={handleSubmit} className={isLastStep ? primary : outline}>
            {submitting ? <LoaderCircle size={14} className="animate-spin" /> : <Check size={14} />}
            {submitting ? (profile ? 'Saving…' : 'Creating…') : profile ? 'Save' : 'Add Third Party'}
          </button>
        </>
      }
    >
      <div className="space-y-3 pb-4">
        {step === 0 && (
          <>
            <Section icon={IdCard} title="Name and role">
              <div className="grid grid-cols-[110px_minmax(0,1fr)_minmax(0,1fr)] gap-x-5 sm:col-span-2">
                <Fld id="tp-nameTitle" label="Title">
                  <Sel id="tp-nameTitle" value={v('nameTitle')} onChange={setField('nameTitle')} options={opts(meta?.nameTitles)} />
                </Fld>
                <Fld id="tp-firstName" label="First name" req error={errors.firstName}>
                  {text('firstName', { maxLength: 128, autoComplete: 'off' })}
                </Fld>
                <Fld id="tp-lastName" label="Last name">
                  {text('lastName', { maxLength: 128, autoComplete: 'off' })}
                </Fld>
              </div>
              <Fld id="tp-aliasName" label="Company name">
                {text('aliasName', { maxLength: 128 })}
              </Fld>
              <div className="flex min-w-0 flex-col gap-1">
                <span id="tp-client-label" className="text-xs font-medium text-text-muted">
                  Prospect / Customer
                </span>
                <ClientTiles options={opts(meta?.clientTypes)} value={v('client')} onChange={setField('client')} />
              </div>
              {meta?.supplierEnabled && (
                <Fld id="tp-vendor" label="Vendor">
                  <Sel id="tp-vendor" value={v('vendor')} onChange={setField('vendor')} options={opts(meta.yesno)} />
                </Fld>
              )}
              {isCustomer && (
                <Fld id="tp-groupId" label="Customer group">
                  <Sel id="tp-groupId" value={v('groupId')} onChange={setField('groupId')} options={fo.customerGroups} placeholder="Select a group" />
                </Fld>
              )}
              <Fld id="tp-typentId" label="Third-party type">
                <Sel id="tp-typentId" value={v('typentId')} onChange={setField('typentId')} options={fo.thirdPartyTypes} placeholder="Select type" />
              </Fld>
            </Section>
            <Section icon={Hash} title="Tax registration and codes">
              {showTpin && (
                <Fld id="tp-tpin" label="TPIN" req={zra} hint="ZRA taxpayer number, 10 digits" error={errors.tpin}>
                  {text('tpin', { maxLength: 10, inputMode: 'numeric', placeholder: '10 digits', autoComplete: 'off' })}
                </Fld>
              )}
              {showTpin && (
                <Fld id="tp-idprof2" label="ID Prof 2">
                  {text('idprof2')}
                </Fld>
              )}
              {isCustomer && (
                <Fld id="tp-customerCode" label="Customer code" hint="Leave empty to generate the next code">
                  {text('customerCode', { maxLength: 15, placeholder: 'Automatic when empty' })}
                </Fld>
              )}
              {meta?.supplierEnabled && (
                <Fld id="tp-vendorCode" label="Supplier code">
                  {text('vendorCode', { maxLength: 15, placeholder: 'Automatic when empty' })}
                </Fld>
              )}
              {meta?.supplierEnabled && isVendor && (
                <Fld id="tp-branchCode" label="Branch code" req={zra} error={errors.branchCode}>
                  {text('branchCode', { maxLength: 3, placeholder: '3 characters' })}
                </Fld>
              )}
            </Section>
          </>
        )}

        {step === 1 && (
          <>
            <Section icon={BookUser} title="Contact">
              <Fld id="tp-phone" label="Phone">
                {text('phone', { type: 'tel', autoComplete: 'off' })}
              </Fld>
              <Fld id="tp-email" label="Email">
                {text('email', { type: 'email', autoComplete: 'off' })}
              </Fld>
              <Fld id="tp-fax" label="Fax">
                {text('fax')}
              </Fld>
              <Fld id="tp-web" label="Web">
                {text('web', { placeholder: 'https://' })}
              </Fld>
            </Section>
            <Section icon={MapPin} title="Address">
              <Fld id="tp-countryId" label="Country">
                <Sel
                  id="tp-countryId"
                  value={countryId}
                  onChange={(id) => {
                    // live: the states reload (none picked) and the currency follows the country's when it is offered
                    const cur = meta?.countryCurrency[id]
                    const offered = cur && fo.currencies.some((c) => c.value === cur)
                    setValues((prev) => ({ ...prev, countryId: id, stateId: '', ...(offered ? { currency: cur } : {}) }))
                  }}
                  options={fo.countries}
                  placeholder="Select country"
                />
              </Fld>
              {meta?.multicurrencyEnabled && (
                <Fld id="tp-currency" label="Currency">
                  <Sel id="tp-currency" value={currencyCode} onChange={setField('currency')} options={fo.currencies} />
                </Fld>
              )}
              <Fld id="tp-stateId" label="State / province">
                <Sel id="tp-stateId" value={v('stateId')} onChange={setField('stateId')} options={stateOptions ?? []} placeholder="—" />
              </Fld>
              <Fld id="tp-town" label="Town">
                {text('town')}
              </Fld>
              <Fld id="tp-zip" label="Zip">
                {text('zip')}
              </Fld>
              <Fld id="tp-address" label="Address" wide>
                <textarea id="tp-address" rows={2} value={v('address')} onChange={(e) => setField('address')(e.target.value)} className={inputClasses} />
              </Fld>
            </Section>
            <Section icon={Image} title="Branding">
              <CompanyLogoField
                file={logoFile}
                onFile={(f) => {
                  setLogoFile(f)
                  if (f) setRemoveLogo(false)
                  doneRef.current.logo = false
                }}
                currentUrl={profile?.logoUrl || ''}
                remove={removeLogo}
                onRemove={setRemoveLogo}
                hint="PNG or JPG, shown on documents"
              />
            </Section>
          </>
        )}

        {step === 2 && (
          <>
            <Section icon={UserCheck} title="Status and sales">
              <Fld id="tp-status" label="Status">
                <Sel id="tp-status" value={v('status')} onChange={setField('status')} options={opts(meta?.statusOptions)} />
              </Fld>
              <Fld id="tp-usermode" label="Third-party mode">
                <Sel id="tp-usermode" value={v('usermode')} onChange={setField('usermode')} options={opts(meta?.usermodeOptions)} />
              </Fld>
              <Fld id="tp-commercial" label="Sales representatives">
                <MultiChoiceField id="tp-commercial" options={fo.salesReps} value={multi.commercial} onChange={(next) => setMulti((m) => ({ ...m, commercial: next }))} />
              </Fld>
              <Fld id="tp-supervisorDetails" label="Supervisor details">
                {text('supervisorDetails', { maxLength: 128 })}
              </Fld>
            </Section>
            <Section icon={Scale} title="Legal and tax">
              <Fld id="tp-formeJuridique" label="Juridical status">
                <Sel id="tp-formeJuridique" value={v('formeJuridique')} onChange={setField('formeJuridique')} options={fo.businessEntityTypes} placeholder="Select" />
              </Fld>
              <Fld id="tp-effectifId" label="Workforce">
                <Sel id="tp-effectifId" value={v('effectifId')} onChange={setField('effectifId')} options={fo.workforce} placeholder="Select" />
              </Fld>
              <Fld id="tp-nrcId" label="NRC">
                <Sel id="tp-nrcId" value={v('nrcId')} onChange={setField('nrcId')} options={fo.nrcTypes} placeholder="Select a group" />
              </Fld>
              <Fld id="tp-nrcNum" label="NRC number">
                {text('nrcNum', { maxLength: 128 })}
              </Fld>
              <Fld id="tp-vat" label="VAT is used">
                <Sel id="tp-vat" value={v('vat')} onChange={setField('vat')} options={opts(meta?.yesno)} />
              </Fld>
              <Fld id="tp-tvaIntra" label="VAT intra">
                {text('tvaIntra', { maxLength: 20 })}
              </Fld>
            </Section>
            <Section icon={Landmark} title="Capital" note="Enter the capital to record how it was paid — as a bank entry (default) or directly in the general ledger.">
              <Fld id="tp-capital" label="Capital">
                <div className="flex">
                  <input
                    id="tp-capital"
                    type="text"
                    inputMode="decimal"
                    placeholder="0.00"
                    value={v('capital')}
                    onChange={(e) => setField('capital')(e.target.value)}
                    className={`${inputClasses} rounded-r-none`}
                  />
                  <span className="flex items-center rounded-r-lg border border-l-0 border-input-border bg-surface-hover px-2.5 text-xs font-semibold text-text-muted">{currencyCode}</span>
                </div>
              </Fld>
              <div className="hidden sm:block" />
              <CapitalPaymentPanel
                options={capitalQuery.data}
                loadError={capitalQuery.error instanceof Error ? capitalQuery.error.message : ''}
                capital={v('capital')}
                side={capitalSide}
                currency={currencyCode}
                handleRef={capitalRef}
              />
            </Section>
            <Section icon={Tags} title="Categories and other details">
              {meta?.categorieEnabled && isCustomer && (
                <Fld id="tp-custcats" label="Customer / prospect categories">
                  <MultiChoiceField id="tp-custcats" options={fo.custCategories} value={multi.custcats} onChange={(next) => setMulti((m) => ({ ...m, custcats: next }))} />
                </Fld>
              )}
              {meta?.categorieEnabled && meta.supplierEnabled && (
                <Fld id="tp-suppcats" label="Supplier categories">
                  <MultiChoiceField id="tp-suppcats" options={fo.vendorCategories} value={multi.suppcats} onChange={(next) => setMulti((m) => ({ ...m, suppcats: next }))} />
                </Fld>
              )}
              {meta?.incotermEnabled && (
                <>
                  <Fld id="tp-incotermId" label="Incoterm">
                    <Sel id="tp-incotermId" value={v('incotermId')} onChange={setField('incotermId')} options={fo.incoterms} placeholder="Select" />
                  </Fld>
                  <Fld id="tp-incotermLocation" label="Incoterm location">
                    {text('incotermLocation')}
                  </Fld>
                </>
              )}
              {meta?.barcodeEnabled && (
                <Fld id="tp-barcode" label="Barcode">
                  {text('barcode')}
                </Fld>
              )}
              <Fld id="tp-document" label="Document upload">
                <input
                  id="tp-document"
                  type="file"
                  onChange={(e) => {
                    setDocFile(e.target.files?.[0] ?? null)
                    doneRef.current.doc = false
                  }}
                  className={`${inputClasses} file:mr-3 file:rounded-md file:border-0 file:bg-surface-hover file:px-2.5 file:py-1 file:text-xs`}
                />
              </Fld>
            </Section>
          </>
        )}

        {step === 3 && (
          <Section icon={Share2} title="Web and social profiles">
            {meta?.socialNetworks.length ? (
              meta.socialNetworks.map((n) => (
                <Fld key={n.key} id={`tp-sn_${n.key}`} label={n.label}>
                  {text(`sn_${n.key}`, { maxLength: 80 })}
                </Fld>
              ))
            ) : (
              <div role="status" className="flex items-center gap-2 text-sm text-text-muted sm:col-span-2">
                <Briefcase size={14} /> No active social networks configured.
              </div>
            )}
          </Section>
        )}

        {formError && (
          <p className="text-sm text-danger" role="alert">
            {formError}
          </p>
        )}
      </div>
    </StickyFormShell>
  )
}
