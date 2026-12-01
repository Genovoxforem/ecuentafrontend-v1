import { useQuery } from '@tanstack/react-query'
import { fetchLegacyDocument } from '../../shared/legacyHtmlFetch'

// The Export assistant has no JSON API on newecuenta (exports/fapi/* answers 404, checked 18 Nov 2026), and imports/fapi/formats.php has no library
// name or library version (AN-212). So these two classic pages are read with a GET, with the session the app opens at sign-in:
//  - exports/index.php and imports/index.php: the "Available Formats | Library | Library version" table (a file icon, the format name with its
//    description as a tooltip, the library, its version);
//  - exports/export.php (step 1): the "Module/Application | Exportable dataset" table, each row ending in an arrow to
//    exports/export.php?step=2&module_position=NN&datatoexport=CODE.
// Where the answer is not the classic page (no session) fetchLegacyDocument throws the "not signed into the legacy backend" message.

export interface ClassicFormat {
  label: string
  // The tooltip the classic page prints on the name, as plain text.
  description: string
  library: string
  libraryVersion: string
  // The classic icon: xls.png for Excel, other.png for the others.
  spreadsheet: boolean
}

export interface ExportDataset {
  code: string
  module: string
  label: string
  // Font Awesome classes of the row's icon (fas fa-users, ...); empty when the row has none ("Stock movements").
  icon: string
}

const clean = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim()

function plainText(html: string): string {
  const doc = new DOMParser().parseFromString(html.replace(/<br\s*\/?>/gi, ' '), 'text/html')
  return clean(doc.body.textContent)
}

export function readClassicFormats(doc: Document): ClassicFormat[] {
  const out: ClassicFormat[] = []
  for (const row of Array.from(doc.querySelectorAll('table.newCustomUItable tr.oddeven'))) {
    const cells = row.querySelectorAll('td')
    if (cells.length < 4) continue
    const label = clean(cells[1].querySelector('span')?.textContent)
    if (!label) continue
    out.push({
      label,
      description: plainText(cells[1].querySelector('.classfortooltip')?.getAttribute('data-geo') ?? ''),
      library: clean(cells[2].textContent),
      libraryVersion: clean(cells[3].textContent),
      spreadsheet: /xls/i.test(cells[0].querySelector('img')?.getAttribute('src') ?? ''),
    })
  }
  return out
}

export function readExportDatasets(doc: Document): ExportDataset[] {
  const out: ExportDataset[] = []
  for (const row of Array.from(doc.querySelectorAll('table tr.oddeven'))) {
    const cells = row.querySelectorAll('td')
    const href = cells[2]?.querySelector('a')?.getAttribute('href') ?? ''
    const code = /datatoexport=([^&]+)/.exec(href)?.[1]
    if (!code || cells.length < 3) continue
    const iconEl = cells[1].querySelector('span[class*="fa"]')
    const icon = (iconEl?.getAttribute('class') ?? '')
      .split(/\s+/)
      .filter((c) => /^fa/.test(c) && c !== 'fa-15x')
      .join(' ')
    out.push({ code: decodeURIComponent(code), module: clean(cells[0].textContent), label: clean(cells[1].textContent), icon })
  }
  return out
}

export function useClassicFormats(kind: 'exports' | 'imports') {
  return useQuery({
    queryKey: ['settings', 'classic-formats', kind],
    queryFn: async () => readClassicFormats(await fetchLegacyDocument(`/${kind}/index.php`)),
    staleTime: 1000 * 60 * 10,
    retry: false,
  })
}

export function useExportDatasets() {
  return useQuery({
    queryKey: ['settings', 'export-datasets'],
    queryFn: async () => readExportDatasets(await fetchLegacyDocument('/exports/export.php', new URLSearchParams({ step: '1' }))),
    staleTime: 1000 * 60 * 10,
    retry: false,
  })
}
