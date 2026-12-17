import type { Answers } from '../types'

const ENDPOINT = '/api/submit'
/** answers that couldn't be delivered, retried on the next page load */
const PENDING_KEY = 'cant-say-no:pending'
const MAX_PENDING = 5
const RETRY_MS = 1500

let kept: Answers | null = null
/** bodies already handed on during this page load: the very same answers twice (a replay) are sent once */
const sent = new Set<string>()

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms))

/** One delivery attempt. Never throws: false on a network error or a non-2xx reply. */
async function post(body: string): Promise<boolean> {
  try {
    const response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
      // still goes through if she closes the tab right after sealing
      keepalive: true,
    })
    return response.ok
  } catch {
    return false
  }
}

function readPending(): string[] {
  try {
    const list: unknown = JSON.parse(window.localStorage.getItem(PENDING_KEY) ?? '[]')
    return Array.isArray(list) ? list.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

function writePending(list: string[]): void {
  try {
    if (list.length) window.localStorage.setItem(PENDING_KEY, JSON.stringify(list.slice(-MAX_PENDING)))
    else window.localStorage.removeItem(PENDING_KEY)
  } catch {
    // storage blocked: nothing more we can do quietly
  }
}

/**
 * Hands her answers to the private results page: POSTs them to /api/submit
 * (see api/ and the README), retries once, and if that fails too, keeps a copy
 * in localStorage for the next page load. Called once, when the letter is
 * sealed. It never throws or rejects and never changes what she sees.
 */
export async function submitAnswers(answers: Answers): Promise<void> {
  try {
    kept = structuredClone(answers)
    if (import.meta.env.DEV) console.debug('[submitAnswers]', kept)
    const body = JSON.stringify(kept)
    if (sent.has(body)) return
    sent.add(body)
    if (await post(body)) return
    await wait(RETRY_MS)
    if (await post(body)) return
    writePending([...readPending().filter((item) => item !== body), body])
  } catch {
    // delivery trouble never reaches her
  }
}

/** Retries answers that couldn't be delivered before (once per page load). Never throws. */
export async function retryPendingAnswers(): Promise<void> {
  try {
    const pending = readPending()
    const delivered = new Set<string>()
    for (const body of pending) if (await post(body)) delivered.add(body)
    if (delivered.size) writePending(readPending().filter((body) => !delivered.has(body)))
  } catch {
    // try again next time
  }
}

/** The answers last handed to submitAnswers(), if any. */
export const submittedAnswers = (): Answers | null => kept
