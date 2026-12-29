import { useEffect, useState, type ReactNode } from 'react'
import { RefreshCw, Wrench } from 'lucide-react'
import { getBackendUrl, resolveBackendUrl } from '../../../api/backends'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { SetupShell } from './SetupShell'
import { useUpdateSettings } from '../companySetup.data'

const inputClass =
  'h-7 w-full rounded-md border border-input-border bg-input-bg px-2 text-xs text-text outline-none focus:ring-2 focus:ring-brand/30'

type UpdateManifest = {
  product: string
  channel: string
  version: string
  released: string | null
  notes_url: string | null
  package_available: boolean
  message?: string
}

function isUpdateManifest(value: unknown): value is UpdateManifest {
  if (!value || typeof value !== 'object') return false
  const manifest = value as Record<string, unknown>
  return (
    typeof manifest.product === 'string' &&
    typeof manifest.channel === 'string' &&
    typeof manifest.version === 'string' &&
    (typeof manifest.released === 'string' || manifest.released === null) &&
    (typeof manifest.notes_url === 'string' || manifest.notes_url === null) &&
    typeof manifest.package_available === 'boolean' &&
    (manifest.message === undefined || typeof manifest.message === 'string')
  )
}

function getManifestUrl(serverUrl: string, manifestPath: string): string {
  const base = new URL(serverUrl.trim())
  if (base.protocol !== 'http:' && base.protocol !== 'https:') {
    throw new Error('The update server URL must use HTTP or HTTPS.')
  }

  const path = manifestPath.trim()
  if (!path || /^https?:\/\//i.test(path)) {
    throw new Error('Enter a manifest path, not a full URL.')
  }
  const normalizedPath = path.startsWith('/') ? path : `/${path}`

  if (base.origin === new URL(getBackendUrl()).origin) {
    return resolveBackendUrl(normalizedPath)
  }
  return new URL(normalizedPath, `${base.origin}/`).toString()
}

function SettingRow({
  id,
  label,
  description,
  children,
}: {
  id: string
  label: string
  description?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="grid grid-cols-1 gap-x-3 gap-y-1 border-b border-border py-2.5 last:border-b-0 md:grid-cols-[170px_minmax(0,1fr)] md:gap-y-0">
      <label htmlFor={id} className="pt-1 text-xs font-semibold text-text">
        {label}
      </label>
      <div className="max-w-[430px]">
        {children}
        {description && <div className="mt-1 text-xs leading-tight text-text-faint">{description}</div>}
      </div>
    </div>
  )
}

