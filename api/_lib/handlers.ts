import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { MAX_BODY_BYTES, parseAnswers } from './answers.js'
import type { SubmissionStore } from './store.js'

const BASE_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-robots-tag': 'noindex, nofollow',
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...BASE_HEADERS, ...headers } })

/** results aren't set up yet (no Blob store / RESULTS_KEY): a clear, data-free 503 */
const NOT_CONFIGURED = 'not_configured'

/**
 * POST /api/submit: checks her answers, stamps them with the server time and a
 * random id, and stores them. Replies { ok: true }; nothing stored is echoed and
 * the letter is never logged. `store` is null until Blob is configured: then
 * 503 { ok: false, error: "not_configured" } (her browser keeps the answers and
 * tries again on a later visit).
 */
export async function handleSubmit(
  request: Request,
  store: SubmissionStore | null,
  now: () => Date = () => new Date(),
): Promise<Response> {
  if (request.method !== 'POST') return json(405, { ok: false, error: 'method_not_allowed' }, { allow: 'POST' })
  if (!store) {
    console.warn('submit: results storage is not configured (BLOB_READ_WRITE_TOKEN)')
    return json(503, { ok: false, error: NOT_CONFIGURED })
  }
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return json(413, { ok: false, error: 'too_large' })

  const text = await request.text()
  if (Buffer.byteLength(text) > MAX_BODY_BYTES) return json(413, { ok: false, error: 'too_large' })
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return json(400, { ok: false, error: 'invalid', detail: 'invalid JSON' })
  }
  const parsed = parseAnswers(body)
  if (!parsed.ok) return json(400, { ok: false, error: 'invalid', detail: parsed.error })

  try {
    await store.save({ id: randomBytes(16).toString('hex'), submittedAt: now().toISOString(), answers: parsed.answers })
  } catch (error) {
    // the reason only, never the answers
    console.error('submit: could not store', error instanceof Error ? error.message : 'unknown error')
    return json(500, { ok: false, error: 'store_failed' })
  }
  return json(200, { ok: true })
}

/** The key from "Authorization: Bearer <key>" or ?key=. */
function keyFrom(request: Request): string {
  const auth = request.headers.get('authorization') ?? ''
  if (/^bearer\s+/i.test(auth)) return auth.replace(/^bearer\s+/i, '').trim()
  return new URL(request.url).searchParams.get('key') ?? ''
}

/** Constant-time comparison (both sides hashed first, so their lengths can't leak either). */
function sameKey(given: string, expected: string): boolean {
  const digest = (value: string) => createHash('sha256').update(value).digest()
  return timingSafeEqual(digest(given), digest(expected))
}

/**
 * GET /api/results: every submission, newest first, for whoever holds
 * RESULTS_KEY. Without RESULTS_KEY or a Blob store it answers 503
 * { error: "not_configured" }: closed, with no data, never open.
 */
export async function handleResults(
  request: Request,
  store: SubmissionStore | null,
  resultsKey: string | undefined,
): Promise<Response> {
  if (request.method !== 'GET') return json(405, { error: 'method_not_allowed' }, { allow: 'GET' })
  if (!resultsKey || !store) return json(503, { error: NOT_CONFIGURED })
  const given = keyFrom(request)
  if (!given || !sameKey(given, resultsKey)) return json(401, { error: 'wrong_key' }, { 'www-authenticate': 'Bearer' })

  try {
    const submissions = (await store.list()).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
    return json(200, { submissions })
  } catch (error) {
    console.error('results: could not read', error instanceof Error ? error.message : 'unknown error')
    return json(500, { error: 'read_failed' })
  }
}
