import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapi } from '../../api/axios'
import axios from 'axios'
import { isMissingRoute, preferNewApi, requireJson, NEW_ORDER_ACTIONS } from './orderApi'
import type {
  OrderDetail,
  OrderNotes,
  OrderDocumentRow,
  DocumentsPageMeta,
  ContactRow,
  ContactFormOptions,
  ShipmentStockRow,
  CreateShipmentFormOptions,
  ConsumptionFormOptions,
  ConsumptionRow,
  AgendaPageData,
} from './orderDetail.types'

// All order-detail data/mutations now go through commande/fapi/*.php — the
// pure-JSON layer built on the real Commande business object (valid/
// setDraft/cloture/cancel/classifyBilled/createFromClone/delete,
// generateDocument, add_contact/swapContactStatus/delete_contact,
// update_note, dol_add_file_process/dol_delete_file, Expedition::create,
// Consumption::correct_stock, ActionComm::create, CMailFile) — preserving
// hooks, triggers, stock, accounting and entity/permission isolation. No
// HTML scraping, no CSRF-token extraction, no legacy form posts.

interface FapiEnvelope<T> {
  success: boolean
  data: T
  message: string | null
  errors: unknown
}

async function fapiGet<T>(path: string): Promise<T> {
  const res = requireJson(await fapi.get<FapiEnvelope<T>>(path))
  const body = res.data
  if (body && body.success === false) throw new Error(body.message || 'Request failed.')
  return body.data
}

async function fapiPost<T>(path: string, payload: unknown): Promise<T> {
  try {
    const res = requireJson(await fapi.post<FapiEnvelope<T>>(path, payload))
    const body = res.data
    if (body && body.success === false) throw new Error(body.message || 'Request failed.')
    return body.data
  } catch (e) {
    if (isMissingRoute(e)) throw e
    if (axios.isAxiosError(e)) {
      const msg = e.response?.data?.message
      throw new Error(typeof msg === 'string' ? msg : `Backend returned ${e.response?.status ?? 'no response'}.`)
    }
    throw e
  }
}

// For multipart bodies (file upload, email attachments).
async function fapiPostForm<T>(path: string, body: FormData): Promise<T> {
  try {
    const res = requireJson(await fapi.post<FapiEnvelope<T>>(path, body))
    const payload = res.data
    if (payload && payload.success === false) throw new Error(payload.message || 'Request failed.')
    return payload.data
  } catch (e) {
    if (isMissingRoute(e)) throw e
    if (axios.isAxiosError(e)) {
      const msg = e.response?.data?.message
      throw new Error(typeof msg === 'string' ? msg : `Backend returned ${e.response?.status ?? 'no response'}.`)
    }
    throw e
  }
}

// Shared warehouse dropdown — product/stock/fapi/warehouses.php (entity-
// isolated, stock.lire-checked). Replaces the product/stock/list.php scrape.
export function useWarehouseOptions() {
  return useQuery<{ id: number; ref: string }[]>({
    queryKey: ['warehouses', 'fapiOptions'],
    queryFn: async () => {
      const d = await fapiGet<{ items: { id: number; ref: string; label?: string }[] }>(`/product/stock/fapi/warehouses.php?limit=500`)
      return (d.items ?? []).map((w) => ({ id: w.id, ref: w.ref ?? w.label ?? '' }))
    },
    staleTime: 1000 * 60 * 5,
  })
}

function invalidateOrderDetail(queryClient: ReturnType<typeof useQueryClient>, id: string | undefined) {
  queryClient.invalidateQueries({ queryKey: ['salesOrders', 'detail', id] })
  queryClient.invalidateQueries({ queryKey: ['salesOrders', 'summary'] })
}

