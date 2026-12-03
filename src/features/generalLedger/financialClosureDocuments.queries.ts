import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { fapi } from '../../api/axios'

// The "Document Uploads" tab of the Financial Closing, on accountancy/fapi/financial_closure_documents.php (API #480, 3 Dec 2026; GL-3). The classic
// financialvalidate.php tab is no longer read or posted to.
//   GET ?year=            -> {enabled (the year has a closing), message ("Create Financial Year Ending to Upload Documents"), file_count, total_size_label,
//                            files [{name, display_name, size_label, date_display, download_url}], links}
//   POST ?year= files[]   -> the list; 409 without a closing for the year, 413 over the size limit, 415 refused file, 422 bad name. Files land in the
//                            viewed year's closing (the classic form always used the current year).
//   GET ?year=&file=&download=1 -> the file, with the API key (not a session-only document.php link)
// Checked live on newecuenta 3 Dec 2026: 2026 has the closing and 0 files; 2025 answers enabled false with the classic text. Uploads were tested by the
// backend on its clone only.

export interface ClosureDocument {
  name: string
  // the key-authenticated download address of the file (downloadClosureDocument), null when the row has none
  href: string | null
  size: string
  date: string
}

export interface ClosureLink {
  label: string
  href: string | null
  date: string
}

export interface FinancialClosureDocuments {
  // The year has a closing, so documents can be attached to it.
  enabled: boolean
  // the backend's text when it is not ("Create Financial Year Ending to Upload Documents")
  message: string
  fileCount: string
  totalSize: string
  token: string
  files: ClosureDocument[]
  links: ClosureLink[]
}

const PATH = '/accountancy/fapi/financial_closure_documents.php'
const KEY = ['generalLedger', 'financialClosureDocuments'] as const

/* eslint-disable @typescript-eslint/no-explicit-any */
export function mapClosureDocuments(d: any): FinancialClosureDocuments {
  return {
    enabled: !!d.enabled,
    message: d.message ?? '',
    fileCount: String(d.file_count ?? 0),
    totalSize: String(d.total_size_label ?? d.total_size ?? ''),
    token: '',
    files: (d.files ?? []).map((f: any) => ({ name: f.display_name ?? f.name, href: f.download_url ?? null, size: f.size_label ?? String(f.size ?? ''), date: f.date_display ?? f.date ?? '' })),
    links: (d.links ?? []).map((l: any) => ({ label: l.label ?? l.name ?? '', href: l.url ?? l.href ?? null, date: l.date_display ?? l.date ?? '' })),
  }
}

const fetchDocuments = async (year: number): Promise<FinancialClosureDocuments> => mapClosureDocuments(await fapiGet<any>(PATH, { year }))

export function useClosureDocuments(year: number, enabled: boolean) {
  return useQuery({ queryKey: [...KEY, year], queryFn: () => fetchDocuments(year), enabled, staleTime: 0 })
}

// Downloads a file with the API key and hands it to the browser.
export async function downloadClosureDocument(doc: ClosureDocument): Promise<void> {
  if (!doc.href) return
  const res = await fapi.get<Blob>(doc.href, { responseType: 'blob', timeout: 120000 })
  const url = URL.createObjectURL(res.data)
  const a = document.createElement('a')
  a.href = url
  a.download = doc.name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function useUploadClosureDocuments(year: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (files: File[]): Promise<string> => {
      const body = new FormData()
      for (const file of files) body.append('files[]', file)
      try {
        const res = await fapi.post(PATH, body, { params: { year }, timeout: 120000 })
        return res.data?.message ?? `${files.length} file(s) uploaded.`
      } catch (e) {
        const data = (e as { response?: { data?: { message?: string; errors?: Record<string, unknown> } } }).response?.data
        const reasons = data?.errors ? Object.values(data.errors).flat().map(String) : []
        throw new Error([data?.message, ...reasons].filter(Boolean).join(' — ') || 'The upload was refused.')
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  })
}
