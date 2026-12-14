import { useState } from 'react'
import { useZraSummary } from '../../features/zra/zra.queries'
import { ZraOverview } from '../../features/zra/components/ZraOverview'
import { ZraHeader, ZraMonitorTab, type ZraTab } from '../../features/zra/components/ZraTabs'

export function ZraModule() {
  const [tab, setTab] = useState<ZraTab>('dashboard')
  const [year, setYear] = useState<number | null>(null)
  const { data: summary, isError } = useZraSummary(year ?? undefined)

  return (
    <div className={tab === 'monitor' ? 'space-y-4' : 'flex min-h-0 flex-1 flex-col gap-4'}>
      <ZraHeader value={tab} onChange={setTab} />
      {tab === 'monitor' ? (
        <ZraMonitorTab />
      ) : (
        <>
          {!summary && (isError ? <p className="text-sm text-danger">Could not load the ZRA dashboard.</p> : <p className="text-sm text-text-muted">Loading…</p>)}
          {summary && !isError && <ZraOverview summary={summary} year={year} onYearChange={setYear} />}
        </>
      )}
    </div>
  )
}
