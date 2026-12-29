import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { LoaderCircle, Plus, Trash2, X } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { searchThirdParties } from '../../../api/customers'
import { useCreateContact, useContactMeta, type ContactKind } from '../contacts.queries'
import { useCustomerLookups, useStatesByCountry } from '../thirdPartyOptions.queries'
import { ContactListPage } from './ContactListPage'

// New contact, as the live contact/index.php#new (28 Dec 2026; both "Create contact" menu entries, customers and vendors, open it):
// a right-side drawer "New contact" over the Contacts/Addresses list, one form in two columns (contact_app.js buildForm), footer
// Cancel / Save. The live labels come from the page's ContactLangs. Only "First name" is required ("First name required").
// Data, all key JSON: contact/fapi/meta.php (titles, tags, social networks, `supports`), societe/fapi/search.php (the Company search:
// live looks up every third party, customers and vendors, from 2 typed letters, "CODE - name"), the countries / states of the
// customer lookups, and contact/fapi/create.php with the live body. After a save live opens the new contact's card; so does this.
const CONTROL = 'w-full text-sm rounded-md border border-input-border bg-input-bg text-text px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand/30'
const BTN = 'inline-flex items-center gap-1.5 rounded-lg border border-border px-4 py-2 text-sm font-medium text-text hover:bg-surface-hover'
const PRIMARY = 'inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60'

function Field({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={`flex flex-col gap-1 ${wide ? 'sm:col-span-2' : ''}`}>
      <span className="text-sm text-text">{label}</span>
      {children}
    </label>
  )
}

// The live Company box: a text search (placeholder "Select a third party") that lists matches from 2 letters, "No record found" if none.
function CompanyLookup({ value, onPick }: { value: { id: string; name: string }; onPick: (v: { id: string; name: string }) => void }) {
  const [text, setText] = useState(value.name)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const t = window.setTimeout(() => setQ(text.trim()), 300)
    return () => window.clearTimeout(t)
  }, [text])
  const results = useQuery({
    queryKey: ['contacts', 'company-search', q],
    queryFn: () => searchThirdParties(q, 'all', 50),
    enabled: q.length >= 2,
    staleTime: 1000 * 30,
  })
  const shown = open && q.length >= 2 && text.trim().length >= 2
  return (
    <div className="relative">
      <input
        type="text"
        autoComplete="off"
        aria-label="Company"
        placeholder="Select a third party"
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setOpen(true)
          if (value.id) onPick({ id: '', name: '' })
        }}
        onBlur={() => window.setTimeout(() => setOpen(false), 200)}
        className={CONTROL}
      />
      {shown && (
        <div className="absolute z-10 mt-1 max-h-60 w-full overflow-y-auto rounded-md border border-border bg-surface shadow-lg">
          {results.isLoading ? (
            <p className="px-3 py-2 text-sm text-text-faint">Loading…</p>
          ) : !results.data?.length ? (
            <p className="px-3 py-2 text-sm text-text-faint">No record found</p>
          ) : (
            results.data.map((r) => {
              const code = r.code_client || r.code_fournisseur || ''
              return (
                <button
                  key={r.id}
                  type="button"
                  onMouseDown={() => {
                    onPick({ id: String(r.id), name: r.name })
                    setText(r.name)
                    setOpen(false)
                  }}
                  className="block w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-hover"
                >
                  {code ? `${code} - ${r.name}` : r.name}
                </button>
              )
            })
          )}
        </div>
      )}
    </div>
  )
}

interface SocialRow {
  key: number
  code: string
  handle: string
}