// commande/api/order.php?action=... has an action for each of these; link removal (dellink) only exists on commande/fapi.
// Stock-managed validate/cancel/restore-to-draft answer 400 until idwarehouse is sent, so retry once with the default warehouse.
async function postNewOrderAction(id: string, action: string, extra: Record<string, unknown>) {
  const newAction = NEW_ORDER_ACTIONS[action]
  const body = { id: Number(id), ...(action === 'builddoc' ? { model: extra.model, lang_id: extra.lang_id } : extra) }
  try {
    return await fapiPost<{ id: number }>(`/commande/fapi/order.php?action=${newAction}`, body)
  } catch (err) {
    if (!(err instanceof Error) || !/idwarehouse/i.test(err.message)) throw err
    const options = await fapiGet<{ warehouses?: Array<{ value: string }>; }>(`/commande/fapi/meta.php`)
    const idwarehouse = Number(options.warehouses?.[0]?.value)
    if (!idwarehouse) throw err
    return fapiPost<{ id: number }>(`/commande/fapi/order.php?action=${newAction}`, { ...body, idwarehouse })
  }
}

async function postOrderAction(id: string | undefined, action: string, extra: Record<string, unknown> = {}) {
  if (!id) throw new Error('Missing order id.')
  const legacy = () => fapiPost<{ id: number }>(`/commande/fapi/actions.php`, { id, action, ...extra })
  if (!NEW_ORDER_ACTIONS[action]) return legacy()
  return preferNewApi('order-actions', () => postNewOrderAction(id, action, extra), legacy)
}

// ------------------------------------------------------------- detail ------
// Maps order.php's native JSON to the OrderDetail shape the components render.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapOrderDetail(d: any, id: number): OrderDetail {
  const thirdPartySocid = d.third_party_socid ?? d.thirdparty?.id ?? d.fk_soc ?? null
  return {
    id: Number(d.id) || id,
    ref: d.ref ?? '',
    refCustomer: d.ref_customer ?? d.ref_client ?? '',
    statusLabel: d.status_label ?? '',
    statusBadgeNumber: Number(d.status_badge ?? d.fk_statut) || null,
    isDraft: Number(d.fk_statut ?? d.status) === 0,
    thirdPartyName: d.third_party_name ?? d.thirdparty?.name ?? '',
    thirdPartySocid,
    projectRef: d.project?.ref ?? '',
    projectLabel: d.project?.label ?? '',
    projectId: d.project?.id ?? d.project_id ?? null,
    orderDate: d.order_date ?? '',
    plannedDelivery: d.planned_delivery ?? '',
    shippingMethod: d.shipping_method ?? '',
    paymentTerms: d.payment_terms ?? '',
    paymentType: d.payment_type ?? '',
    currencyLabel: d.currency_label ?? d.multicurrency_code ?? '',
    availabilityDelay: d.availability ?? '',
    channel: d.channel ?? '',
    incoterms: d.incoterms ?? '',
    bankAccountLabel: d.bank_account ?? '',
    discountNote: d.discount_note ?? '',
    stockReserveEnabled: d.stock_reserve ? Boolean(d.stock_reserve.enabled) : null,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    lines: (d.lines ?? []).map((l: any) => ({
      id: Number(l.id ?? l.line_id) || 0,
      productId: Number(l.fk_product ?? l.product_id) || 0,
      productRef: l.product_ref ?? l.ref ?? '',
      productLabel: l.product_label ?? l.label ?? '',
      description: l.description ?? '',
      qty: Number(l.qty) || 0,
      unitPriceExcl: Number(l.price_ht ?? l.subprice) || 0,
      unitPriceIncl: Number(l.price_ttc ?? (Number(l.qty) ? Number(l.total_ttc) / Number(l.qty) : 0)) || 0,
      vatRate: Number(l.tva_tx ?? l.vat_rate) || 0,
      vatCode: l.vat_code ?? '',
      discountPercent: Number(l.remise_percent) || 0,
      costPrice: Number(l.cost_price) || 0,
      totalTtc: Number(l.total_ttc) || 0,
      stockReserve: Number(l.stock_reserve) === 1,
      expiryDate: String(l.expiry_date ?? '').slice(0, 10),
    })),
    totalHt: Number(d.total_ht) || 0,
    totalVat: Number(d.total_vat) || 0,
    totalTtc: Number(d.total_ttc) || 0,
    otherOrdersUrl: thirdPartySocid ? `/commande/list.php?socid=${thirdPartySocid}` : '',
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    actions: (d.actions ?? []).map((a: any) => ({
      label: a.label ?? '',
      url: a.url ?? '',
      enabled: a.enabled ?? (a.action && d.can?.[a.action] !== undefined ? Boolean(d.can[a.action]) : true),
    })),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    relatedObjects: (d.related_objects ?? []).map((o: any) => ({
      type: o.type ?? '',
      ref: o.ref ?? '',
      url: '',
      date: o.date ?? '',
      amount: Number(o.amount) || 0,
      statusLabel: o.status_label ?? '',
      linkid: o.linkid ?? null,
    })),
    docGenOptions: {
      modelOptions: d.doc_gen?.models ?? [],
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      langOptions: (d.doc_gen?.languages ?? []).map((l: any) => ({ value: l.value ?? l.code ?? '', label: l.label ?? l.value ?? '' })),
      defaultLang: d.doc_gen?.default_lang || 'en_US',
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    marginRows: (d.margins ?? []).map((m: any) => ({
      label: m.label ?? '',
      sellingPrice: Number(m.selling ?? m.sellingPrice) || 0,
      costPrice: Number(m.cost ?? m.costPrice) || 0,
      margin: Number(m.margin) || 0,
    })),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    linkedEvents: (d.linked_events ?? []).map((e: any) => ({
      ref: e.ref ?? '',
      url: '',
      date: e.date ?? '',
      by: e.by ?? '',
      type: e.type ?? '',
      title: e.label ?? '',
    })),
    notesBadge: Number(d.badges?.notes) || 0,
    documentsBadge: Number(d.badges?.documents) || 0,
    agendaBadge: Number(d.badges?.agenda) || 0,
  }
}

