import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AddEventModal } from '../../agenda/components/AddEventModal'
import {
  Users,
  LoaderCircle,
  Save,
  Link2,
  Upload,
  Eye,
  CalendarPlus,
} from 'lucide-react'
import { ROUTES } from '../../../routes'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { inputClasses } from '../../../shared/components/forms/FormField'
import { SearchableSelect } from '../../../shared/components/forms/SearchableSelect'
import { LegacyObjectLink } from '../../../shared/components/LegacyObjectLink'
import {
  useQuotationContacts,
  useAddQuotationContact,
  useQuotationNotes,
  useSetQuotationNote,
  useQuotationDocuments,
  useUploadQuotationDocument,
  useLinkQuotationDocument,
  useQuotationConsumptionHistory,
  useDeclareConsumption,
  useQuotationAgenda,
} from '../quotationDetail.queries'
import { selectCls, InfoRow, type TabKey } from './QuotationDetailShared'
import { BackendFileLink } from '../../../shared/components/BackendFileLink'

function ContactsTab({ id }: { id: string }) {
  const { data, isLoading, isError } = useQuotationContacts(id)
  const addContact = useAddQuotationContact(id)

  const [userid, setUserid] = useState('')
  const [type, setType] = useState('')
  const [contactid, setContactid] = useState('')
  const [typecontact, setTypecontact] = useState('')

  if (isLoading) return <p className="p-4 text-sm text-text-muted">Loading contacts…</p>
  if (isError || !data) return <p className="p-4 text-sm text-danger">Could not load contacts.</p>
  const { options } = data
  const rows = [...data.rows.internal, ...data.rows.external].map((row) => ({
    linkid: row.linkid,
    nature: row.nature_label,
    thirdParty: row.thirdparty,
    contact: row.name,
    contactType: row.type_label,
    status: row.status_label,
  }))
  const internalUsers = options.users.map((user) => ({ value: String(user.id), label: user.name }))
  const internalTypes = options.internal_types.map((item) => ({ value: String(item.value), label: item.label }))
  const externalContacts = options.company_contacts.map((contact) => ({
    value: String(contact.id),
    label: [contact.name, contact.poste, contact.email].filter(Boolean).join(' — '),
  }))
  const externalTypes = options.external_types.map((item) => ({ value: String(item.value), label: item.label }))

  return (
    <Card className="!h-auto shrink-0 !p-0 overflow-hidden">
      <div className="px-4 py-3 border-b border-border flex items-center gap-2">
        <Users size={14} className="text-brand" />
        <h3 className="font-semibold text-text!">Contacts / Addresses</h3>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border">
              <th className="font-medium py-2 px-4">Nature of Contact</th>
              <th className="font-medium py-2 px-3">Third-Party</th>
              <th className="font-medium py-2 px-3">Users/Contacts/Addresses</th>
              <th className="font-medium py-2 px-3">Contact Type</th>
              <th className="font-medium py-2 px-4"></th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-border">
              <td className="py-2 px-4 text-text! whitespace-nowrap">
                <span className="flex items-center gap-1.5">
                  <Users size={13} className="text-text-faint" /> Users
                </span>
              </td>
              <td className="py-2 px-3 text-text-muted">{options.issuer_company || '—'}</td>
              <td className="py-2 px-3">
                <select value={userid} onChange={(e) => setUserid(e.target.value)} className={selectCls}>
                  <option value=""></option>
                  {internalUsers.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </td>
              <td className="py-2 px-3">
                <select value={type} onChange={(e) => setType(e.target.value)} className={selectCls}>
                  {internalTypes.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </td>
              <td className="py-2 px-4 text-right">
                <button
                  type="button"
                  disabled={!userid || !type || type === '0' || addContact.isPending}
                  onClick={() => addContact.mutate({ source: 'internal', userid, type })}
                  className="px-3 py-1.5 rounded-md text-xs font-medium bg-brand text-white hover:bg-brand-hover disabled:opacity-50"
                >
                  Add
                </button>
              </td>
            </tr>
            <tr className="border-b border-border">
              <td className="py-2 px-4 text-text! whitespace-nowrap">
                <span className="flex items-center gap-1.5">
                  <Users size={13} className="text-text-faint" /> Third-Party Contacts
                </span>
              </td>
              <td className="py-2 px-3 text-text-muted">
                {options.companies.find((companyOption) => companyOption.id === options.selected_company)?.name ?? '—'}
              </td>
              <td className="py-2 px-3">
                <select
                  value={contactid}
                  onChange={(e) => setContactid(e.target.value)}
                  disabled={!externalContacts.length}
                  className={`${selectCls} disabled:opacity-50`}
                >
                  {externalContacts.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </td>
              <td className="py-2 px-3">
                <select value={typecontact} onChange={(e) => setTypecontact(e.target.value)} className={selectCls}>
                  {externalTypes.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </td>
              <td className="py-2 px-4 text-right">
                <button
                  type="button"
                  disabled={!externalContacts.length || !contactid || !typecontact || addContact.isPending}
                  onClick={() => addContact.mutate({ source: 'external', contactid, typecontact })}
                  className="px-3 py-1.5 rounded-md text-xs font-medium bg-brand text-white hover:bg-brand-hover disabled:opacity-50"
                >
                  Add
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      {addContact.isError && (
        <p className="text-xs text-danger px-4 pb-3">{addContact.error instanceof Error ? addContact.error.message : 'Could not add this contact.'}</p>
      )}

      <div className="border-t border-border overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border">
              <th className="font-medium py-2 px-4">Nature of Contact</th>
              <th className="font-medium py-2 px-3">Third-Party</th>
              <th className="font-medium py-2 px-3">Users/Contacts/Addresses</th>
              <th className="font-medium py-2 px-3">Contact Type</th>
              <th className="font-medium py-2 px-4">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-6 text-center text-sm text-text-faint italic">
                  No contacts have been assigned to this quotation yet.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.linkid} className="border-b border-border last:border-0">
                  <td className="py-2 px-4 text-text!">{row.nature}</td>
                  <td className="py-2 px-3 text-text-muted">{row.thirdParty}</td>
                  <td className="py-2 px-3 text-text-muted">{row.contact}</td>
                  <td className="py-2 px-3 text-text-muted">{row.contactType}</td>
                  <td className="py-2 px-4 text-text-muted">{row.status}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function NotesTab({ id }: { id: string }) {
  const { data, isLoading, isError } = useQuotationNotes(id)
  const setNote = useSetQuotationNote(id)
  const [notePublic, setNotePublic] = useState('')
  const [notePrivate, setNotePrivate] = useState('')
  const [publicDirty, setPublicDirty] = useState(false)
  const [privateDirty, setPrivateDirty] = useState(false)

  if (isLoading) return <p className="p-4 text-sm text-text-muted">Loading notes…</p>
  if (isError || !data) return <p className="p-4 text-sm text-danger">Could not load notes.</p>

  const publicValue = publicDirty ? notePublic : data.note_public
  const privateValue = privateDirty ? notePrivate : data.note_private

  return (
    <Card className="!h-auto shrink-0">
      <h3 className="font-semibold text-text! mb-3">Notes</h3>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <span className="text-sm text-text">Note (public)</span>
          <textarea
            value={publicValue}
            onChange={(e) => {
              setNotePublic(e.target.value)
              setPublicDirty(true)
            }}
            rows={4}
            className={inputClasses}
          />
          <button
            type="button"
            disabled={setNote.isPending || !data.can_edit}
            onClick={() => setNote.mutate({ field: 'note_public', value: publicValue }, { onSuccess: () => setPublicDirty(false) })}
            className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-medium text-text hover:bg-surface-hover disabled:opacity-60"
          >
            {setNote.isPending ? <LoaderCircle size={13} className="animate-spin" /> : <Save size={13} />} Save
          </button>
        </div>
        <div className="space-y-2">
          <span className="text-sm text-text">Note (private)</span>
          <textarea
            value={privateValue}
            onChange={(e) => {
              setNotePrivate(e.target.value)
              setPrivateDirty(true)
            }}
            rows={4}
            className={inputClasses}
          />
          <button
            type="button"
            disabled={setNote.isPending || !data.can_edit}
            onClick={() => setNote.mutate({ field: 'note_private', value: privateValue }, { onSuccess: () => setPrivateDirty(false) })}
            className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-medium text-text hover:bg-surface-hover disabled:opacity-60"
          >
            {setNote.isPending ? <LoaderCircle size={13} className="animate-spin" /> : <Save size={13} />} Save
          </button>
        </div>
      </div>
      {setNote.isError && <p className="text-xs text-danger mt-3">{setNote.error instanceof Error ? setNote.error.message : 'Could not save this note.'}</p>}
    </Card>
  )
}

function DocumentsTab({ id }: { id: string }) {
  const { data, isLoading, isError } = useQuotationDocuments(id)
  const uploadDoc = useUploadQuotationDocument(id)
  const linkDoc = useLinkQuotationDocument(id)

  const [file, setFile] = useState<File | null>(null)
  const [linkUrl, setLinkUrl] = useState('')
  const [linkLabel, setLinkLabel] = useState('')

  if (isLoading) return <p className="p-4 text-sm text-text-muted">Loading linked files…</p>
  if (isError || !data) return <p className="p-4 text-sm text-danger">Could not load linked files.</p>
  const { files, links, meta } = data

  function handleUpload() {
    if (!file) return
    uploadDoc.mutate(file, { onSuccess: () => setFile(null) })
  }
  function handleLink() {
    if (!linkUrl.trim()) return
    linkDoc.mutate(
      { link: linkUrl.trim(), label: linkLabel.trim() },
      { onSuccess: () => { setLinkUrl(''); setLinkLabel('') } },
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="!h-auto shrink-0">
        <table className="w-full">
          <tbody>
            <InfoRow label="Number of attached files/documents" value={String(files.length)} />
            <InfoRow label="Total size of attached files/documents" value={`${(files.reduce((sum, item) => sum + item.size_raw, 0) / 1024).toFixed(1)} Kb`} />
          </tbody>
        </table>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="!h-auto shrink-0">
          <h3 className="font-semibold text-text! mb-3">Attach a new file/document</h3>
          <div className="space-y-3">
            <input
              type="file"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="block w-full text-sm text-text-muted file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-medium file:bg-surface-hover file:text-text hover:file:bg-border"
            />
            <button
              type="button"
              disabled={!meta.can_edit || !file || uploadDoc.isPending}
              onClick={handleUpload}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-brand text-white hover:bg-brand-hover disabled:opacity-60"
            >
              {uploadDoc.isPending ? <LoaderCircle size={13} className="animate-spin" /> : <Upload size={13} />} Upload
            </button>
            {uploadDoc.isError && <p className="text-xs text-danger">{uploadDoc.error instanceof Error ? uploadDoc.error.message : 'Could not upload the file.'}</p>}
            {uploadDoc.isSuccess && <p className="text-xs text-success">File uploaded.</p>}
          </div>
        </Card>

        <Card className="!h-auto shrink-0">
          <h3 className="font-semibold text-text! mb-3">Link a new file/document</h3>
          <div className="space-y-3">
            <input type="text" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="URL to link" className={selectCls} />
            <input type="text" value={linkLabel} onChange={(e) => setLinkLabel(e.target.value)} placeholder="Label" className={selectCls} />
            <button
              type="button"
              disabled={!meta.can_edit || !linkUrl.trim() || linkDoc.isPending}
              onClick={handleLink}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-brand text-white hover:bg-brand-hover disabled:opacity-60"
            >
              {linkDoc.isPending ? <LoaderCircle size={13} className="animate-spin" /> : <Link2 size={13} />} Link
            </button>
            {linkDoc.isError && <p className="text-xs text-danger">{linkDoc.error instanceof Error ? linkDoc.error.message : 'Could not link the file.'}</p>}
            {linkDoc.isSuccess && <p className="text-xs text-success">Link added.</p>}
          </div>
        </Card>
      </div>

      <Card className="!h-auto shrink-0 !p-0 overflow-hidden">
        <div className="px-4 py-3 border-b border-border">
          <h3 className="font-semibold text-text!">Attached files and documents</h3>
        </div>
        <div className="p-4">
          {files.length === 0 ? (
            <p className="text-sm text-text-faint italic py-6 text-center">No documents uploaded.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border">
                  <th className="font-medium py-2 pr-3">Documents</th>
                  <th className="font-medium py-2 pr-3">Size</th>
                  <th className="font-medium py-2">Date</th>
                  <th className="font-medium py-2 pl-3 text-center">Action</th>
                </tr>
              </thead>
              <tbody>
                {files.map((doc) => (
                  <tr key={doc.url} className="border-b border-border last:border-0">
                    <td className="py-2 pr-3">
                      <BackendFileLink href={doc.url} target="_blank" rel="noreferrer" className="text-brand hover:underline">
                        {doc.name}
                      </BackendFileLink>
                    </td>
                    <td className="py-2 pr-3 text-text-muted">{doc.size}</td>
                    <td className="py-2 text-text-muted">{doc.date}</td>
                    <td className="py-2 pl-3">
                      <div className="flex items-center justify-center gap-2">
                        <BackendFileLink href={doc.url} target="_blank" rel="noreferrer" title="Preview" className="text-text-faint hover:text-text">
                          <Eye size={14} />
                        </BackendFileLink>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>

      <Card className="!h-auto shrink-0 !p-0 overflow-hidden">
        <div className="px-4 py-3 border-b border-border">
          <h3 className="font-semibold text-text!">Linked files and documents</h3>
        </div>
        <div className="p-4">
          {links.length === 0 ? (
            <p className="text-sm text-text-faint italic py-6 text-center">No registered links.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border">
                  <th className="font-medium py-2 pr-3">Links</th>
                  <th className="font-medium py-2">Date</th>
                </tr>
              </thead>
              <tbody>
                {links.map((link) => (
                  <tr key={link.id} className="border-b border-border last:border-0">
                    <td className="py-2 pr-3">
                      <a href={link.url} target="_blank" rel="noreferrer" className="text-brand hover:underline">
                        {link.label}
                      </a>
                    </td>
                    <td className="py-2 text-text-muted">{link.date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>
    </div>
  )
}

function ConsumptionsTab({ id }: { id: string }) {
  const declare = useDeclareConsumption(id)
  const { data, isLoading, isError } = useQuotationConsumptionHistory(id)
  const warehouses = data?.options.warehouses ?? []
  const productOptions = (data?.options.products ?? []).map((product) => ({
    value: String(product.id),
    label: product.label,
  }))

  const [warehouseId, setWarehouseId] = useState('')
  const [productId, setProductId] = useState('')
  const [qty, setQty] = useState('')
  const [lotSerial, setLotSerial] = useState('')
  const [label, setLabel] = useState(`Consumption for the proposal (${id})`)
  const [eatBy, setEatBy] = useState('')
  const [sellBy, setSellBy] = useState('')

  function handleDeclare() {
    if (!warehouseId || !productId || !qty || (data?.options.batch_enabled && !lotSerial)) return
    declare.mutate(
      {
        productId,
        warehouseId,
        qty: Number(qty),
        label: label || data?.options.default_label || '',
        lotSerial,
        eatBy,
        sellBy,
      },
      {
        onSuccess: () => {
          setQty('')
          setLotSerial('')
        },
      },
    )
  }

  return (
    <Card className="!h-auto shrink-0">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold text-text!">Consumptions</h3>
        <Link to={ROUTES.quotationConsumptionHistory.replace(':id', id)} className="flex items-center gap-1.5 text-sm font-medium text-brand hover:underline">
          View full history
        </Link>
      </div>
      {isLoading && <p className="mb-3 text-sm text-text-muted">Loading stock options…</p>}
      {isError && <p role="alert" className="mb-3 text-sm text-danger">Could not load quotation stock options.</p>}
      {data && !data.options.can_write && <p className="mb-3 text-sm text-warning">You do not have permission to register stock consumption for this quotation.</p>}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-4">
        <div>
          <span className="text-sm text-text">
            Warehouse<span className="text-danger">*</span>
          </span>
          <select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} className={`${inputClasses} mt-1`}>
            <option value="">Select a warehouse</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.ref}
              </option>
            ))}
          </select>
        </div>
        <div>
          <span className="text-sm text-text">
            Product<span className="text-danger">*</span>
          </span>
          <div className="mt-1">
            <SearchableSelect value={productId} onChange={setProductId} options={productOptions} placeholder="Select Predefined Product/services" />
          </div>
        </div>
        <div>
          <span className="text-sm text-text">
            Number of units<span className="text-danger">*</span>
          </span>
          <input type="number" step="any" value={qty} onChange={(e) => setQty(e.target.value)} className={`${inputClasses} mt-1`} title="Negative reduces stock, positive corrects/increases it" />
        </div>
        <div>
          <span className="text-sm text-text">
          Lot/Serial number{data?.options.batch_enabled && <span className="text-danger">*</span>}
          </span>
          <input type="text" value={lotSerial} onChange={(e) => setLotSerial(e.target.value)} className={`${inputClasses} mt-1`} />
        </div>
        <div>
          <span className="text-sm text-text">Label of movement</span>
          <input type="text" value={label} onChange={(e) => setLabel(e.target.value)} className={`${inputClasses} mt-1`} />
        </div>
        {data?.options.eatby_enabled && <div>
          <span className="text-sm text-text">Eat-by date</span>
          <input type="date" value={eatBy} onChange={(e) => setEatBy(e.target.value)} className={`${inputClasses} mt-1`} />
        </div>}
        {data?.options.sellby_enabled && <div>
          <span className="text-sm text-text">Sell-by date</span>
          <input type="date" value={sellBy} onChange={(e) => setSellBy(e.target.value)} className={`${inputClasses} mt-1`} />
        </div>}
      </div>
      <div className="flex items-center gap-2 mt-4">
        <button
          type="button"
          disabled={!data?.options.can_write || !warehouseId || !productId || !qty || (data.options.batch_enabled && !lotSerial) || declare.isPending}
          onClick={handleDeclare}
          className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60"
        >
          {declare.isPending ? <LoaderCircle size={14} className="animate-spin" /> : null} Declare
        </button>
      </div>
      {declare.isError && <p className="text-xs text-danger mt-2">{declare.error instanceof Error ? declare.error.message : 'Could not declare this consumption.'}</p>}
      {declare.isSuccess && <p className="text-xs text-success mt-2">Consumption declared.</p>}
    </Card>
  )
}

function AgendaTab({ id, socid }: { id: string; socid?: number }) {
  const { data, isLoading, isError, refetch } = useQuotationAgenda(id)
  const [showAddEvent, setShowAddEvent] = useState(false)
  if (isLoading) return <p className="p-4 text-sm text-text-muted">Loading events…</p>
  if (isError || !data) return <p className="p-4 text-sm text-danger">Could not load events.</p>

  return (
    <div className="flex flex-col gap-4">
      <Card className="!h-auto shrink-0">
        <table className="w-full">
          <tbody>
            <InfoRow label="Created By" value={data.created_by} />
            <InfoRow label="Creation Date" value={data.creation_date} />
            <InfoRow label="Latest Modification Date" value={data.latest_modification_date} />
            {data.validated_by && <InfoRow label="Validated By" value={data.validated_by} />}
            {data.validation_date && <InfoRow label="Validation Date" value={data.validation_date} />}
            {data.closing_date && <InfoRow label="Closing Date" value={data.closing_date} />}
          </tbody>
        </table>
      </Card>

      <Card className="!h-auto shrink-0 !p-0 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <h3 className="font-semibold text-text!">Events on proposal</h3>
          <button type="button" onClick={() => setShowAddEvent(true)} className="flex items-center gap-1.5 text-sm font-medium text-brand hover:underline">
            <CalendarPlus size={14} /> Create Event
          </button>
        </div>
        {showAddEvent && (
          <AddEventModal
            elementtype="propal"
            fkElement={Number(id)}
            socid={socid}
            onClose={() => setShowAddEvent(false)}
            onCreated={() => {
              setShowAddEvent(false)
              refetch()
            }}
          />
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border bg-surface">
                <th className="font-medium px-4 py-2.5">Ref</th>
                <th className="font-medium px-4 py-2.5">Date</th>
                <th className="font-medium px-4 py-2.5">Owner</th>
                <th className="font-medium px-4 py-2.5">Label</th>
                <th className="font-medium px-4 py-2.5">Related Objects</th>
                <th className="font-medium px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody>
              {data.events.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-4 text-text-faint italic">
                    No events recorded for this quotation yet.
                  </td>
                </tr>
              ) : (
                data.events.map((e, i) => (
                  <tr key={i} className="border-b border-border last:border-0">
                    <td className="px-4 py-2.5">
                      <LegacyObjectLink url={e.url}>{e.ref}</LegacyObjectLink>
                    </td>
                    <td className="px-4 py-2.5 text-text-muted">{e.date}</td>
                    <td className="px-4 py-2.5 text-text-muted">{e.owner}</td>
                    <td className="px-4 py-2.5 text-text!">{e.label}</td>
                    <td className="px-4 py-2.5">
                      <LegacyObjectLink url={e.related_object_url}>{e.related_object_ref}</LegacyObjectLink>
                    </td>
                    <td className="px-4 py-2.5 text-text-muted">{e.status_label}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}

export type LazyTabRendererProps = {
  tab: TabKey
  id: string
  socid?: number
}

export function LazyTabRenderer({ tab, id, socid }: LazyTabRendererProps) {
  switch (tab) {
    case 'contacts':
      return <ContactsTab id={id} />
    case 'consumptions':
      return <ConsumptionsTab id={id} />
    case 'notes':
      return <NotesTab id={id} />
    case 'files':
      return <DocumentsTab id={id} />
    case 'agenda':
      return <AgendaTab id={id} socid={socid} />
    default:
      return null
  }
}
