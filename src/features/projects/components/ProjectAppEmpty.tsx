import type { ReactNode } from 'react'

// The live Projects app's empty box (PA.empty in projet/js/app-core.js): a large muted icon (Font Awesome solid there), a bold title and an optional
// line under it, centred, with no circle behind the icon.
export function ProjectAppEmpty({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div role="status" className="flex flex-col items-center gap-1 py-6 text-center">
      <span className="mb-1 text-text-faint" aria-hidden>
        {icon}
      </span>
      <p data-banner-keep className="text-base font-bold text-text!">
        {title}
      </p>
      {children && <p className="text-sm text-text-muted">{children}</p>}
    </div>
  )
}
