import type { Answers, DateStop, LegacyDateStop, ShowTime } from '../../src/types.js'

/** Most a submission body may weigh (a full 1000-character letter of emoji still fits). */
export const MAX_BODY_BYTES = 8 * 1024
export const MAX_MESSAGE_CHARS = 1000

/** today's stops, plus the first map's (older saved answers and browser backups may still carry them) */
const STOPS: readonly (DateStop | LegacyDateStop)[] = ['movie', 'travel', 'mkt', 'dealer', 'coffee', 'lake', 'kasauli']
const SHOW_TIMES: readonly ShowTime[] = ['noon', 'evening', 'night']
const PARTS = ['q1', 'q2', 'q3', 'q4']

type Parsed = { ok: true; answers: Answers } | { ok: false; error: string }

const fail = (error: string): Parsed => ({ ok: false, error })
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const hasOnly = (o: Record<string, unknown>, keys: string[]) => Object.keys(o).every((k) => keys.includes(k))
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 100_000
const isStop = (v: unknown): v is DateStop | LegacyDateStop =>
  typeof v === 'string' && (STOPS as readonly string[]).includes(v)
const isShowTime = (v: unknown): v is ShowTime => typeof v === 'string' && (SHOW_TIMES as readonly string[]).includes(v)

/**
 * Checks a submitted answers object (see Answers in src/types.ts). Every part
 * is optional (?q=4 sends only the letter), but whatever is there must have the
 * right shape. Returns a clean copy, or why it was rejected (never echoing it).
 */
export function parseAnswers(input: unknown): Parsed {
  if (!isObject(input)) return fail('answers must be a JSON object')
  const unknown = Object.keys(input).filter((k) => !PARTS.includes(k))
  if (unknown.length) return fail(`unknown fields: ${unknown.join(', ')}`)
  const { q1, q2, q3, q4 } = input
  const answers: Answers = {}

  if (q1 !== undefined) {
    if (
      !isObject(q1) ||
      !hasOnly(q1, ['result', 'noAttempts', 'noDodges']) ||
      q1.result !== 'yes' ||
      !isCount(q1.noAttempts) ||
      !isCount(q1.noDodges)
    ) {
      return fail('q1 must be { result: "yes", noAttempts, noDodges } with whole numbers')
    }
    answers.q1 = { result: 'yes', noAttempts: q1.noAttempts, noDodges: q1.noDodges }
  }

  if (q2 !== undefined) {
    if (typeof q2 !== 'number' || !Number.isInteger(q2) || q2 < 0 || q2 > 10) return fail('q2 must be a whole number from 0 to 10')
    answers.q2 = q2
  }

  if (q3 !== undefined) {
    if (!isObject(q3) || !hasOnly(q3, ['pick', 'showtime']) || !isStop(q3.pick)) {
      return fail('q3 must be { pick: movie | travel | mkt | dealer, showtime? }')
    }
    if (q3.showtime !== undefined && !isShowTime(q3.showtime)) return fail('q3.showtime must be noon, evening or night')
    answers.q3 = isShowTime(q3.showtime) ? { pick: q3.pick, showtime: q3.showtime } : { pick: q3.pick }
  }

  if (q4 !== undefined) {
    if (!isObject(q4) || !hasOnly(q4, ['message']) || typeof q4.message !== 'string') return fail('q4 must be { message: string }')
    if (q4.message.length > MAX_MESSAGE_CHARS) return fail(`q4.message is longer than ${MAX_MESSAGE_CHARS} characters`)
    answers.q4 = { message: q4.message }
  }

  if (Object.keys(answers).length === 0) return fail('no answers')
  return { ok: true, answers }
}
