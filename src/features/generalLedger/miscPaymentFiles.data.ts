import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapi } from '../../api/axios'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'
import { saveBlob } from '../../utils/download'

// The Linked files and Log tabs of a miscellaneous payment (GL-2, API #536 / #537, 5 Dec 2026): compta/bank/various_payment/fapi/documents.php and
// info.php replace compta/bank/various_payment/document.php and info.php. documents.php answers {payment, files[], links[], meta} to a read and to
// every write (upload, link, update_link, delete_file, delete_link), so a write refreshes the tab from its own answer. The endpoints were captured on the
// whtest clone: newecuenta has no miscellaneous payment, so a read there answers 404.
const DOCUMENTS = '/compta/bank/various_payment/fapi/documents.php'
const INFO = '/compta/bank/various_payment/fapi/info.php'

export interface MiscPaymentFile {
  name: string
  size: string
  date: string
  isImage: boolean
}
export interface MiscPaymentLink {
  id: number
  label: string
  url: string
  date: string
}
export interface MiscPaymentFiles {
  files: MiscPaymentFile[]
  links: MiscPaymentLink[]
  attachedCount: number
  totalSize: string
  canUpload: boolean
  canEdit: boolean
  maxSizeKb: number
}

interface FapiDocuments {
  files?: Array<{ name: string; size_label?: string; size?: number; date_display?: string; date?: string; is_image?: boolean }>
  links?: Array<{ id: number; label?: string; url?: string; date?: string }>
  meta?: { attached_count?: number; total_size_label?: string; can_upload?: boolean; can_edit?: boolean; max_size_kb?: number }
}

export function mapMiscPaymentFiles(d: FapiDocuments): MiscPaymentFiles {
  return {
    files: (d.files ?? []).map((f) => ({ name: f.name, size: f.size_label ?? String(f.size ?? ''), date: f.date_display ?? f.date ?? '', isImage: Boolean(f.is_image) })),
    links: (d.links ?? []).map((l) => ({ id: l.id, label: l.label ?? '', url: l.url ?? '', date: l.date ?? '' })),
    attachedCount: Number(d.meta?.attached_count) || 0,
    totalSize: d.meta?.total_size_label ?? '',
    canUpload: d.meta?.can_upload !== false,
    canEdit: d.meta?.can_edit !== false,
    maxSizeKb: Number(d.meta?.max_size_kb) || 0,
  }
}

const filesKey = (id: string | undefined) => ['ledger', 'misc-payment', id, 'files'] as const

export function useMiscPaymentFiles(id: string | undefined) {
  return useQuery({
    queryKey: filesKey(id),
    queryFn: async ({ signal }) => mapMiscPaymentFiles(await fapiGet<FapiDocuments>(DOCUMENTS, { id: Number(id) }, signal)),
    enabled: Boolean(id),
    staleTime: 1000 * 30,
  })
}

// One mutation per write; each answer is the refreshed tab, which replaces the cached read.
function useDocumentWrite<TInput>(id: string | undefined, send: (input: TInput) => Promise<FapiDocuments>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: send,
    onSuccess: (answer) => queryClient.setQueryData(filesKey(id), mapMiscPaymentFiles(answer)),
  })
}

export const useUploadMiscPaymentFile = (id: string | undefined) =>
  useDocumentWrite<File>(id, (file) => {
    const body = new FormData()
    body.set('action', 'upload')
    body.append('userfile[]', file)
    return fapiPost<FapiDocuments>(DOCUMENTS, body, { id: Number(id) })
  })

export const useLinkMiscPayment = (id: string | undefined) =>
  useDocumentWrite<{ link: string; label: string }>(id, (input) => fapiPost<FapiDocuments>(DOCUMENTS, { action: 'link', link: input.link, label: input.label }, { id: Number(id) }))

export const useUpdateMiscPaymentLink = (id: string | undefined) =>
  useDocumentWrite<{ linkid: number; link: string; label: string }>(id, (input) =>
    fapiPost<FapiDocuments>(DOCUMENTS, { action: 'update_link', linkid: input.linkid, link: input.link, label: input.label }, { id: Number(id) }),
  )

export const useDeleteMiscPaymentFile = (id: string | undefined) =>
  useDocumentWrite<string>(id, (name) => fapiPost<FapiDocuments>(DOCUMENTS, { action: 'delete_file', name }, { id: Number(id) }))

export const useDeleteMiscPaymentLink = (id: string | undefined) =>
  useDocumentWrite<number>(id, (linkid) => fapiPost<FapiDocuments>(DOCUMENTS, { action: 'delete_link', linkid }, { id: Number(id) }))

// The file is fetched with the X-API-Key (a plain link cannot send it) and saved from memory; a refusal answers JSON.
export async function downloadMiscPaymentFile(id: string, name: string): Promise<void> {
  const res = await fapi.get<Blob>(DOCUMENTS, { params: { id: Number(id), action: 'download', file: name }, responseType: 'blob', validateStatus: () => true })
  const type = String(res.headers['content-type'] ?? '')
  if (res.status >= 400 || /json/i.test(type)) {
    let message = `The backend did not send the file (${res.status}).`
    try {
      message = (JSON.parse(await res.data.text()) as { message?: string }).message || message
    } catch {
      /* keep the generic text */
    }
    throw new Error(message)
  }
  saveBlob(res.data, name)
}

// ---- Log tab: info.php?id= (the lines the classic Info tab prints: Created by, Creation date) ----------------------------------------------

export interface MiscPaymentLogRow {
  key: string
  label: string
  value: string
}

export function useMiscPaymentLog(id: string | undefined) {
  return useQuery({
    queryKey: ['ledger', 'misc-payment', id, 'log'],
    queryFn: async ({ signal }): Promise<{ title: string; rows: MiscPaymentLogRow[] }> => {
      const d = await fapiGet<{ title?: string; rows?: Array<{ key?: string; label?: string; value?: string }> }>(INFO, { id: Number(id) }, signal)
      return { title: d.title ?? 'Log', rows: (d.rows ?? []).map((r, i) => ({ key: r.key ?? String(i), label: r.label ?? '', value: r.value ?? '' })) }
    },
    enabled: Boolean(id),
    staleTime: 1000 * 30,
  })
}