export function useOrderDetail(id: string | undefined) {
  return useQuery<OrderDetail>({
    queryKey: ['salesOrders', 'detail', id],
    queryFn: async () => mapOrderDetail(await fapiGet(`/commande/fapi/order.php?id=${encodeURIComponent(id!)}`), Number(id)),
    enabled: !!id,
  })
}

// -------------------------------------------------------------- notes ------
// The three header edits of the order card (SB-6, 3 Dec 2026): POST commande/fapi/order.php {action, id, ...}
//   set_ref {ref}                  draft only (409 otherwise), unique (409), no (PROV / numbering-shaped ref (422)
//   set_ref_client {ref_client}
//   set_project {project_id}       0 removes it; 422 for a draft project or another third party's
// Each answers the order as GET order.php?id= does. Not run from this app on newecuenta (live server). order.php?id= reads answer 200 again
// (28 Dec 2026: id 18, lines[].expiry_date null, expiry_on_docs true).
export type OrderHeaderField = 'ref' | 'refCustomer' | 'project'

export function useSetOrderField(id: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ field, value }: { field: OrderHeaderField; value: string }) => {
      if (!id) throw new Error('Missing order id.')
      const body =
        field === 'ref' ? { action: 'set_ref', ref: value.trim() } : field === 'refCustomer' ? { action: 'set_ref_client', ref_client: value.trim() } : { action: 'set_project', project_id: Number(value) || 0 }
      return fapiPost<unknown>('/commande/fapi/order.php', { id: Number(id), ...body })
    },
    onSuccess: () => invalidateOrderDetail(queryClient, id),
  })
}

export function useOrderNotes(id: string | undefined) {
  return useQuery<Pick<OrderNotes, 'notePublic' | 'notePrivate'>>({
    queryKey: ['salesOrders', 'detail', id, 'notes'],
    queryFn: async () => {
      const d = await fapiGet<{ note_public: string; note_private: string }>(`/commande/fapi/notes.php?id=${encodeURIComponent(id!)}`)
      return {
        notePublic: d.note_public ?? '',
        notePrivate: d.note_private ?? '',
      }
    },
    enabled: !!id,
  })
}

