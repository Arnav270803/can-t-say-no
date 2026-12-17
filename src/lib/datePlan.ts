import type { DatePick, DateStop, ShowTime } from '../types'

export const SHOW_TIMES: ShowTime[] = ['noon', 'evening', 'night']

export const STOP_NAME: Record<DateStop, string> = {
  coffee: 'COFFEE & CHAOS',
  movie: 'MOVIE DATE',
  lake: 'SUKNA LAKE WALK',
  kasauli: 'KASAULI',
}

export const TIME_NAME: Record<ShowTime, string> = { noon: 'NOON', evening: 'EVENING', night: 'NIGHT' }

/** A movie only counts as a plan once it has a showtime. */
export const isCompletePick = (date: DatePick | null | undefined): date is DatePick =>
  !!date && (date.pick !== 'movie' || !!date.showtime)

/** On the date ticket: "MOVIE DATE · EVENING", "KASAULI · DAY TRIP". */
export function ticketLabel({ pick, showtime }: DatePick): string {
  if (pick === 'movie' && showtime) return `${STOP_NAME.movie} · ${TIME_NAME[showtime]}`
  if (pick === 'kasauli') return `${STOP_NAME.kasauli} · DAY TRIP`
  return STOP_NAME[pick]
}

/** On the win screen: "MOVIE DATE · EVENING", "KASAULI". */
export function planLabel({ pick, showtime }: DatePick): string {
  if (pick === 'movie' && showtime) return `${STOP_NAME.movie} · ${TIME_NAME[showtime]}`
  return STOP_NAME[pick]
}
