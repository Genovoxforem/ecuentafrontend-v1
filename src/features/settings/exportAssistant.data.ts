import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { fapi } from '../../api/axios'

// Tools > Export Assistant and New Export, on key-authenticated fapi since 3 Dec 2026 (the classic exports/index.php and exports/export.php are no longer read):
//   exports/fapi/formats.php  (API #470): the "Available Formats | Library | Library version" table: CSV, Excel 2007, TSV (each with usable / problem;
//                             Excel 2007 builds through exports/fapi/_excel_driver.php since 3 Dec 2026: an .xlsx export was run live that day).
//   exports/fapi/datasets.php (API #471): the "Module/Application | Exportable dataset" table of step 1, 42 datasets in the classic order.
// Steps 2-5 (the fields and filters of a dataset, the format, the file): exports/fapi/export.php, below.

export interface ExportFormat {
  code: string
  label: string
  // The tooltip the classic page prints on the name, as plain text.
  description: string
  library: string
  libraryVersion: string
  // Excel formats get the spreadsheet icon, as on the classic page (xls.png).
  spreadsheet: boolean
  usable: boolean
  problem: string | null
}

export interface ExportDataset {
  code: string
  module: string
  label: string
  // The Dolibarr picto name of the dataset (group, company, bill, ...).
  picto: string
  allowed: boolean
}

interface FapiFormats {
  formats: Array<{ code: string; label: string; description_text?: string; library: string; library_version: string; extension?: string; usable: boolean; problem: string | null }>
}

interface FapiDatasets {
  datasets: Array<{ code: string; module: string; label: string; picto: string; allowed: boolean }>
}

export async function loadExportFormats(): Promise<ExportFormat[]> {
  const d = await fapiGet<FapiFormats>('/exports/fapi/formats.php')
  return d.formats.map((f) => ({
    code: f.code,
    label: f.label,
    description: (f.description_text ?? '').replace(/\s+/g, ' ').trim(),
    library: f.library,
    libraryVersion: f.library_version,
    spreadsheet: /xls|excel/i.test(`${f.code} ${f.extension ?? ''}`),
    usable: f.usable,
    problem: f.problem,
  }))
}

export async function loadExportDatasets(): Promise<ExportDataset[]> {
  const d = await fapiGet<FapiDatasets>('/exports/fapi/datasets.php')
  return d.datasets.map((x) => ({ code: x.code, module: x.module, label: x.label, picto: x.picto, allowed: x.allowed }))
}

// ---- New Export steps 2-5: exports/fapi/export.php (API #472, checked live 3 Dec 2026) ---------------------------------------------------------
//   GET ?datatoexport=<code>                        the dataset's exportable fields (code, label, entity_label, type, help) and its filters (code, label,
//                                                   entity_label, type, input text|select, help_text, options, supported); societe_1: 49 fields, 48 filters
//   GET ?action=run&datatoexport=&fields[]=&filters[<code>]=&format=csv|tsv|excel2007new   the file itself (Content-Disposition), built by
//                                                   Export::build_file(); 422 "Select at least one field to export" / "Invalid filter value(s)" with the reason

export interface ExportField {
  code: string
  label: string
  entity: string
  type: string
  help: string
}

export interface ExportFilter {
  code: string
  label: string
  entity: string
  type: string
  input: 'text' | 'select'
  help: string
  options: Array<{ value: string; label: string }>
  supported: boolean
}

export interface ExportDescribe {
  dataset: { code: string; label: string; module: string }
  fields: ExportField[]
  filters: ExportFilter[]
  canBuild: boolean
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function loadExportDescribe(code: string): Promise<ExportDescribe> {
  const d = await fapiGet<any>('/exports/fapi/export.php', { datatoexport: code })
  return {
    dataset: { code: d.dataset?.code ?? code, label: d.dataset?.label ?? code, module: d.dataset?.module ?? '' },
    fields: (d.fields ?? []).map((f: any) => ({ code: String(f.code), label: String(f.label ?? f.code), entity: String(f.entity_label ?? ''), type: String(f.type ?? ''), help: String(f.help ?? '') })),
    filters: (d.filters ?? []).map((f: any) => ({
      code: String(f.code),
      label: String(f.label ?? f.code),
      entity: String(f.entity_label ?? ''),
      type: String(f.type ?? ''),
      input: f.input === 'select' ? 'select' : 'text',
      help: String(f.help_text ?? '').trim(),
      options: (f.options ?? []).map((o: any) => ({ value: String(o.value), label: String(o.label) })),
      supported: f.supported !== false,
    })),
    canBuild: d.can_build !== false,
  }
}

export function useExportDescribe(code: string | null) {
  return useQuery({ queryKey: ['settings', 'export-describe', code], queryFn: () => loadExportDescribe(code as string), enabled: !!code, staleTime: 1000 * 60 * 10, retry: false })
}

// The query string of a run: fields[] in the chosen order, filters[<code>] only for a filled value.
export function exportRunQuery(code: string, fields: string[], filters: Record<string, string>, format: string): string {
  const p = new URLSearchParams({ action: 'run', datatoexport: code, format })
  for (const f of fields) p.append('fields[]', f)
  for (const [k, v] of Object.entries(filters)) if (v.trim() !== '') p.append(`filters[${k}]`, v.trim())
  return p.toString()
}

// Runs the export with the API key and returns the file. A refusal (422) comes back as JSON in the blob: its message (and the field reasons) is thrown.
export async function runExport(code: string, fields: string[], filters: Record<string, string>, format: string): Promise<{ blob: Blob; filename: string }> {
  try {
    const res = await fapi.get<Blob>(`/exports/fapi/export.php?${exportRunQuery(code, fields, filters, format)}`, { responseType: 'blob', timeout: 120000 })
    const type = String(res.headers['content-type'] ?? '')
    if (/json/.test(type)) throw Object.assign(new Error('json'), { response: { data: res.data, status: res.status } })
    const name = /filename="?([^";]+)/.exec(String(res.headers['content-disposition'] ?? ''))?.[1]
    return { blob: res.data, filename: name || `export_${code}.${format === 'excel2007new' ? 'xlsx' : format}` }
  } catch (e) {
    const data = (e as { response?: { data?: unknown; status?: number } }).response?.data
    if (data instanceof Blob) {
      let body: any = null
      try {
        body = JSON.parse(await data.text())
      } catch {
        /* not JSON */
      }
      const reasons = body?.errors ? Object.values(body.errors).flat().map(String) : []
      throw new Error([body?.message, ...reasons].filter(Boolean).join(' — ') || `The export failed (HTTP ${(e as { response?: { status?: number } }).response?.status ?? '?'}).`)
    }
    throw e
  }
}

export function useExportFormats() {
  return useQuery({ queryKey: ['settings', 'export-formats'], queryFn: loadExportFormats, staleTime: 1000 * 60 * 10, retry: false })
}

export function useExportDatasets() {
  return useQuery({ queryKey: ['settings', 'export-datasets'], queryFn: loadExportDatasets, staleTime: 1000 * 60 * 10, retry: false })
}