// Saves one note through commande/fapi/notes.php (POST {id, note_public /
// note_private}) — the same Commande::update_note the classic note.php form
// runs, with no CSRF token. Only the edited field is sent.
export function useSetOrderNote(id: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { field: 'note_public' | 'note_private'; value: string }) => {
      if (!id) throw new Error('Missing order id.')
      const body = { id: Number(id), [input.field]: input.value }
      await fapiPost(`/commande/fapi/notes.php`, body)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['salesOrders', 'detail', id, 'notes'] }),
  })
}

// ---------------------------------------------------------- documents ------
interface DocListResponse {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  files: any[]
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  links: any[]
  // commande/fapi sends attached_count / total_size / saving_doc_mask / can_upload; commande/api sends only can_edit.
  meta: { attached_count?: number; total_size?: string; saving_doc_mask?: string; can_upload?: boolean; can_edit?: boolean }
}

function fetchOrderDocuments(id: string | undefined) {
  return preferNewApi(
    'documents',
    () => fapiGet<DocListResponse>(`/commande/fapi/documents.php?id=${id}`),
    () => fapiGet<DocListResponse>(`/commande/fapi/documents.php?id=${id}`),
  )
}

export function useOrderDocuments(id: string | undefined) {
  return useQuery<OrderDocumentRow[]>({
    queryKey: ['salesOrders', 'detail', id, 'documents'],
    queryFn: async () => {
      const d = await fetchOrderDocuments(id)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (d.files ?? []).map((f: any) => ({
        name: f.name ?? '',
        url: f.url ?? '',
        size: f.size ?? '',
        date: f.date ?? '',
        deletable: Boolean(d.meta?.can_upload ?? d.meta?.can_edit),
      }))
    },
    enabled: !!id,
  })
}

export function useOrderDocumentsPageMeta(id: string | undefined) {
  return useQuery<DocumentsPageMeta>({
    queryKey: ['salesOrders', 'detail', id, 'documentsMeta'],
    queryFn: async () => {
      const d = await fetchOrderDocuments(id)
      return {
        attachedCount: d.meta?.attached_count ?? (d.files ?? []).length,
        totalSize: d.meta?.total_size ?? '',
        savingDocMask: d.meta?.saving_doc_mask ?? '',
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        links: (d.links ?? []).map((l: any) => ({ id: Number(l.id) || 0, label: l.label ?? '', url: l.url ?? '', date: l.date ?? '' })),
      }
    },
    enabled: !!id,
  })
}

export function useUploadOrderDocument(id: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { file: File; savingDocMask: string; useMask: boolean }) => {
      const body = new FormData()
      body.set('action', 'upload')
      body.set('id', id ?? '')
      body.append('userfile[]', input.file)
      if (input.useMask) body.set('savingdocmask', input.savingDocMask)
      await preferNewApi(
        'documents',
        () => fapiPostForm(`/commande/fapi/documents.php?action=upload`, body),
        () => fapiPostForm(`/commande/fapi/documents.php`, body),
      )
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['salesOrders', 'detail', id, 'documentsPage'] })
    },
  })
}

export function useLinkOrderDocument(id: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { link: string; label: string }) => {
      const body = { action: 'link', id, link: input.link, label: input.label }
      await preferNewApi('documents', () => fapiPost(`/commande/fapi/documents.php?action=link`, body), () => fapiPost(`/commande/fapi/documents.php`, body))
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['salesOrders', 'detail', id, 'documentsPage'] })
    },
  })
}

// ----------------------------------------------------------- contacts ------
export interface OrderContactsData {
  rows: ContactRow[]
  formOptions: ContactFormOptions
}

