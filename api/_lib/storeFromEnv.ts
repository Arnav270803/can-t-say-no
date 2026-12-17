import { blobStore } from './blobStore.js'
import { memoryStore, type SubmissionStore } from './store.js'

/** for local dev only (RESULTS_STORE=memory): shared by both functions in this process */
const local = memoryStore()

/**
 * Vercel Blob when it's configured (BLOB_READ_WRITE_TOKEN, or a connected
 * store's BLOB_STORE_ID); RESULTS_STORE=memory opts into an in-process store
 * for local dev. Otherwise null: results aren't set up yet, and the API answers
 * 503 not_configured instead of failing.
 */
export function storeFromEnv(): SubmissionStore | null {
  if (process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID) return blobStore()
  if (process.env.RESULTS_STORE === 'memory') return local
  return null
}
