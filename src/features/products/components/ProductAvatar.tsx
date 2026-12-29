import { Boxes, Package, Wrench } from 'lucide-react'

// Renders the legacy AJAX row's own colored circular icon badge (see
// productAjax.ts's avatarBg/avatarColor) so list rows match the reference
// app's per-product icon instead of a flat monochrome one. Falls back to a
// neutral badge when rich data hasn't loaded yet or a ref wasn't found.
// With `kind` it is the live Products & Services icon (avatar theme-subtle theme-ecuenta: brand glyph on a soft brand tint): cubes for a product, a wrench for a service,
// and a dot for the ZRA item registration (green registered, amber pending or failed).
export function ProductAvatar({ bg, color, kind, zraOk }: { bg?: string | null; color?: string | null; kind?: 'product' | 'service'; zraOk?: boolean }) {
  if (kind) {
    const Glyph = kind === 'service' ? Wrench : Boxes
    return (
      <span className="ec-prod-ico relative inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-brand/15 text-brand" data-kind={kind}>
        <Glyph size={14} aria-hidden="true" />
        <span className={`absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border border-surface-alt ${zraOk ? 'bg-success' : 'ec-prod-ico-dot--pending bg-warning'}`} title={zraOk ? 'ZRA registered' : 'ZRA pending'} />
      </span>
    )
  }
  return (
    <span className="inline-flex items-center justify-center rounded-full shrink-0 w-8 h-8" style={{ backgroundColor: bg ?? 'var(--color-surface-hover)' }}>
      <Package size={14} style={{ color: color ?? 'var(--color-text-faint)' }} />
    </span>
  )
}
