import type { CalendarDay } from '@shared/types'

export function formatDurationMinutes(minutes: number | undefined, seconds?: number): string {
  const mins =
    typeof minutes === 'number' && minutes > 0 ? minutes : seconds ? Math.floor(seconds / 60) : 0
  if (mins >= 60) {
    const h = Math.floor(mins / 60)
    const m = mins % 60
    return m > 0 ? `${h}h ${m}m` : `${h}h`
  }
  return `${mins} 分钟`
}

export function formatBytes(bytes: number | undefined): string {
  if (!bytes || bytes <= 0) return '0 MB'
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(1)} MB`
  return `${Math.round(bytes / 1024)} KB`
}

export interface CalendarCell {
  date: string
  dayNum: number
  isToday: boolean
  signedIn: boolean
  studied: boolean
}

export function buildRecentCalendar(
  calendar: CalendarDay[] | undefined,
  days = 28
): CalendarCell[] {
  const map = new Map<string, CalendarDay>()
  for (const item of calendar || []) {
    if (item.date) map.set(item.date, item)
  }

  const now = new Date()
  const todayStr = toYmd(now)
  const cells: CalendarCell[] = []
  for (let offset = days - 1; offset >= 0; offset--) {
    const d = new Date(now)
    d.setDate(now.getDate() - offset)
    const key = toYmd(d)
    const entry = map.get(key)
    cells.push({
      date: key,
      dayNum: d.getDate(),
      isToday: key === todayStr,
      signedIn: !!(entry && Number(entry.sign_in) > 0),
      studied: !!(entry && Number(entry.study) > 0)
    })
  }
  return cells
}

export function toYmd(d: Date): string {
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
