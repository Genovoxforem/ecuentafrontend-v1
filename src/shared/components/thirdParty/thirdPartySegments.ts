import type { ThirdPartySegment } from './ThirdPartyList'

// The live third-party lists (societe/list.php?type=c|p|f -> societe/js/thirdparties-list.js on accountancy/workspace/assets/acws-list.js) draw these
// tabs (the shared list's default segments). On the live page they filter nothing (every tab lists every record: a third party has no invoice status),
// and societe/fapi/list.php answers 422 to search_status (checked 9 Dec 2026). So the app draws the same tabs, keeps the chosen one, and sends nothing.
const NOT_APPLIED = 'The live page lists every record whatever tab is chosen: a third party has no invoice status.'

export const THIRD_PARTY_SEGMENTS: ThirdPartySegment[] = [
  { value: '', label: 'All', tip: 'Show all records' },
  { value: '0', label: 'Draft', tip: `Draft. ${NOT_APPLIED}` },
  { value: '1', label: 'Validated', tip: `Validated. ${NOT_APPLIED}` },
  { value: '8', label: 'Paid', tip: `Paid. ${NOT_APPLIED}` },
  { value: '9', label: 'Unpaid', tip: `Unpaid. ${NOT_APPLIED}` },
  { value: '3', label: 'Abandoned', tip: `Abandoned. ${NOT_APPLIED}` },
]
