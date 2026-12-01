export function validateTpin(value: string, required = false): string | null {
  const tpin = value.trim()
  if (!tpin) return required ? 'Tpin is required.' : null
  return /^\d{10}$/.test(tpin) ? null : 'Must be exactly 10 digits'
}
