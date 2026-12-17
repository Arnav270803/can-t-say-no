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
export const isCompletePick = (pick: DatePick | null | undefined): pick is DatePick =>
  !!pick && (pick.stop !== 'movie' || !!pick.time)

/** On the date ticket: "MOVIE DATE · EVENING", "KASAULI · DAY TRIP". */
export function ticketLabel(pick: DatePick): string {
  if (pick.stop === 'movie' && pick.time) return `${STOP_NAME.movie} · ${TIME_NAME[pick.time]}`
  if (pick.stop === 'kasauli') return `${STOP_NAME.kasauli} · DAY TRIP`
  return STOP_NAME[pick.stop]
}

/** On the win screen: "MOVIE DATE · EVENING", "KASAULI". */
export function planLabel(pick: DatePick): string {
  if (pick.stop === 'movie' && pick.time) return `${STOP_NAME.movie} · ${TIME_NAME[pick.time]}`
  return STOP_NAME[pick.stop]
}
