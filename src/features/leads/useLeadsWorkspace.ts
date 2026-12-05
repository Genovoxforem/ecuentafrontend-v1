import { useCallback, useMemo, useState } from 'react'
import { useNotice } from '../fixedAsset/assetUiHelpers'
import { useActivityMeta, useDealStages, useLeadDicts, useLeadsConfig, useLeadsWrite } from './leads.data'
import type { LeadsCtx } from './leadsDialogs'
import type { FormDialogSpec } from './leadsForm'
import { rightsOf } from './leadsHelpers'
import type { LeadsFile } from './leadsService'

// What every Lead Management page needs, as the classic index.js loads it before the first render: the dictionaries (action=dicts), the
// deal stages, the activity meta, the page settings (token, rights, currency, user id), plus the dialog on screen and the notice line.
export function useLeadsWorkspace() {
  const cfg = useLeadsConfig()
  const dicts = useLeadDicts()
  const stages = useDealStages()
  const meta = useActivityMeta()
  const write = useLeadsWrite()
  const { notice, show } = useNotice()
  const [dialog, setDialog] = useState<{ spec: FormDialogSpec; key: number } | null>(null)

  const open = useCallback((spec: FormDialogSpec) => setDialog({ spec, key: Date.now() + Math.random() }), [])
  const close = useCallback(() => setDialog(null), [])
  const writeAsync = write.mutateAsync
  const doWrite = useCallback((file: LeadsFile, body: Record<string, unknown>) => writeAsync({ file, body }), [writeAsync])

  const ctx: LeadsCtx = useMemo(
    () => ({ dicts: dicts.data, meta: meta.data, stages: stages.data ?? [], cfg: cfg.data, write: doWrite, notify: show, open }),
    [dicts.data, meta.data, stages.data, cfg.data, doWrite, show, open],
  )

  return {
    ctx,
    rights: rightsOf(cfg.data),
    currency: cfg.data?.currency ?? '',
    // the page can draw once the dictionaries are in (the classic page waits for action=dicts the same way)
    loading: dicts.isLoading || cfg.isLoading,
    error: dicts.error ?? cfg.error ?? null,
    retry: () => {
      void dicts.refetch()
      void cfg.refetch()
    },
    dialog,
    open,
    close,
    notice,
    notify: show,
  }
}

export type LeadsWorkspace = ReturnType<typeof useLeadsWorkspace>