export function useOrderContacts(id: string | undefined, newcompany?: string) {
  return useQuery<OrderContactsData>({
    queryKey: ['salesOrders', 'detail', id, 'contacts', newcompany ?? ''],
    queryFn: async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const query = `id=${id}${newcompany ? `&newcompany=${newcompany}` : ''}`
      const d = await preferNewApi(
        'contacts',
        () => fapiGet<any>(`/commande/fapi/contacts.php?${query}`),
        () => fapiGet<any>(`/commande/fapi/contacts.php?${query}`),
      )
      const opts = d.options ?? {}
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mapRows = (list: any[]): ContactRow[] =>
        list.map((c) => ({
          nature: c.nature_label ?? (c.nature === 'internal' ? 'User' : 'Third-Party Contact'),
          thirdParty: c.thirdparty ?? '',
          contact: c.name ?? '',
          contactType: c.type_label ?? '',
          status: c.status_label ?? '',
        }))
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const toOpts = (list: any[], placeholder?: string) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const out = (list ?? []).map((o: any) => ({ value: String(o.value ?? o.id), label: o.label ?? o.name ?? '' }))
        return placeholder ? [{ value: '-1', label: placeholder }, ...out] : out
      }
      const externalContacts = toOpts(opts.company_contacts, 'Select contact')
      return {
        rows: [...mapRows(d.rows?.internal ?? []), ...mapRows(d.rows?.external ?? [])],
        formOptions: {
          issuerCompanyName: opts.issuer_company ?? '',
          internalUserOptions: toOpts(opts.users),
          internalTypeOptions: toOpts(opts.internal_types),
          companyOptions: toOpts(opts.companies),
          selectedCompanyId: String(opts.selected_company ?? ''),
          externalContactOptions: externalContacts,
          hasRealExternalContact: (opts.company_contacts ?? []).length > 0,
          externalTypeOptions: toOpts(opts.external_types),
        },
      }
    },
    enabled: !!id,
  })
}

export function useAddOrderContact(id: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { source: 'internal' | 'external'; userid?: string; type?: string; contactid?: string; typecontact?: string }) => {
      // commande/api names: fk_user / fk_socpeople / type_contact. commande/fapi names: userid / contactid / type / typecontact.
      const internal = input.source === 'internal'
      const newBody = {
        action: 'add',
        id,
        source: input.source,
        ...(internal ? { fk_user: Number(input.userid) } : { fk_socpeople: Number(input.contactid) }),
        type_contact: Number((internal ? input.type : input.typecontact) || 0),
      }
      const oldBody = {
        action: 'add',
        id,
        source: input.source,
        userid: input.userid ? Number(input.userid) : undefined,
        type: input.type ? Number(input.type) : undefined,
        contactid: input.contactid ? Number(input.contactid) : undefined,
        typecontact: input.typecontact ? Number(input.typecontact) : undefined,
      }
      await preferNewApi('contacts', () => fapiPost(`/commande/fapi/contacts.php?action=add`, newBody), () => fapiPost(`/commande/fapi/contacts.php`, oldBody))
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['salesOrders', 'detail', id, 'contacts'] })
    },
  })
}

// ---------------------------------------------------------- shipments ------
export interface OrderShipmentData {
  stockRows: ShipmentStockRow[]
  createForm: CreateShipmentFormOptions
}

export function useOrderShipmentStock(id: string | undefined) {
  return useQuery<OrderShipmentData>({
    queryKey: ['salesOrders', 'detail', id, 'shipmentStock'],
    queryFn: async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const d = await preferNewApi(
        'shipment',
        () => fapiGet<any>(`/expedition/fapi/shipment.php?id=${id}`),
        () => fapiGet<any>(`/commande/fapi/shipments.php?id=${id}`),
      )
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const warehouses = (d.warehouses ?? []).map((w: any) => ({ value: String(w.id), label: w.lieu ? `${w.ref} — ${w.lieu}` : w.ref }))
      return {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        stockRows: (d.stock_rows ?? []).map((r: any) => ({
          description: r.description || r.label || r.product_ref || '',
          qtyOrdered: Number(r.qty_ordered) || 0,
          qtyShipped: Number(r.qty_shipped) || 0,
          remainToShip: Number(r.qty_to_ship) || 0,
          realStock: r.real_stock == null ? 0 : Number(r.real_stock),
        })),
        createForm: {
          warehouseOptions: warehouses,
          defaultWarehouseId: d.default_warehouse_id ? String(d.default_warehouse_id) : (warehouses[0]?.value ?? ''),
        },
      }
    },
    enabled: !!id,
  })
}

