import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// The live Shipments / Receptions "Statistics" tabs read expedition/fapi/stats.php and reception/fapi/stats.php with
// ?year=: by_month (three years of month buckets: year, month, period, month_label, nb, weight), years (the Year
// choices) and by_year (year, nb, weight, average_weight). The page shows the chosen year's months only.
export interface YearStats {
  months: { period: string; label: string; nb: number; weight: number }[]
  years: string[]
  byYear: { year: string; nb: number; weight: number; average: number }[]
}

export function useYearStats(kind: 'shipment' | 'reception', year: string) {
  return useQuery({
    queryKey: ['warehouses', 'yearStats', kind, year],
    queryFn: async ({ signal }): Promise<YearStats> => {
      const d = await fapiGet<any>(kind === 'shipment' ? '/expedition/fapi/stats.php' : '/reception/fapi/stats.php', { year }, signal)
      return {
        months: ((d.by_month ?? []) as any[])
          .filter((m) => String(m.year) === year)
          .map((m) => ({ period: String(m.period ?? ''), label: String(m.month_label ?? ''), nb: Number(m.nb) || 0, weight: Number(m.weight) || 0 })),
        years: ((d.years ?? []) as unknown[]).map(String),
        byYear: ((d.by_year ?? []) as any[]).map((y) => ({ year: String(y.year), nb: Number(y.nb) || 0, weight: Number(y.weight) || 0, average: Number(y.average_weight) || 0 })),
      }
    },
    placeholderData: keepPreviousData,
  })
}
