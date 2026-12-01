import type { ComponentType } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Ambulance,
  Boxes,
  Briefcase,
  CalendarDays,
  CircleArrowRight,
  ConciergeBell,
  Contact,
  CreditCard,
  FileOutput,
  FileSignature,
  FileSpreadsheet,
  FileText,
  Landmark,
  Network,
  Plus,
  Star,
  Store,
  Tag,
  TrendingUp,
  Truck,
  Umbrella,
  User,
  Users,
  Wallet,
  Warehouse,
} from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { LegacyErrorCard, LegacyLoadingCard } from '../../products/components/LegacyReportStates'
import { useClassicFormats, useExportDatasets } from '../exportImportClassic.data'
import { SetupShell } from './SetupShell'

type IconType = ComponentType<{ size?: number; className?: string }>

// The icon of a dataset row is the Font Awesome class the classic page prints; the closest icon of this app's set stands in for it.
const DATASET_ICONS: Array<[string, IconType]> = [
  ['fa-users', Users],
  ['fa-user-tie', User],
  ['fa-user', User],
  ['fa-address-book', Contact],
  ['fa-file-signature', FileSignature],
  ['fa-file-invoice', FileText],
  ['fa-file-lines', FileText],
  ['fa-sitemap', Network],
  ['fa-calendar-alt', CalendarDays],
  ['fa-laptop-house', Warehouse],
  ['fa-tag', Tag],
  ['fa-star', Star],
  ['fa-concierge-bell', ConciergeBell],
  ['fa-store', Store],
  ['fa-dolly', Truck],
  ['fa-suitcase', Briefcase],
  ['fa-ambulance', Ambulance],
  ['fa-wallet', Wallet],
  ['fa-umbrella-beach', Umbrella],
  ['fa-credit-card', CreditCard],
  ['fa-building-columns', Landmark],
  ['fa-chart-line', TrendingUp],
  ['fa-cubes', Boxes],
]

const iconFor = (classes: string): IconType | null => {
  const names = classes.split(/\s+/)
  return DATASET_ICONS.find(([name]) => names.includes(name))?.[1] ?? null
}

// Setup > Export Assistant (the classic exports/index.php) and New Export (exports/export.php, step 1). The backend has no JSON API for the export models or
// the exportable datasets (exports/fapi/* answers 404, checked 18 Nov 2026), so both lists are read from the classic pages (exportImportClassic.data.ts).
// The earlier 17 Nov text "Page Not Available" came from a call without the classic session: with it both pages answer. Step 2 and later of the classic wizard
// (fields, filters, file format, the file) are not built; the round arrow of each dataset is therefore shown but off.
export function ExportAssistant() {
  // The step lives in the address (?step=new), so the "New Export" / "New Import" menu entries, the + button and the back arrow all work from the same page.
  const [searchParams, setSearchParams] = useSearchParams()
  const step: 'list' | 'new' = searchParams.get('step') === 'new' ? 'new' : 'list'
  const setStep = (next: 'list' | 'new') => setSearchParams(next === 'new' ? { step: 'new' } : {})
  const formats = useClassicFormats('exports')
  const datasets = useExportDatasets()

  if (step === 'new') {
    return (
      <SetupShell
        icon={FileOutput}
        title="Export Settings"
        onBack={() => setStep('list')}
        tabs={<span className="border-b-2 border-brand px-1 pb-2 text-xs font-bold uppercase tracking-wide text-text!">Step 1</span>}
      >
        <Card className="!h-auto border-info-fg/30 bg-info-bg text-sm text-info-fg">Choose dataset you want to export…</Card>
        {datasets.isLoading && <LegacyLoadingCard label="Loading the exportable datasets…" />}
        {datasets.isError && <LegacyErrorCard title="Couldn't load the exportable datasets" message={datasets.error instanceof Error ? datasets.error.message : 'Unknown error.'} onRetry={() => void datasets.refetch()} />}
        {datasets.data && (
          <Card className="!h-auto !p-0 overflow-hidden">
            <div className="grid grid-cols-[1fr_2fr_3rem] px-4 py-2.5 border-b border-border text-sm font-bold text-text!">
              <span>Module/Application</span>
              <span>Exportable Dataset</span>
              <span />
            </div>
            {datasets.data.map((d) => {
              const Icon = iconFor(d.icon)
              return (
                <div key={d.code} className="grid grid-cols-[1fr_2fr_3rem] px-4 py-2.5 border-b border-border last:border-0 items-center">
                  <span className="text-sm text-text!">{d.module}</span>
                  <span className="flex items-center gap-2 text-sm capitalize text-text!">
                    {Icon ? <Icon size={14} className="shrink-0" /> : <span className="w-3.5 shrink-0" />}
                    {d.label}
                  </span>
                  <span className="flex justify-end">
                    <span aria-label={`${d.label} (step 2 not available)`} title="Steps 2 and later of the export wizard are not built: the backend has no API for them" className="text-text-faint opacity-50 cursor-default">
                      <CircleArrowRight size={16} />
                    </span>
                  </span>
                </div>
              )
            })}
          </Card>
        )}
      </SetupShell>
    )
  }

  return (
    <SetupShell
      icon={FileOutput}
      title="Exports"
      description="These tools allow the export of personalized data using an assistant, to help you in the process without requiring technical knowledge."
      headerRight={
        <button type="button" onClick={() => setStep('new')} aria-label="New export" className="flex items-center justify-center w-9 h-9 p-0! rounded-lg bg-brand text-white hover:bg-brand-hover">
          <Plus size={16} className="shrink-0" />
        </button>
      }
    >
      {formats.isLoading && <LegacyLoadingCard label="Loading the export formats…" />}
      {formats.isError && <LegacyErrorCard title="Couldn't load the export formats" message={formats.error instanceof Error ? formats.error.message : 'Unknown error.'} onRetry={() => void formats.refetch()} />}
      {formats.data && (
        <Card className="!h-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border">
                <th className="font-medium py-2">Available Formats</th>
                <th className="font-medium py-2">Library</th>
                <th className="font-medium py-2 text-right">Library Version</th>
              </tr>
            </thead>
            <tbody>
              {formats.data.map((f) => (
                <tr key={f.label} className="border-b border-border last:border-0">
                  <td className="py-2 text-text!" title={f.description || undefined}>
                    <span className="inline-flex items-center gap-2">
                      {f.spreadsheet ? <FileSpreadsheet size={14} className="text-success-fg" /> : <FileText size={14} className="text-text-faint" />}
                      {f.label}
                    </span>
                  </td>
                  <td className="py-2 text-text!">{f.library}</td>
                  <td className="py-2 text-right text-text!">{f.libraryVersion}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </SetupShell>
  )
}
