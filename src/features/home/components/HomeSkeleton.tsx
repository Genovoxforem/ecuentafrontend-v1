import { Skeleton } from '../../../shared/components/Skeleton'

// The Home dashboard while its data loads: the same grid, card sizes and spacing as HomeOverview, so the page keeps its shape and
// nothing stretches or jumps when the real cards arrive (a lone spinner used to be replaced by the full dashboard).
function Panel({ className = '' }: { className?: string }) {
  return (
    <div className={`flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 shadow-sm ${className}`}>
      <div className="flex items-center gap-2">
        <Skeleton className="h-7 w-7 rounded-lg" />
        <Skeleton className="h-4 w-32" />
      </div>
      <Skeleton className="min-h-0 flex-1 rounded-xl" />
    </div>
  )
}

function KpiPlaceholder() {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-surface/60 px-4 py-2.5">
      <Skeleton className="h-12 w-12 shrink-0 rounded-lg" />
      <div className="min-w-0 flex-1 space-y-2">
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-3 w-28" />
      </div>
    </div>
  )
}

export function HomeSkeleton() {
  return (
    <div className="flex min-h-full flex-1 flex-col gap-4" role="status" aria-live="polite" aria-label="Loading dashboard">
      <div className="shrink-0 rounded-2xl border border-border bg-surface p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-2">
            <Skeleton className="h-7 w-64" />
            <Skeleton className="h-4 w-80 max-w-full" />
          </div>
          <Skeleton className="h-8 w-44 rounded-full" />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <KpiPlaceholder />
          <KpiPlaceholder />
          <KpiPlaceholder />
          <KpiPlaceholder />
        </div>
      </div>
      <div className="grid flex-1 grid-cols-1 items-stretch gap-4 xl:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-4 xl:col-span-9">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <Panel className="h-[22.5rem] lg:col-span-5" />
            <Panel className="h-[22.5rem] lg:col-span-7" />
          </div>
          <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
            <Panel className="min-h-[18.5rem] lg:col-span-7" />
            <Panel className="min-h-[18.5rem] lg:col-span-5" />
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-4 xl:col-span-3">
          <Panel className="h-56" />
          <Panel className="h-56" />
          <Panel className="min-h-[16rem] flex-1" />
        </div>
      </div>
      <span className="sr-only">Loading dashboard…</span>
    </div>
  )
}
