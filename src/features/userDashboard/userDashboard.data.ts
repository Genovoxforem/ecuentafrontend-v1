import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// The rebuilt classic /userdashboard.php (title "User Dashboard"): its "My details", "Team & people" and weather cards, on
// userdashboard/fapi with the API key (API #484-#485, 4 Dec 2026). The cards follow the classic page's own script
// (userdashboard/js/dashboard-v3.js, read 4 Dec 2026): same labels, rows, order and empty texts.
//   GET people.php            -> {today, generated_at, me, company, team, celebrations, new_joiners, rights, links}; 405 on POST
//   GET weather.php[?city=]   -> {location, current, today, days, units, provider, fetched_at, stale}; 404 unknown city, 422 over 80
//                                characters, 424 nothing cached when Open-Meteo does not answer. The classic page refreshes it every 15 min
//                                and remembers the viewer's city in the browser (localStorage "ecuenta.userdashboard.weatherCity").
// Checked live on newecuenta 4 Dec 2026: people.php (admin; team scope "company", 4 colleagues, nobody celebrating or joining), weather.php
// (Mansa, source "profile") and ?city=Ndola.

export interface Person {
  id: number
  name: string
  initials: string
  job: string | null
  photo_url: string | null
}

export interface Presence {
  state: 'in' | 'out' | 'leave' | 'away'
  since: string | null
}

export interface TeamMember extends Person {
  role: 'manager' | 'report' | 'peer' | null
  presence: Presence | null
}

export interface Me extends Person {
  login: string
  gender: string | null
  email: string | null
  office_phone: string | null
  mobile: string | null
  // "MM-DD" (never the year)
  birthday: string | null
  employment_start: string | null
  employment_end: string | null
  contract_days_left: number | null
  tenure: string | null
  weekly_hours: number | string | null
  manager: Person | null
  leave_approver: Person | null
  expense_approver: Person | null
  groups: string[]
  town: string | null
  country: string | null
  previous_login: string | null
  is_admin: boolean
  is_employee: boolean
  completeness: { percent: number; done: number; total: number; missing: Array<{ key: string; label: string }> }
}

export interface Celebration extends Person {
  type: 'birthday' | 'anniversary'
  years?: number
  is_me?: boolean
  in_days: number
  date: string
}

export interface Joiner extends Person {
  is_me?: boolean
  days_ago: number
  date: string
}

export interface PeopleData {
  today: string
  me: Me
  company: { headcount: number | null; attendance_tracked: boolean; in_now: number | null; clocked_in_today: number | null; on_leave_today: number | null; new_this_month: number | null }
  team: { scope: 'reports' | 'manager' | 'company' | 'none' | string; title: string; subtitle: string; total: number; presence_visible: boolean; members: TeamMember[]; more_url: string | null }
  celebrations: Celebration[]
  new_joiners: Joiner[]
  rights: Record<string, boolean>
  links: Partial<Record<'profile' | 'edit_profile' | 'documents' | 'hierarchy' | 'users', string>>
}

export type WeatherIcon = 'clear' | 'partly' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'storm'

export interface WeatherDay {
  date: string
  weekday: string
  max: number | null
  min: number | null
  rain_chance: number | null
  code: number
  label: string
  icon: WeatherIcon
}

export interface WeatherData {
  location: { name: string; region: string | null; country: string | null; country_code: string | null; source: string; timezone: string | null }
  current: { time: string; temperature: number | null; feels_like: number | null; humidity: number | null; wind_kmh: number | null; wind_dir: string | null; is_day: boolean; code: number; label: string; icon: WeatherIcon }
  today: WeatherDay & { sunrise: string | null; sunset: string | null; uv_index: number | null }
  days: WeatherDay[]
  units: { temperature: string; wind: string }
  stale: boolean
}

export const loadPeople = () => fapiGet<PeopleData>('/userdashboard/fapi/people.php')
export const loadWeather = (city: string) => fapiGet<WeatherData>('/userdashboard/fapi/weather.php', city ? { city } : undefined)

export function usePeople() {
  return useQuery({ queryKey: ['userDashboard', 'people'], queryFn: loadPeople, staleTime: 60_000 })
}

// refreshed every 15 minutes, as the classic card
export function useWeather(city: string) {
  return useQuery({ queryKey: ['userDashboard', 'weather', city], queryFn: () => loadWeather(city), staleTime: 15 * 60_000, refetchInterval: 15 * 60_000, retry: false })
}

// The viewer's chosen city, remembered in this browser under the classic page's own key.
export const CITY_KEY = 'ecuenta.userdashboard.weatherCity'
export function storedCity(): string {
  try {
    return window.localStorage.getItem(CITY_KEY) || ''
  } catch {
    return ''
  }
}
export function storeCity(city: string): void {
  try {
    if (city) window.localStorage.setItem(CITY_KEY, city)
    else window.localStorage.removeItem(CITY_KEY)
  } catch {
    /* storage blocked */
  }
}

// ---- formatting, as the classic script ----------------------------------------------------------------------------------------------
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const ymd = (s: string | null | undefined) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s ?? ''))
  return m ? { y: +m[1], m: +m[2], d: +m[3] } : null
}
// "4 Dec" / "4 Dec 2026"
export function fmtDate(s: string | null | undefined, withYear: boolean): string {
  const p = ymd(s)
  return p ? `${p.d} ${MONTHS[p.m - 1]}${withYear ? ` ${p.y}` : ''}` : ''
}
// "Fri 4 Dec"
export function fmtDay(s: string | null | undefined): string {
  const p = ymd(s)
  return p ? `${DAYS[new Date(p.y, p.m - 1, p.d).getDay()]} ${p.d} ${MONTHS[p.m - 1]}` : ''
}
// "19 Nov 2025, 12:28" (the viewer's clock, as the classic page)
export function fmtSignIn(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
// "Mansa, Luapula" — the region without " Province", else the country
export function placeLabel(loc: WeatherData['location']): string {
  const parts = [loc.name]
  if (loc.region && loc.region !== loc.name) parts.push(loc.region.replace(/ Province$/, ''))
  else if (loc.country) parts.push(loc.country)
  return parts.join(', ')
}
export function greeting(hour: number): string {
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
}
