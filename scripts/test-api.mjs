// Tests the /api handlers against the in-memory store (no network, no Blob):
//   node scripts/test-api.mjs
// Node runs the TypeScript in api/ directly (type stripping); the hook below
// maps the ".js" import paths Vercel needs onto the ".ts" sources.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'

registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context)
    } catch (error) {
      if (specifier.startsWith('.') && specifier.endsWith('.js')) return next(`${specifier.slice(0, -3)}.ts`, context)
      throw error
    }
  },
})

// start like a fresh Vercel project: nothing configured
for (const name of ['BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'RESULTS_STORE', 'RESULTS_KEY']) delete process.env[name]

const { handleResults, handleSubmit } = await import('../api/_lib/handlers.ts')
const { memoryStore } = await import('../api/_lib/store.ts')
const { storeFromEnv } = await import('../api/_lib/storeFromEnv.ts')
const submitRoute = await import('../api/submit.ts')
const resultsRoute = await import('../api/results.ts')

const KEY = 'test-results-key'
const FULL = {
  q1: { result: 'yes', noAttempts: 5, noDodges: 4 },
  q2: 10,
  q3: { pick: 'movie', showtime: 'evening' },
  q4: { message: 'I smile every time your name pops up.' },
}

const post = (body, headers = {}) =>
  new Request('http://localhost/api/submit', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
const results = (query = '', headers = {}) => new Request(`http://localhost/api/results${query}`, { headers })
const clock = (iso) => () => new Date(iso)

test('a valid submission is stored with a server timestamp and a random id', async () => {
  const store = memoryStore()
  const res = await handleSubmit(post(FULL), store, clock('2026-12-17T11:00:00.000Z'))
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { ok: true })
  assert.equal(res.headers.get('cache-control'), 'no-store')
  const [saved, ...rest] = await store.list()
  assert.equal(rest.length, 0)
  assert.equal(saved.submittedAt, '2026-12-17T11:00:00.000Z')
  assert.match(saved.id, /^[0-9a-f]{32}$/)
  assert.deepEqual(saved.answers, FULL)
})

test("every Q3 pick is accepted: the four on the map (each showtime) and the first map's older picks", async () => {
  const store = memoryStore()
  const picks = [
    { pick: 'travel' },
    { pick: 'mkt' },
    { pick: 'dealer' },
    { pick: 'movie', showtime: 'noon' },
    { pick: 'movie', showtime: 'evening' },
    { pick: 'movie', showtime: 'night' },
    // saved before the stops changed (old browser backups still send these)
    { pick: 'coffee' },
    { pick: 'lake' },
    { pick: 'kasauli' },
  ]
  for (const q3 of picks) {
    const res = await handleSubmit(post({ q3 }), store)
    assert.equal(res.status, 200, `expected 200 for ${JSON.stringify(q3)}`)
  }
  const res = await handleResults(results(`?key=${KEY}`), store, KEY)
  const { submissions } = await res.json()
  assert.deepEqual(
    submissions.map((s) => s.answers.q3).toSorted((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
    picks.toSorted((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
  )
})

test('partial answers are fine (?q=4 sends only the letter)', async () => {
  const store = memoryStore()
  const res = await handleSubmit(post({ q4: { message: 'hi' } }), store)
  assert.equal(res.status, 200)
  assert.deepEqual((await store.list())[0].answers, { q4: { message: 'hi' } })
})

test('a 1000-character letter is accepted, 1001 is rejected', async () => {
  const store = memoryStore()
  assert.equal((await handleSubmit(post({ q4: { message: 'a'.repeat(1000) } }), store)).status, 200)
  const res = await handleSubmit(post({ q4: { message: 'a'.repeat(1001) } }), store)
  assert.equal(res.status, 400)
  assert.equal((await store.list()).length, 1)
})

test('an oversized body is rejected', async () => {
  const store = memoryStore()
  const huge = JSON.stringify({ q4: { message: 'x'.repeat(9000) } })
  assert.equal((await handleSubmit(post(huge), store)).status, 413)
  assert.equal((await handleSubmit(post('{}', { 'content-length': '20000' }), store)).status, 413)
  assert.equal((await store.list()).length, 0)
})

test('bad shapes are rejected with 400', async () => {
  const store = memoryStore()
  const bad = [
    'not json',
    '[]',
    {},
    { q5: 1 },
    { q1: { result: 'no', noAttempts: 1, noDodges: 0 } },
    { q1: { result: 'yes', noAttempts: -1, noDodges: 0 } },
    { q2: 11 },
    { q2: '10' },
    { q3: { pick: 'paris' } },
    { q3: { pick: 'movie', showtime: 'midnight' } },
    { q4: { message: 42 } },
    { q4: { message: 'hi', extra: true } },
  ]
  for (const body of bad) {
    const res = await handleSubmit(post(body), store)
    assert.equal(res.status, 400, `expected 400 for ${JSON.stringify(body)}`)
  }
  assert.equal((await store.list()).length, 0)
})

test('submit only takes POST', async () => {
  const res = await handleSubmit(new Request('http://localhost/api/submit'), memoryStore())
  assert.equal(res.status, 405)
  assert.equal(res.headers.get('allow'), 'POST')
})

test('a store failure is a 500 (so the browser keeps a backup and retries)', async () => {
  const broken = { save: async () => Promise.reject(new Error('down')), list: async () => [] }
  assert.equal((await handleSubmit(post(FULL), broken)).status, 500)
})

test('nothing configured: submit answers 503 not_configured, without reading or storing anything', async () => {
  const res = await handleSubmit(post(FULL), null)
  assert.equal(res.status, 503)
  assert.deepEqual(await res.json(), { ok: false, error: 'not_configured' })
  assert.equal(storeFromEnv(), null)
  // the real route, as Vercel calls it, with no env vars at all
  const live = await submitRoute.POST(post(FULL))
  assert.equal(live.status, 503)
  assert.deepEqual(await live.json(), { ok: false, error: 'not_configured' })
  assert.equal((await submitRoute.GET(new Request('http://localhost/api/submit'))).status, 405)
})

test('nothing configured: results answer 503 not_configured and never any data', async () => {
  const store = memoryStore()
  await handleSubmit(post(FULL), store)
  const cases = [
    handleResults(results(`?key=${KEY}`), store, undefined), // no RESULTS_KEY
    handleResults(results(`?key=${KEY}`), store, ''), // empty RESULTS_KEY
    handleResults(results(`?key=${KEY}`), null, KEY), // no Blob store, even with the right key
    handleResults(results(), null, undefined), // neither
    resultsRoute.GET(results(`?key=${KEY}`)), // the real route with no env vars
  ]
  for (const res of await Promise.all(cases)) {
    assert.equal(res.status, 503)
    assert.deepEqual(await res.json(), { error: 'not_configured' })
  }
})

test('the store comes from the environment', () => {
  process.env.RESULTS_STORE = 'memory'
  assert.equal(typeof storeFromEnv()?.save, 'function')
  delete process.env.RESULTS_STORE
  process.env.BLOB_READ_WRITE_TOKEN = 'vercel_blob_rw_test'
  assert.equal(typeof storeFromEnv()?.list, 'function')
  delete process.env.BLOB_READ_WRITE_TOKEN
  assert.equal(storeFromEnv(), null)
})

test('results: 401 without or with a wrong key', async () => {
  const store = memoryStore()
  assert.equal((await handleResults(results(), store, KEY)).status, 401)
  assert.equal((await handleResults(results('?key=nope'), store, KEY)).status, 401)
  assert.equal((await handleResults(results('', { authorization: 'Bearer nope' }), store, KEY)).status, 401)
  assert.equal((await handleResults(results(`?key=${KEY}x`), store, KEY)).status, 401)
})

test('results: the right key gets every submission, newest first', async () => {
  const store = memoryStore()
  await handleSubmit(post({ q4: { message: 'first' } }), store, clock('2026-12-17T08:00:00.000Z'))
  await handleSubmit(post({ q4: { message: 'third' } }), store, clock('2026-12-19T08:00:00.000Z'))
  await handleSubmit(post({ q4: { message: 'second' } }), store, clock('2026-12-18T08:00:00.000Z'))
  for (const req of [results(`?key=${KEY}`), results('', { authorization: `Bearer ${KEY}` })]) {
    const res = await handleResults(req, store, KEY)
    assert.equal(res.status, 200)
    assert.equal(res.headers.get('cache-control'), 'no-store')
    assert.match(res.headers.get('x-robots-tag'), /noindex/)
    const { submissions } = await res.json()
    assert.deepEqual(
      submissions.map((s) => s.answers.q4.message),
      ['third', 'second', 'first'],
    )
  }
})

test('results only take GET', async () => {
  const res = await handleResults(new Request('http://localhost/api/results', { method: 'POST' }), memoryStore(), KEY)
  assert.equal(res.status, 405)
})