export function ContactFormDrawer({ onClose, onSaved }: { onClose: () => void; onSaved: (id: number) => void }) {
  const createContact = useCreateContact()
  const { data: meta } = useContactMeta()
  const { data: lookups } = useCustomerLookups()

  const [civility, setCivility] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [company, setCompany] = useState({ id: '', name: '' })
  const [jobPosition, setJobPosition] = useState('')
  const [email, setEmail] = useState('')
  const [phonePro, setPhonePro] = useState('')
  const [phoneMobile, setPhoneMobile] = useState('')
  const [phonePerso, setPhonePerso] = useState('')
  const [fax, setFax] = useState('')
  const [address, setAddress] = useState('')
  const [zip, setZip] = useState('')
  const [town, setTown] = useState('')
  const [countryId, setCountryId] = useState('')
  const [stateId, setStateId] = useState('')
  const [birthday, setBirthday] = useState('')
  const [enabled, setEnabled] = useState(true)
  const [isPrivate, setIsPrivate] = useState(false)
  const [categoryIds, setCategoryIds] = useState<number[]>([])
  const [socialRows, setSocialRows] = useState<SocialRow[]>([])
  const [notePublic, setNotePublic] = useState('')
  const [notePrivate, setNotePrivate] = useState('')
  const [formError, setFormError] = useState('')
  const nextKey = useRef(1)
  const { data: states } = useStatesByCountry(countryId)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const networks = meta?.social_networks ?? []

  function save(e: React.FormEvent) {
    e.preventDefault()
    setFormError('')
    if (!firstName.trim()) {
      setFormError('First name required')
      return
    }
    const socialNetworks: Record<string, string> = {}
    for (const r of socialRows) if (r.code && r.handle.trim()) socialNetworks[r.code] = r.handle.trim()
    createContact.mutate(
      {
        companyId: company.id,
        firstName,
        lastName,
        jobPosition,
        address,
        town,
        zip,
        email,
        phonePro,
        phoneMobile,
        phonePerso,
        fax,
        countryId,
        stateId,
        isPrivate,
        civility,
        birthday,
        socialNetworks,
        status: enabled ? 1 : 0,
        notePublic,
        notePrivate,
        categoryIds,
      },
      {
        onSuccess: (res) => onSaved(res.id),
        onError: (err) => setFormError(err instanceof Error ? err.message : 'Could not save this contact.'),
      },
    )
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="contact-form-title"
        className="flex h-full w-full max-w-2xl flex-col border-l border-border bg-surface shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
          <h5 id="contact-form-title" data-banner-keep className="text-base font-semibold text-text!">
            New contact
          </h5>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded p-1 text-text-muted hover:bg-surface-hover hover:text-text">
            <X size={18} />
          </button>
        </div>
        <form id="contact-form" onSubmit={save} autoComplete="off" className="flex-1 overflow-y-auto px-5 py-4">
          <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
            <Field label="Title">
              <select value={civility} onChange={(e) => setCivility(e.target.value)} className={CONTROL}>
                <option value="">—</option>
                {meta?.civilities.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="First name *">
              <input type="text" value={firstName} onChange={(e) => setFirstName(e.target.value)} className={CONTROL} />
            </Field>
            <Field label="Last name">
              <input type="text" value={lastName} onChange={(e) => setLastName(e.target.value)} className={CONTROL} />
            </Field>
            <div className="flex flex-col gap-1">
              <span className="text-sm text-text">Company</span>
              <CompanyLookup value={company} onPick={setCompany} />
            </div>
            <Field label="Job position">
              <input type="text" value={jobPosition} onChange={(e) => setJobPosition(e.target.value)} className={CONTROL} />
            </Field>
            <Field label="Email">
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={CONTROL} />
            </Field>
            <Field label="Prof. phone">
              <input type="text" value={phonePro} onChange={(e) => setPhonePro(e.target.value)} className={CONTROL} />
            </Field>
            <Field label="Mobile">
              <input type="text" value={phoneMobile} onChange={(e) => setPhoneMobile(e.target.value)} className={CONTROL} />
            </Field>
            <Field label="Pers. phone">
              <input type="text" value={phonePerso} onChange={(e) => setPhonePerso(e.target.value)} className={CONTROL} />
            </Field>
            <Field label="Fax">
              <input type="text" value={fax} onChange={(e) => setFax(e.target.value)} className={CONTROL} />
            </Field>
            <Field label="Address" wide>
              <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} className={CONTROL} />
            </Field>
            <Field label="Zip Code">
              <input type="text" value={zip} onChange={(e) => setZip(e.target.value)} className={CONTROL} />
            </Field>
            <Field label="City">
              <input type="text" value={town} onChange={(e) => setTown(e.target.value)} className={CONTROL} />
            </Field>
            <Field label="Country">
              <select
                value={countryId}
                onChange={(e) => {
                  setCountryId(e.target.value)
                  setStateId('')
                }}
                className={CONTROL}
              >
                <option value="">—</option>
                {lookups?.countries.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="State/Province">
              <select value={stateId} onChange={(e) => setStateId(e.target.value)} className={CONTROL}>
                <option value="">—</option>
                {countryId &&
                  states?.map((st) => (
                    <option key={st.value} value={st.value}>
                      {st.label}
                    </option>
                  ))}
              </select>
            </Field>
            {meta?.supports?.birthday !== false && (
              <Field label="Date of birth">
                <input type="date" value={birthday} onChange={(e) => setBirthday(e.target.value)} className={CONTROL} />
              </Field>
            )}
            <Field label="Status">
              <select value={enabled ? '1' : '0'} onChange={(e) => setEnabled(e.target.value === '1')} className={CONTROL}>
                <option value="1">Enabled</option>
                <option value="0">Disabled</option>
              </select>
            </Field>
            <div className="flex flex-col gap-1">
              <span className="text-sm text-text">&nbsp;</span>
              <label className="mt-2 flex items-center gap-2 text-sm text-text">
                <input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} />
                Private
              </label>
            </div>
            <Field label="Tags/categories" wide>
              <select
                multiple
                size={4}
                value={categoryIds.map(String)}
                onChange={(e) => setCategoryIds([...e.target.selectedOptions].map((o) => Number(o.value)).filter(Boolean))}
                className={CONTROL}
              >
                {(meta?.categories ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </Field>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <span className="text-sm text-text">Social Networks</span>
              {socialRows.map((r) => (
                <div key={r.key} className="flex items-center gap-2">
                  <select
                    aria-label="Social network"
                    value={r.code}
                    onChange={(e) => setSocialRows((rows) => rows.map((x) => (x.key === r.key ? { ...x, code: e.target.value } : x)))}
                    className={`${CONTROL} max-w-[180px]`}
                  >
                    {networks.map((n) => (
                      <option key={n.code} value={n.code}>
                        {n.label}
                      </option>
                    ))}
                  </select>
                  <input
                    aria-label="Handle"
                    placeholder="handle / url"
                    value={r.handle}
                    onChange={(e) => setSocialRows((rows) => rows.map((x) => (x.key === r.key ? { ...x, handle: e.target.value } : x)))}
                    className={CONTROL}
                  />
                  <button
                    type="button"
                    aria-label="Remove"
                    onClick={() => setSocialRows((rows) => rows.filter((x) => x.key !== r.key))}
                    className="rounded-md bg-danger p-2 text-white hover:opacity-90"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
              <div>
                <button
                  type="button"
                  onClick={() => setSocialRows((rows) => [...rows, { key: nextKey.current++, code: networks[0]?.code ?? 'linkedin', handle: '' }])}
                  className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-text hover:bg-surface-hover"
                >
                  <Plus size={12} /> Add
                </button>
              </div>
            </div>
            <Field label="Note (public)" wide>
              <textarea rows={2} value={notePublic} onChange={(e) => setNotePublic(e.target.value)} className={CONTROL} />
            </Field>
            <Field label="Note (private)" wide>
              <textarea rows={2} value={notePrivate} onChange={(e) => setNotePrivate(e.target.value)} className={CONTROL} />
            </Field>
          </div>
          {formError && <p className="mt-3 text-sm text-danger">{formError}</p>}
        </form>
        <div className="flex justify-end gap-2 border-t border-border px-5 py-3">
          <button type="button" onClick={onClose} className={BTN}>
            Cancel
          </button>
          <button type="submit" form="contact-form" disabled={createContact.isPending} className={PRIMARY}>
            {createContact.isPending && <LoaderCircle size={14} className="animate-spin" />} Save
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

// /contacts/create and /vendor-contacts/create: the contact list with the New contact drawer open over it (as live).
export function ContactCreateForm({ kind = 'customer' }: { kind?: ContactKind }) {
  const navigate = useNavigate()
  const isVendor = kind === 'vendor'
  const listRoute = isVendor ? ROUTES.vendorContactList : ROUTES.contactList
  const detailRoute = isVendor ? ROUTES.vendorContactDetail : ROUTES.contactDetail
  return (
    <>
      <ContactListPage kind={kind} />
      <ContactFormDrawer onClose={() => navigate(listRoute)} onSaved={(id) => navigate(detailRoute.replace(':id', String(id)))} />
    </>
  )
}
