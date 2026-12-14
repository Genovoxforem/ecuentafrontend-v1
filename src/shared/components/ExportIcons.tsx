// The four export icons of every table (Print, CSV, Excel, PDF): small drawn glyphs, sized by the tile that holds them. They use currentColor only for
// the printer; the three file types keep their own colours (slate CSV, green Excel, red PDF) so they read the same in light and dark mode.
import { Printer } from 'lucide-react'

export function PrintGlyph() {
  return <Printer size={20} aria-hidden="true" />
}

function FileBase({ children, accent }: { children: React.ReactNode; accent: string }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 2h8l5 5v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z" fill="#e5e7eb" stroke={accent} strokeWidth="1" />
      <path d="M14 2v5h5" fill="#cbd5e1" />
      {children}
    </svg>
  )
}

export function CsvGlyph() {
  return (
    <FileBase accent="#64748b">
      <rect x="6" y="11" width="12" height="6" rx="1" fill="#475569" />
      <text x="12" y="15.6" textAnchor="middle" fontSize="4.6" fontWeight="700" fill="#ffffff" fontFamily="Arial, sans-serif">
        CSV
      </text>
    </FileBase>
  )
}

export function PdfGlyph() {
  return (
    <FileBase accent="#dc2626">
      <rect x="6" y="11" width="12" height="6" rx="1" fill="#dc2626" />
      <text x="12" y="15.6" textAnchor="middle" fontSize="4.6" fontWeight="700" fill="#ffffff" fontFamily="Arial, sans-serif">
        PDF
      </text>
    </FileBase>
  )
}

export function ExcelGlyph() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2" y="3" width="20" height="18" rx="2" fill="#15803d" />
      <path d="M13 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7z" fill="#16a34a" />
      <path d="M13 8h9M13 12h9M13 16h9M17.5 3v18" stroke="#bbf7d0" strokeWidth="0.8" />
      <path d="M5.5 8.5l5 7M10.5 8.5l-5 7" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}
