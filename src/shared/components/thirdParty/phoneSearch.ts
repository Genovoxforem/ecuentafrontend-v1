export function matchesPhoneDigits(phone: string, query: string) {
  if (!/^[\d\s()+.-]+$/.test(query)) return false
  const queryDigits = query.replace(/\D/g, '')
  return Boolean(queryDigits && phone.replace(/\D/g, '').includes(queryDigits))
}