export function ApplicationUpdateSettings() {
  // The stored settings from admin/fapi/update_settings.php (companySetup.data.ts): the same values, key and fingerprint the classic page prints.
  const settingsQuery = useUpdateSettings()
  const stored = settingsQuery.data
  const [serverUrl, setServerUrl] = useState('')
  const [manifestPath, setManifestPath] = useState('/api/update/manifest.php')
  const [apiToken, setApiToken] = useState('')
  const [timeout, setTimeout] = useState('15')
  const [verifySsl, setVerifySsl] = useState('on')
  const [channel, setChannel] = useState('stable')
  const [automaticChecks, setAutomaticChecks] = useState('disabled')
  const [publisherKey, setPublisherKey] = useState('')
  const [checking, setChecking] = useState(false)
  const [manifest, setManifest] = useState<UpdateManifest | null>(null)
  const [checkError, setCheckError] = useState<string | null>(null)
  const [filled, setFilled] = useState(false)

  // fill the boxes once from the stored settings (an edit in progress is not overwritten by a refetch)
  useEffect(() => {
    if (!stored || filled) return
    setServerUrl(stored.url || stored.default_url || '')
    if (stored.manifest_path) setManifestPath(stored.manifest_path)
    if (stored.timeout) setTimeout(String(stored.timeout))
    setVerifySsl(stored.ssl_verify ? 'on' : 'off')
    setChannel(stored.channel || 'stable')
    setAutomaticChecks(Number(stored.auto_check) === 1 ? 'enabled' : 'disabled')
    setPublisherKey(stored.publisher_key ?? '')
    setFilled(true)
  }, [stored, filled])

  const lastChange = stored?.last_change
  const channels = stored?.channels?.length ? stored.channels : ['stable', 'beta']
  const shownUrl = stored?.url || serverUrl

  async function checkManifest() {
    const timeoutSeconds = Number(timeout)
    if (!Number.isInteger(timeoutSeconds) || timeoutSeconds < 1 || timeoutSeconds > 300) {
      setCheckError('Connection timeout must be a whole number between 1 and 300 seconds.')
      setManifest(null)
      return
    }

    const controller = new AbortController()
    const timeoutId = window.setTimeout(() => controller.abort(), timeoutSeconds * 1000)
    setChecking(true)
    setCheckError(null)
    setManifest(null)

    try {
      const response = await fetch(getManifestUrl(serverUrl, manifestPath), {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      })
      if (!response.ok) throw new Error(`Update server returned HTTP ${response.status}.`)

      const result: unknown = await response.json()
      if (!isUpdateManifest(result)) throw new Error('The update server returned an invalid manifest.')
      setManifest(result)
    } catch (error) {
      const message =
        error instanceof Error && error.name === 'AbortError'
          ? `The update server did not respond within ${timeoutSeconds} seconds.`
          : error instanceof Error
            ? error.message
            : 'Could not reach the update server.'
      setCheckError(message)
    } finally {
      window.clearTimeout(timeoutId)
      setChecking(false)
    }
  }

  return (
    <SetupShell
      icon={Wrench}
      title="Application Update Settings"
      headerRight={
        <button
          type="button"
          onClick={checkManifest}
          disabled={checking}
          className="flex items-center gap-1 text-xs font-medium text-brand hover:underline disabled:opacity-60"
        >
          <RefreshCw size={12} className={checking ? 'animate-spin' : ''} /> Check for updates
        </button>
      }
    >
      <Card className="!h-auto !p-0">
        <div className="mx-1 mt-1 rounded-md border border-border bg-white px-2.5 py-2 text-xs text-slate-700">
          <p>
            Current master update server: <span className="font-medium">{shownUrl || (settingsQuery.isLoading ? 'Loading…' : 'Not configured')}</span>
            {stored?.url_is_default && <span className="ml-1 rounded-full bg-slate-800 px-2 py-0.5 text-xs font-semibold text-white">default</span>}
          </p>
          <p className="mt-1">Last changed: {lastChange || (settingsQuery.isLoading ? 'Loading…' : 'Not available')}</p>
          {settingsQuery.isError && (
            <p role="alert" className="mt-1 text-danger-fg">
              The stored settings could not be read: {settingsQuery.error instanceof Error ? settingsQuery.error.message : 'Unknown error.'}
            </p>
          )}
        </div>

        <p className="px-1 py-2 text-xs leading-tight text-text-faint">
          Changing these settings only affects where this installation looks for updates. It never installs an update, replaces files, migrates the database or changes the installed version
          {stored?.installed_version ? ` (${stored.installed_version})` : ''}.
        </p>

        {(checking || checkError || manifest) && (
          <div
            role={checkError ? 'alert' : 'status'}
            aria-live="polite"
            className={`mx-1 mb-2 rounded-md border px-2.5 py-2 text-xs ${
              checkError ? 'border-danger/30 bg-danger-bg text-danger-fg' : 'border-info/30 bg-info-bg text-info-fg'
            }`}
          >
            {checking && 'Checking the update manifest…'}
            {checkError}
            {manifest && (
              <>
                <p className="font-semibold">
                  Manifest reachable — {manifest.product} {manifest.version} ({manifest.channel})
                </p>
                <p className="mt-0.5">{manifest.message ?? (manifest.package_available ? 'A release package is available.' : 'No release package is available.')}</p>
              </>
            )}
          </div>
        )}

        <div className="divide-y divide-border">
          <SettingRow
            id="update-server-url"
            label="Master Update Server URL"
            description={`HTTPS address of the server this installation gets updates from.${stored?.default_url ? ` Default: ${stored.default_url}.` : ''} A trailing slash is removed automatically.`}
          >
            <input
              id="update-server-url"
              type="url"
              value={serverUrl}
              onChange={(event) => setServerUrl(event.target.value)}
              placeholder="https://updates.example.com"
              className={inputClass}
            />
          </SettingRow>

          <SettingRow
            id="update-manifest-path"
            label="Manifest path"
            description="Path of the release manifest on that server. Release notes, packages and checksums are read from the same place."
          >
            <input
              id="update-manifest-path"
              value={manifestPath}
              onChange={(event) => setManifestPath(event.target.value)}
              className={inputClass}
            />
          </SettingRow>

          <SettingRow id="update-api-token" label="API token" description="Stored encrypted. It is never shown again after saving.">
            <input
              id="update-api-token"
              type="password"
              value={apiToken}
              onChange={(event) => setApiToken(event.target.value)}
              placeholder={stored?.token_set ? stored.token_hint : 'Not set - only needed if the server requires it'}
              className={inputClass}
            />
          </SettingRow>

          <SettingRow id="update-timeout" label="Connection timeout (seconds)">
            <input
              id="update-timeout"
              type="number"
              min="1"
              max="300"
              value={timeout}
              onChange={(event) => setTimeout(event.target.value)}
              className={`${inputClass} max-w-[100px]`}
            />
          </SettingRow>

          <SettingRow id="update-ssl" label="SSL certificate verification">
            <select id="update-ssl" value={verifySsl} onChange={(event) => setVerifySsl(event.target.value)} className={`${inputClass} max-w-[230px]`}>
              <option value="on">On (recommended)</option>
              <option value="off">Off</option>
            </select>
          </SettingRow>

          <SettingRow id="update-channel" label="Update channel">
            <select id="update-channel" value={channel} onChange={(event) => setChannel(event.target.value)} className={`${inputClass} max-w-[230px]`}>
              {channels.map((c) => (
                <option key={c} value={c}>
                  {c.charAt(0).toUpperCase() + c.slice(1)}
                </option>
              ))}
            </select>
          </SettingRow>

          <SettingRow
            id="update-automatic-checks"
            label="Automatic update checking"
            description="When enabled, updates are only checked for and reported; nothing is installed automatically."
          >
            <select id="update-automatic-checks" value={automaticChecks} onChange={(event) => setAutomaticChecks(event.target.value)} className={`${inputClass} max-w-[230px]`}>
              <option value="disabled">Disabled</option>
              <option value="enabled">Enabled</option>
            </select>
          </SettingRow>

          <SettingRow
            id="update-publisher-key"
            label="Trusted publisher key"
            description={
              <>
                {stored?.publisher_fingerprint && (
                  <>
                    Fingerprint: <code className="font-mono text-danger-fg">{stored.publisher_fingerprint}</code>.{' '}
                  </>
                )}
                Only releases signed with the matching private key can be installed. Compare the fingerprint with the one your publisher gives you.
              </>
            }
          >
            <input
              id="update-publisher-key"
              value={publisherKey}
              onChange={(event) => setPublisherKey(event.target.value)}
              placeholder="Ed25519 public key (44 characters)"
              className={inputClass}
            />
          </SettingRow>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-border px-1 py-3">
          <button
            type="button"
            onClick={checkManifest}
            disabled={checking}
            className="rounded-md bg-surface-hover px-3 py-1.5 text-xs font-medium text-text hover:bg-surface-hover disabled:opacity-60"
          >
            Test Connection
          </button>
          <button
            type="button"
            disabled
            title="The save call of admin/fapi/update_settings.php is not documented yet (BUG-203)"
            className="rounded-md bg-surface-hover px-3 py-1.5 text-xs font-medium text-text-faint"
          >
            Save Settings
          </button>
          <span className="text-xs text-text-faint">Saving is not available yet: the server's save call for these settings is not documented.</span>
        </div>
      </Card>
    </SetupShell>
  )
}
