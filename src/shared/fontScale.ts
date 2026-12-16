// The app's one font scale lives in src/index.css (@theme --text-xs ... --text-9xl). Class names (text-xs, text-sm ...) read it directly. This helper is
// for the places that need a NUMBER instead of a class: chart ticks and labels (Recharts passes fontSize to SVG as an attribute, where var() does not
// work). It reads the token from the page, so a change in index.css moves the charts too; nothing is written twice.
export type FontToken = 'xs' | 'sm' | 'base' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl'

/** The size of a font token in pixels, or undefined when the page has no such token (tests, server render): the text then inherits its size. */
export function fontPx(token: FontToken): number | undefined {
  if (typeof document === 'undefined') return undefined
  const root = document.documentElement
  const style = getComputedStyle(root)
  const rem = /^([\d.]+)rem$/.exec(style.getPropertyValue(`--text-${token}`).trim())
  const rootPx = parseFloat(style.fontSize)
  if (!rem || !Number.isFinite(rootPx)) return undefined
  return Math.round(parseFloat(rem[1]) * rootPx * 100) / 100
}
