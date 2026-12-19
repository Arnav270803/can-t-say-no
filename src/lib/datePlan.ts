import type { DatePick, DateStop, LegacyDateStop, ShowTime } from '../types'

export const SHOW_TIMES: ShowTime[] = ['noon', 'evening', 'night']

/** Map signs, the date ticket, the win screen and the results page all use these. */
export const STOP_NAME: Record<DateStop | LegacyDateStop, string> = {
  movie: 'MOVIE DATE',
  travel: 'TRAVEL TOGETHER',
  mkt: 'MAJNU KA TILA',
  dealer: 'DEALER’S CHOICE',
  // the first map's stops, for answers saved back then
  coffee: 'COFFEE & CHAOS',
  lake: 'SUKNA LAKE WALK',
  kasauli: 'KASAULI',
}

export const TIME_NAME: Record<ShowTime, string> = { noon: 'NOON', evening: 'EVENING', night: 'NIGHT' }

const MAP_STOPS: readonly string[] = ['movie', 'travel', 'mkt', 'dealer'] satisfies DateStop[]

/** On today's map (not one of the first map's stops)? */
export const isMapStop = (pick: string): pick is DateStop => MAP_STOPS.includes(pick)

/** A movie only counts as a plan once it has a showtime. */
export const isCompletePick = (date: DatePick | null | undefined): date is DatePick =>
  !!date && (date.pick !== 'movie' || !!date.showtime)

/** On the date ticket: "MOVIE DATE · EVENING", "MAJNU KA TILA". */
export function ticketLabel({ pick, showtime }: DatePick): string {
  if (pick === 'movie' && showtime) return `${STOP_NAME.movie} · ${TIME_NAME[showtime]}`
  if (pick === 'kasauli') return `${STOP_NAME.kasauli} · DAY TRIP`
  return STOP_NAME[pick]
}

/** On the win screen and the results page: "MOVIE DATE · EVENING", "TRAVEL TOGETHER". */
export function planLabel({ pick, showtime }: DatePick): string {
  if (pick === 'movie' && showtime) return `${STOP_NAME.movie} · ${TIME_NAME[showtime]}`
  // (a pick this build doesn't know still shows something readable)
  return (STOP_NAME as Partial<Record<string, string>>)[pick] ?? String(pick).toUpperCase()
}
