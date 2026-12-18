import { resolveBackendAsset } from '../../../api/backends'
import { SearchableSelect } from './SearchableSelect'

// A language picker as the server draws it: name, (code) and the country flag, searchable by name or code.
// The flag file is the country part of the code; the two exceptions were read from the classic user form's list (17 Dec 2026).
const FLAG_EXCEPTIONS: Record<string, string> = { ca_ES: 'catalonia', fr_CA: 'mq' }
const LOCALE = /^[a-z]{2,3}_([A-Z]{2})$/

export function languageFlag(code: string): string {
  const match = LOCALE.exec(code)
  return match ? (FLAG_EXCEPTIONS[code] ?? match[1].toLowerCase()) : ''
}

function Suffix({ code }: { code: string }) {
  const flag = languageFlag(code)
  return (
    <>
      <span className="opacity-60"> ({code})</span>
      {flag && <img src={resolveBackendAsset(`/theme/common/flags/${flag}.png`)} alt="" loading="lazy" className="ml-1.5 inline-block h-3 w-auto align-[-1px]" />}
    </>
  )
}

export function LanguageSelect({
  value,
  onChange,
  languages,
  first,
  placeholder = 'Select a language',
  ariaLabel = 'Language',
  disabled,
  className,
}: {
  value: string
  onChange: (code: string) => void
  languages: Array<{ value: string; label: string }>
  // Choices above the languages, e.g. { value: '', label: 'All' } or { value: 'auto', label: 'Autodetect (browser language)' }.
  first?: { value: string; label: string }
  placeholder?: string
  ariaLabel?: string
  disabled?: boolean
  className?: string
}) {
  const options = [
    ...(first ? [first] : []),
    ...languages
      .filter((l) => l.value && l.value !== first?.value)
      .map((l) => ({
        value: l.value,
        // some lists give the code as the label; print it once
        label: l.label || l.value,
        keywords: l.value,
        suffix: LOCALE.test(l.value) && l.label !== l.value ? <Suffix code={l.value} /> : undefined,
      })),
  ]
  return <SearchableSelect value={value} onChange={onChange} options={options} placeholder={placeholder} ariaLabel={ariaLabel} disabled={disabled} className={className} panelMinWidth={300} />
}
