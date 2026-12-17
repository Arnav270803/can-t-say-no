import type { Answers } from '../types'

let kept: Answers | null = null

/**
 * Hands her answers on. For now nothing leaves the browser: they are only kept
 * in memory (and logged to the console in dev). To deliver them later (a
 * Telegram bot, a prefilled WhatsApp message or a private results page), fill
 * in this one function. The letter screen calls it once, when the letter is
 * sealed, with every answer so far:
 *
 *   { q1: { result: 'yes', noAttempts, noDodges }, q2: 10,
 *     q3: { pick: 'movie', showtime: 'evening' }, q4: { message } }
 */
export async function submitAnswers(answers: Answers): Promise<void> {
  kept = structuredClone(answers)
  if (import.meta.env.DEV) console.debug('[submitAnswers]', kept)
}

/** The answers last handed to submitAnswers(), if any (kept in memory, never sent). */
export const submittedAnswers = (): Answers | null => kept
