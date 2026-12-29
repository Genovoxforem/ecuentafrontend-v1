import { Link, useSearchParams } from 'react-router-dom'
import { BookOpen, Boxes, CircleArrowRight, Contact, FileInput, FileSignature, FileSpreadsheet, FileText, Package, Plus, Receipt, Tag, User, Warehouse, Wrench } from 'lucide-react'
import type { ComponentType } from 'react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { ROUTES } from '../../../routes'
import { LegacyErrorCard, LegacyLoadingCard } from '../../products/components/LegacyReportStates'
import { useAllImportDatasets, useImportFormats } from '../importAssistant.data'
import { SetupShell } from './SetupShell'

// The icon in front of a dataset (the classic step 1 table prints one per row, chosen by the dataset's entity); the API gives it as entity_icon.
// "task" has none on the classic page either.
const ENTITY_ICONS: Record<string, ComponentType<{ size?: number; className?: string }>> = {
  user: User,
  company: User,
  contact: Contact,
  propal: FileSignature,
  order: FileText,
  resource: Warehouse,
  category: Tag,
  product: Package,
  service: Wrench,
  stock: Boxes,
  bill: Receipt,
  accounting: BookOpen,
}

// Setup > Import (the classic imports/index.php overview: format, Library, Library version, all from imports/fapi/formats.php since the backend added library / library_version on 30 Nov 2026 (AN-212); the Csv / Excel icons and the description tooltip of the name come from the same answer and imports/import.php?step=1). Both lists come from imports/fapi (importAssistant.data.ts): the
// dataset table is the classic "Module/Application | Importable dataset" table, and a dataset opens step 2 in the import wizard the app already
// has (customers/ImportCustomersWizard, which takes the dataset in its URL).
export function ImportAssistant() {
  // The step lives in the address (?step=new), so the "New Export" / "New Import" menu entries, the + button and the back arrow all work from the same page.
  const [searchParams, setSearchParams] = useSearchParams()
  const step: 'list' | 'new' = searchParams.get('step') === 'new' ? 'new' : 'list'
  const setStep = (next: 'list' | 'new') => setSearchParams(next === 'new' ? { step: 'new' } : {})
  const datasets = useAllImportDatasets()
  const formats = useImportFormats(datasets.data?.[0]?.code)

  if (step === 'new') {
    return (
      <SetupShell
        icon={FileInput}
        title="Import"
        onBack={() => setStep('list')}
        tabs={<span className="border-b-2 border-brand px-1 pb-2 text-xs font-bold uppercase tracking-wide text-text!">Step 1</span>}
        // the title, Step 1 and the note stay in view; only the dataset table scrolls, inside its card, under its pinned headings
        scrollsInternally
      >
        <Card className="!h-auto shrink-0 border-info-fg/30 bg-info-bg text-sm text-info-fg">Choose dataset you want to import…</Card>
        {datasets.isLoading && <LegacyLoadingCard label="Loading the importable datasets…" />}
        {datasets.isError && <LegacyErrorCard title="Couldn't load the importable datasets" message={datasets.error instanceof Error ? datasets.error.message : 'Unknown error.'} onRetry={() => void datasets.refetch()} />}
        {datasets.data && (
          <Card className="!h-auto min-h-0 flex-1 !p-0 overflow-hidden">
            <div className="grid shrink-0 grid-cols-[1fr_2fr_3rem] px-4 py-2.5 border-b border-border text-sm font-bold text-text!">
              <span>Module/Application</span>
              <span>Importable Dataset</span>
              <span />
            </div>
            <div data-testid="import-datasets-scroll" className="soft-scrollbar min-h-0 flex-1 overflow-y-auto">
              {datasets.data.map((d) => {
                const Icon = ENTITY_ICONS[d.entity_icon ?? '']
                return (
                  <div key={d.code} className="grid grid-cols-[1fr_2fr_3rem] px-4 py-2.5 border-b border-border last:border-0 items-center">
                    <span className="text-sm text-text!">{d.module}</span>
                    <span className={`flex items-center gap-2 text-sm ${d.permitted ? 'text-text!' : 'text-text-faint'}`} title={d.permitted ? undefined : 'You do not have the right to import this dataset'}>
                      {Icon ? <Icon size={14} className="shrink-0" /> : <span className="w-3.5 shrink-0" />}
                      {d.label}
                    </span>
                    <span className="flex justify-end">
                      {d.permitted && (
                        <Link to={`${ROUTES.importCustomers}?dataset=${encodeURIComponent(d.code)}&step=2`} aria-label={d.label} title="New Import" className="text-brand hover:text-brand-hover">
                          <CircleArrowRight size={16} />
                        </Link>
                      )}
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
      icon={FileInput}
      title="Import"
      description="This module allows you to update existing data or add new objects into the database from a file without technical knowledge, using an assistant."
      headerRight={
        <button type="button" onClick={() => setStep('new')} aria-label="New import" className="flex items-center justify-center w-9 h-9 p-0! rounded-lg bg-brand text-white hover:bg-brand-hover">
          <Plus size={16} className="shrink-0" />
        </button>
      }
    >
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
            {formats.isLoading && (
              <tr>
                <td colSpan={3} className="py-3 text-text-faint italic">Loading…</td>
              </tr>
            )}
            {(formats.data ?? []).map((f) => (
              <tr key={f.format} className="border-b border-border last:border-0">
                <td className="py-2 text-text!" title={f.description || undefined}>
                  <span className="inline-flex items-center gap-2">
                    {f.format === 'csv' ? <FileText size={14} className="text-text-faint" /> : <FileSpreadsheet size={14} className="text-success-fg" />}
                    {f.label}
                  </span>
                </td>
                <td className="py-2 text-text!">{f.library}</td>
                <td className="py-2 text-right text-text!">{f.library_version}</td>
              </tr>
            ))}
            {formats.isError && (
              <tr>
                <td colSpan={3} className="py-3 text-danger">The formats could not be read.</td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </SetupShell>
  )
}