export interface OrderConsumptionData {
  rows: ConsumptionRow[]
  formOptions: ConsumptionFormOptions
}

// --------------------------------------------------------- consumption -----
export function useOrderConsumption(id: string | undefined) {
  return useQuery<OrderConsumptionData>({
    queryKey: ['salesOrders', 'detail', id, 'consumption'],
    queryFn: async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const d = await preferNewApi(
        'consumption',
        () => fapiGet<any>(`/custom/consumption/fapi/history.php?id=${id}&type=commande`),
        () => fapiGet<any>(`/commande/fapi/consumption.php?id=${id}`),
      )
      const opts = d.options ?? {}
      return {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        rows: (d.rows ?? []).map((r: any) => ({
          ref: String(r.ref ?? r.id ?? ''),
          date: r.date ?? '',
          productRef: r.product_ref ?? '',
          lotSerial: r.lot_serial ?? '',
          warehouse: r.warehouse ?? '',
          invMovCode: r.inv_mov_code ?? '',
          labelOfMovement: r.label_of_movement ?? '',
          origin: r.origin ?? '',
          qty: String(r.qty ?? ''),
        })),
        formOptions: {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          warehouseOptions: (opts.warehouses ?? []).map((w: any) => ({ value: String(w.id), label: w.lieu ? `${w.ref} — ${w.lieu}` : w.ref })),
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          productOptions: (opts.products ?? []).map((p: any) => ({ value: String(p.id), label: p.label ?? '' })),
          defaultLabel: opts.default_label ?? '',
        },
      }
    },
    enabled: !!id,
  })
}

export function useDeclareConsumption(id: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { product: string; id_entrepot: string; nbpiece: string; batch_number: string; label: string; eatby: string; sellby: string }) => {
      const body = {
        id,
        product: Number(input.product),
        id_entrepot: Number(input.id_entrepot),
        nbpiece: input.nbpiece,
        batch_number: input.batch_number,
        label: input.label,
        eatby: input.eatby,
        sellby: input.sellby,
      }
      await preferNewApi(
        'consumption',
        () => fapiPost(`/custom/consumption/fapi/history.php?action=declare`, { ...body, type: 'commande' }),
        () => fapiPost(`/commande/fapi/consumption.php`, body),
      )
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['salesOrders', 'detail', id, 'consumption'] })
    },
  })
}

// ------------------------------------------------------------- agenda ------
export function useOrderAgendaPage(id: string | undefined) {
  return useQuery<AgendaPageData>({
    queryKey: ['salesOrders', 'detail', id, 'agendaPage'],
    queryFn: async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const d = await preferNewApi(
        'agenda',
        () => fapiGet<any>(`/commande/fapi/agenda.php?id=${id}`),
        () => fapiGet<any>(`/commande/fapi/agenda.php?id=${id}`),
      )
      return {
        createdBy: d.created_by ?? '',
        creationDate: d.creation_date ?? '',
        latestModificationDate: d.latest_modification_date ?? '',
        validatedBy: d.validated_by ?? '',
        validationDate: d.validation_date ?? '',
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        events: (d.events ?? []).map((e: any) => ({
          ref: String(e.ref ?? e.id ?? ''),
          url: e.url ?? '',
          date: e.date ?? '',
          owner: e.owner ?? '',
          label: e.label ?? '',
          relatedObjectRef: e.related_object_ref ?? '',
          relatedObjectUrl: e.related_object_url ?? '',
          statusLabel: e.status_label ?? '',
        })),
      }
    },
    enabled: !!id,
  })
}

// ---------------------------------------------------------- workflow -------
// Each maps to the same Commande business method commande/card.php calls.
export function useRestoreOrderToDraft(id: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => postOrderAction(id, 'modif'),
    onSuccess: () => invalidateOrderDetail(queryClient, id),
  })
}

export function useValidateOrder(id: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => postOrderAction(id, 'validate'),
    onSuccess: () => invalidateOrderDetail(queryClient, id),
  })
}

