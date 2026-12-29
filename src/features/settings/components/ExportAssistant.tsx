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
import { useExportDatasets, useExportFormats } from '../exportAssistant.data'
import { SetupShell } from './SetupShell'
import { ExportWizard } from './ExportWizard'

type IconType = ComponentType<{ size?: number; className?: string }>

// The icon of a dataset row: the closest icon of this app's set to the dataset's Dolibarr picto (the classic page prints a Font Awesome icon for it).
const DATASET_ICONS: Record<string, IconType> = {
  group: Users,
  company: User,
  contact: Contact,
  propal: FileSignature,
  order: FileText,
  bill: FileText,
  project: Network,
  action: CalendarDays,
  conferenceorbooth: Star,
  resource: Warehouse,
  category: Tag,
  product: Boxes,
  service: ConciergeBell,
  stock: Store,
  movement: TrendingUp,
  dolly: Truck,
  dollyrevert: Truck,
  contract: FileSignature,
  intervention: Ambulance,
  trip: Briefcase,
  holiday: Umbrella,
  payment: CreditCard,
  account: Landmark,
  accounting: Wallet,
  bom: Boxes,
}

const iconFor = (picto: string): IconType | null => DATASET_ICONS[picto] ?? null

// Setup > Export Assistant (formats) and New Export (step 1, the exportable datasets): exports/fapi/formats.php and datasets.php (exportAssistant.data.ts).
// The round arrow of a dataset opens steps 2-5 (ExportWizard.tsx, exports/fapi/export.php): fields, filters, file format, the file.
export function ExportAssistant() {
  // The step lives in the address (?step=new), so the "New Export" / "New Import" menu entries, the + button and the back arrow all work from the same page.
  const [searchParams, setSearchParams] = useSearchParams()
  const step: 'list' | 'new' = searchParams.get('step') === 'new' ? 'new' : 'list'
  const setStep = (next: 'list' | 'new') => setSearchParams(next === 'new' ? { step: 'new' } : {})
  const formats = useExportFormats()
  const datasets = useExportDatasets()
  const dataset = searchParams.get('dataset')

  if (step === 'new' && dataset) return <ExportWizard dataset={dataset} onBack={() => setSearchParams({ step: 'new' })} />

  if (step === 'new') {
    return (
      <SetupShell
        icon={FileOutput}
        title="Export Settings"
        onBack={() => setStep('list')}
        tabs={<span className="border-b-2 border-brand px-1 pb-2 text-xs font-bold uppercase tracking-wide text-text!">Step 1</span>}
        // the title, Step 1 and the note stay in view; only the dataset table scrolls, inside its card, under its pinned headings
        scrollsInternally
      >
        <Card className="!h-auto shrink-0 border-info-fg/30 bg-info-bg text-sm text-info-fg">Choose dataset you want to export…</Card>
        {datasets.isLoading && <LegacyLoadingCard label="Loading the exportable datasets…" />}
        {datasets.isError && <LegacyErrorCard title="Couldn't load the exportable datasets" message={datasets.error instanceof Error ? datasets.error.message : 'Unknown error.'} onRetry={() => void datasets.refetch()} />}
        {datasets.data && (
          <Card className="!h-auto min-h-0 flex-1 !p-0 overflow-hidden">
            <div className="grid shrink-0 grid-cols-[1fr_2fr_3rem] px-4 py-2.5 border-b border-border text-sm font-bold text-text!">
              <span>Module/Application</span>
              <span>Exportable Dataset</span>
              <span />
            </div>
            <div data-testid="export-datasets-scroll" className="soft-scrollbar min-h-0 flex-1 overflow-y-auto">
              {datasets.data.map((d) => {
                const Icon = iconFor(d.picto)
                return (
                  <div key={d.code} className="grid grid-cols-[1fr_2fr_3rem] px-4 py-2.5 border-b border-border last:border-0 items-center">
                    <span className="text-sm text-text!">{d.module}</span>
                    <span className="flex items-center gap-2 text-sm text-text!">
                      {Icon ? <Icon size={14} className="shrink-0" /> : <span className="w-3.5 shrink-0" />}
                      {d.label}
                    </span>
                    <span className="flex justify-end">
                      <button type="button" aria-label={`Export ${d.label}`} title={d.allowed ? 'Next step: choose the fields' : 'You do not have the right to export this dataset'} disabled={!d.allowed} onClick={() => setSearchParams({ step: 'new', dataset: d.code })} className="text-brand hover:brightness-125 disabled:opacity-40">
                        <CircleArrowRight size={16} />
                      </button>
                    </span>
                  </div>
                )
              })}
            </div>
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
