import { blobStore } from './blobStore.js'
import { memoryStore, unavailableStore, type SubmissionStore } from './store.js'

/** shared by both functions when running locally (vercel dev) without Blob */
const local = memoryStore()

/**
 * Vercel Blob when it's configured (BLOB_READ_WRITE_TOKEN, or a connected
 * store's BLOB_STORE_ID). On Vercel without it, every call fails with a 500 so
 * submissions are retried later instead of vanishing; locally, memory.
 */
export function storeFromEnv(): SubmissionStore {
  if (process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID) return blobStore()
  if (process.env.VERCEL) return unavailableStore('Vercel Blob is not configured (BLOB_READ_WRITE_TOKEN)')
  return local
}