export function useReopenOrder(id: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => postOrderAction(id, 'reopen'),
    onSuccess: () => invalidateOrderDetail(queryClient, id),
  })
}

export function useClassifyOrderDelivered(id: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => postOrderAction(id, 'shipped'),
    onSuccess: () => invalidateOrderDetail(queryClient, id),
  })
}

export function useSetOrderBilled(id: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (billed: boolean) => postOrderAction(id, billed ? 'classifybilled' : 'classifyunbilled'),
    onSuccess: () => invalidateOrderDetail(queryClient, id),
  })
}

export function useCloneOrder(id: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (socid: number | null) => {
      const d = await postOrderAction(id, 'clone', socid != null ? { socid } : {})
      return d?.id ? String(d.id) : null
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['salesOrders', 'summary'] }),
  })
}

export function useCancelOrder(id: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => postOrderAction(id, 'cancel'),
    onSuccess: () => invalidateOrderDetail(queryClient, id),
  })
}

export function useDeleteOrder(id: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => postOrderAction(id, 'delete'),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['salesOrders', 'summary'] }),
  })
}

// Unlink a related object (element_link rowid from get.php's related_objects).
export function useRemoveOrderLink(id: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (linkid: number) => postOrderAction(id, 'dellink', { dellinkid: linkid }),
    onSuccess: () => invalidateOrderDetail(queryClient, id),
  })
}

// POST expedition/fapi/shipment.php — Expedition::create via the order line
// ids and quantities shown in the shipment tab.
export function useCreateShipmentFromOrder(id: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { warehouseId: string; lines: Array<{ lineId: number; qty: number }>; notePrivate?: string }) => {
      if (!id) throw new Error('Missing order id.')
      const body = {
        id: Number(id),
        warehouse_id: Number(input.warehouseId),
        lines: input.lines.map((l) => ({ line_id: l.lineId, qty: l.qty })),
        note_private: input.notePrivate ?? '',
      }
      const d = await preferNewApi(
        'shipment',
        () => fapiPost<{ id: number; ref: string }>(`/expedition/fapi/shipment.php?action=create`, body),
        () => fapiPost<{ id: number; ref: string }>(`/commande/fapi/shipments.php`, body),
      )
      return d?.id ? String(d.id) : null
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['salesOrders', 'detail', id, 'shipmentStock'] })
      invalidateOrderDetail(queryClient, id)
    },
  })
}

// actions.php action=builddoc → Commande::generateDocument (real PDF on disk).
export function useGenerateOrderDoc(id: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { model: string; langId: string }) => {
      await postOrderAction(id, 'builddoc', { model: input.model, lang_id: input.langId })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['salesOrders', 'detail', id] })
    },
  })
}

// POST comm/fapi/event.php — ActionComm::create linked to the order, with the
// caller assigned by default. The old fapi endpoint remains a route fallback.
export interface NewOrderEventInput {
  label: string
  note: string
  fullDay: boolean
  startDate: string // datetime-local value
  endDate: string // datetime-local value, optional
  complete: '-1' | '0' | '50' | '100'
  location: string
}

export function useCreateOrderEvent(id: string | undefined, socid: number | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: NewOrderEventInput) => {
      if (!id) throw new Error('Missing order id.')
      const body = {
        id: Number(id),
        label: input.label,
        note: input.note,
        location: input.location,
        fullday: input.fullDay ? 1 : 0,
        start: input.startDate,
        end: input.endDate || undefined,
        complete: input.complete,
        type_id: 50,
        socid: socid ?? undefined,
      }
      await preferNewApi(
        'create-order-event',
        () => fapiPost(`/comm/fapi/event.php?action=create`, body),
        () => fapiPost(`/commande/fapi/agenda.php`, body),
      )
    },
    onSuccess: () => {
      invalidateOrderDetail(queryClient, id)
      queryClient.invalidateQueries({ queryKey: ['salesOrders', 'detail', id, 'agendaPage'] })
    },
  })
}
