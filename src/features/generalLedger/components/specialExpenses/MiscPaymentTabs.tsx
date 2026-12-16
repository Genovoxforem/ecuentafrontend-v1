import { useState } from 'react'
import { Check, Download, Link2, LoaderCircle, Pencil, Trash2, Upload, X } from 'lucide-react'
import { Card } from '../../../../shared/components/dashboard/DashboardKit'
import { useConfirm } from '../../../../shared/components/ConfirmDialog'
import {
  downloadMiscPaymentFile,
  useDeleteMiscPaymentFile,
  useDeleteMiscPaymentLink,
  useLinkMiscPayment,
  useMiscPaymentFiles,
  useMiscPaymentLog,
  useUpdateMiscPaymentLink,
  useUploadMiscPaymentFile,
} from '../../miscPaymentFiles.data'

const inputCls = 'h-9 px-3 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30 w-full'
const heading = 'text-sm font-semibold text-text! underline underline-offset-4 decoration-text-faint/50'
const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback)

// compta/bank/various_payment/document.php: attach a file, link a URL, the attached files (download, delete) and the registered links (edit, delete),
// all on compta/bank/various_payment/fapi/documents.php. The upload and delete controls show only when the user may edit (meta.can_edit / can_upload).
export function MiscPaymentFilesTab({ id }: { id: string }) {
  const documents = useMiscPaymentFiles(id)
  const upload = useUploadMiscPaymentFile(id)
  const link = useLinkMiscPayment(id)
  const updateLink = useUpdateMiscPaymentLink(id)
  const removeFile = useDeleteMiscPaymentFile(id)
  const removeLink = useDeleteMiscPaymentLink(id)
  const confirm = useConfirm()
  const [file, setFile] = useState<File | null>(null)
  const [url, setUrl] = useState('')
  const [label, setLabel] = useState('')
  const [editing, setEditing] = useState<{ id: number; url: string; label: string } | null>(null)
  const [downloadError, setDownloadError] = useState('')
  const data = documents.data

  if (documents.isLoading) return <p className="text-sm text-text-faint italic">Loading...</p>
  if (documents.isError || !data) return <p className="text-sm text-danger">{errorText(documents.error, "Couldn't load the linked files.")}</p>

  return (
    <div className="space-y-4">
      <p className="text-sm text-text-muted">
        {data.attachedCount} attached file{data.attachedCount === 1 ? '' : 's'}
        {data.totalSize ? ` · ${data.totalSize}` : ''}
      </p>

      {data.canUpload && (
        <Card className="!h-auto">
          <h3 className={`${heading} mb-3`}>Attach a new file/document</h3>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="file"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="text-sm text-text file:mr-3 file:rounded-md file:border file:border-input-border file:bg-surface-hover file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-text"
            />
            <button
              type="button"
              disabled={!file || upload.isPending}
              onClick={() => file && upload.mutate(file, { onSuccess: () => setFile(null) })}
              className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60"
            >
              {upload.isPending ? <LoaderCircle size={14} className="animate-spin" /> : <Upload size={14} />} Upload
            </button>
          </div>
          {upload.isError && <p className="text-xs text-danger mt-2">{errorText(upload.error, 'Upload failed.')}</p>}
          {upload.isSuccess && (
            <p className="flex items-center gap-1.5 text-xs text-success mt-2">
              <Check size={12} /> File uploaded.
            </p>
          )}
        </Card>
      )}

      {data.canEdit && (
        <Card className="!h-auto">
          <h3 className={`${heading} mb-3`}>Link a new file/document</h3>
          <div className="flex flex-wrap items-center gap-3">
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="URL to link" className={`${inputCls} flex-1 min-w-[200px]`} />
            <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Label" className={`${inputCls} flex-1 min-w-[160px]`} />
            <button
              type="button"
              disabled={!url || link.isPending}
              onClick={() =>
                link.mutate(
                  { link: url, label },
                  {
                    onSuccess: () => {
                      setUrl('')
                      setLabel('')
                    },
                  },
                )
              }
              className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60"
            >
              {link.isPending ? <LoaderCircle size={14} className="animate-spin" /> : <Link2 size={14} />} Link
            </button>
          </div>
          {link.isError && <p className="text-xs text-danger mt-2">{errorText(link.error, 'Could not add this link.')}</p>}
        </Card>
      )}

      <Card className="!h-auto !p-0 overflow-hidden">
        <div className="px-4 py-3 border-b border-border">
          <h3 className={heading}>Attached files and documents</h3>
          {downloadError && (
            <p role="alert" className="mt-1 text-xs text-danger">
              {downloadError}
            </p>
          )}
          {removeFile.isError && <p className="mt-1 text-xs text-danger">{errorText(removeFile.error, 'Could not delete the file.')}</p>}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border">
                <th className="font-medium px-4 py-2.5">Documents</th>
                <th className="font-medium px-4 py-2.5">Size</th>
                <th className="font-medium px-4 py-2.5">Date</th>
                <th className="font-medium px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.files.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-4 text-text-faint italic">
                    No Documents Uploaded
                  </td>
                </tr>
              )}
              {data.files.map((f) => (
                <tr key={f.name} className="border-b border-border last:border-0">
                  <td className="px-4 py-2.5">
                    <button
                      type="button"
                      title={`Download ${f.name}`}
                      onClick={() => {
                        setDownloadError('')
                        downloadMiscPaymentFile(id, f.name).catch((e) => setDownloadError(errorText(e, 'The file could not be downloaded.')))
                      }}
                      className="flex items-center gap-1.5 text-left text-brand hover:underline"
                    >
                      <Download size={14} /> {f.name}
                    </button>
                  </td>
                  <td className="px-4 py-2.5 text-text-muted">{f.size}</td>
                  <td className="px-4 py-2.5 text-text-muted">{f.date}</td>
                  <td className="px-4 py-2.5 text-right">
                    {data.canEdit && (
                      <button
                        type="button"
                        title="Delete file"
                        disabled={removeFile.isPending}
                        onClick={async () => {
                          if (await confirm({ title: 'Delete File?', message: `Delete ${f.name}?` })) removeFile.mutate(f.name)
                        }}
                        className="p-1.5 rounded-md text-danger hover:bg-danger-bg disabled:opacity-60"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="!h-auto !p-0 overflow-hidden">
        <div className="px-4 py-3 border-b border-border">
          <h3 className={heading}>Linked files and documents</h3>
          {(updateLink.isError || removeLink.isError) && <p className="mt-1 text-xs text-danger">{errorText(updateLink.error ?? removeLink.error, 'Could not change the link.')}</p>}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border">
                <th className="font-medium px-4 py-2.5">Links</th>
                <th className="font-medium px-4 py-2.5">Date</th>
                <th className="font-medium px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.links.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-4 py-4 text-text-faint italic text-center">
                    No Registered Links
                  </td>
                </tr>
              )}
              {data.links.map((l) =>
                editing?.id === l.id ? (
                  <tr key={l.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-2.5" colSpan={2}>
                      <div className="flex flex-wrap gap-2">
                        <input aria-label="Link URL" value={editing.url} onChange={(e) => setEditing({ ...editing, url: e.target.value })} className={`${inputCls} flex-1 min-w-[200px]`} />
                        <input aria-label="Link label" value={editing.label} onChange={(e) => setEditing({ ...editing, label: e.target.value })} className={`${inputCls} flex-1 min-w-[160px]`} />
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        title="Save link"
                        disabled={!editing.url || updateLink.isPending}
                        onClick={() => updateLink.mutate({ linkid: editing.id, link: editing.url, label: editing.label }, { onSuccess: () => setEditing(null) })}
                        className="p-1.5 rounded-md text-success hover:bg-surface-hover disabled:opacity-60"
                      >
                        <Check size={14} />
                      </button>
                      <button type="button" title="Cancel" onClick={() => setEditing(null)} className="p-1.5 rounded-md text-text-faint hover:bg-surface-hover">
                        <X size={14} />
                      </button>
                    </td>
                  </tr>
                ) : (
                  <tr key={l.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-2.5">
                      {l.url ? (
                        <a href={l.url} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-brand hover:underline">
                          <Link2 size={14} /> {l.label || l.url}
                        </a>
                      ) : (
                        l.label
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-text-muted">{l.date}</td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      {data.canEdit && (
                        <>
                          <button type="button" title="Edit link" onClick={() => setEditing({ id: l.id, url: l.url, label: l.label })} className="p-1.5 rounded-md text-text-faint hover:bg-surface-hover hover:text-text">
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            title="Delete link"
                            disabled={removeLink.isPending}
                            onClick={async () => {
                              if (await confirm({ title: 'Delete link?', message: `Delete ${l.label || l.url}?` })) removeLink.mutate(l.id)
                            }}
                            className="p-1.5 rounded-md text-danger hover:bg-danger-bg disabled:opacity-60"
                          >
                            <Trash2 size={14} />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}

// compta/bank/various_payment/info.php: the lines the classic Info tab prints (Created by, Creation date), from fapi/info.php.
export function MiscPaymentLogTab({ id }: { id: string }) {
  const log = useMiscPaymentLog(id)
  if (log.isLoading) return <p className="text-sm text-text-faint italic">Loading...</p>
  if (log.isError || !log.data) return <p className="text-sm text-danger">{errorText(log.error, "Couldn't load the log.")}</p>
  return (
    <Card className="!h-auto">
      <h3 className={`${heading} mb-3`}>{log.data.title}</h3>
      <dl>
        {log.data.rows.map((r) => (
          <div key={r.key} className="flex flex-col gap-0.5 border-b border-border py-2.5 sm:flex-row sm:gap-4 last:border-0">
            <dt className="w-52 shrink-0 text-xs font-medium text-text-faint">{r.label}</dt>
            <dd className="min-w-0 break-words text-sm text-text!">{r.value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}
