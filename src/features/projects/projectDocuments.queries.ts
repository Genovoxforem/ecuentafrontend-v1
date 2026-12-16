import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapi } from '../../api/axios'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'

// The project Documents tab on key-authenticated projet/fapi/document.php (API #524, 4 Dec 2026), replacing projet/document.php:
//   GET  ?id=N                         the files of the project directory (name order, as the classic) and the registered links
//   GET  ?id=N&action=download&file=   streams one file with the key
//   POST action=upload (multipart userfile[]) | link {link, label}   with the classic calls (dol_add_file_process / Link); 409 when uploads
//        are off, 422 for bad input; every write answers the refreshed list.
// The backend compared the list, the download and every write with the classic tab on its whtest clone. newecuenta holds no project
// (4 Dec 2026): no list was seen on live data and no write was sent. The link item shape is not printed in the API document (trimmed):
// {id, label, url, date} is read as the ticket documents give it; not verified.

export interface ProjectFile {
  name: string
  sizeLabel: string
  date: string
  downloadUrl: string
}
export interface ProjectLink {
  id: string
  label: string
  url: string
  date: string
}
export interface ProjectDocuments {
  files: ProjectFile[]
  links: ProjectLink[]
}

interface FapiProjectDocuments {
  files?: Array<{ name: string; size_label?: string | null; size?: number | null; date?: string | null; download_url?: string | null }>
  links?: Array<{ id?: number | string; label?: string | null; url?: string | null; date?: string | null }>
}

// "2026-12-04T06:38:58Z" -> "2026-12-04 06:38" (UTC, as the API gives it).
const shortDate = (v: string | null | undefined) => (v ? v.replace('T', ' ').replace(/(:\d{2})?(\.\d+)?Z$/, '').slice(0, 16) : '')

export function mapProjectDocuments(d: FapiProjectDocuments): ProjectDocuments {
  return {
    files: (d.files ?? []).map((f) => ({ name: f.name, sizeLabel: f.size_label ?? (f.size != null ? `${f.size} b.` : ''), date: shortDate(f.date), downloadUrl: f.download_url ?? '' })),
    links: (d.links ?? []).map((l, i) => ({ id: String(l.id ?? i), label: l.label ?? '', url: l.url ?? '', date: shortDate(l.date) })),
  }
}

const PATH = '/projet/fapi/document.php'
const docsKey = (projectId: number | undefined) => ['projects', 'detail', projectId, 'documents']

export function useProjectDocuments(projectId: number | undefined) {
  return useQuery({
    queryKey: docsKey(projectId),
    queryFn: async ({ signal }) => mapProjectDocuments(await fapiGet<FapiProjectDocuments>(PATH, { id: projectId }, signal)),
    enabled: !!projectId,
    retry: false,
  })
}

// The file through the key-authenticated download_url, saved under its own name.
export async function downloadProjectFile(file: ProjectFile): Promise<void> {
  const res = await fapi.get<Blob>(file.downloadUrl, { responseType: 'blob' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(res.data)
  link.download = file.name
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 4000)
}

export function useUploadProjectDocument(projectId: number | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (file: File) => {
      const body = new FormData()
      body.set('action', 'upload')
      body.set('userfile[]', file)
      await fapiPost(PATH, body, { id: projectId })
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: docsKey(projectId) }),
  })
}

export function useLinkProjectDocument(projectId: number | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { url: string; label: string }) => fapiPost(PATH, { action: 'link', link: input.url, label: input.label }, { id: projectId }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: docsKey(projectId) }),
  })
}
