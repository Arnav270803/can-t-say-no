import { get, list, put } from '@vercel/blob'
import type { Submission, SubmissionStore } from './store.js'

const PREFIX = 'submissions/'

/**
 * Vercel Blob, private access: each submission is its own JSON file at
 * submissions/<timestamp>-<random id>.json, readable only with the store's
 * token (BLOB_READ_WRITE_TOKEN, which the SDK reads from the environment).
 */
export function blobStore(): SubmissionStore {
  return {
    async save(submission) {
      const stamp = submission.submittedAt.replace(/[:.]/g, '-')
      await put(`${PREFIX}${stamp}-${submission.id}.json`, JSON.stringify(submission), {
        access: 'private',
        contentType: 'application/json',
        addRandomSuffix: false,
      })
    },
    async list() {
      const paths: string[] = []
      let cursor: string | undefined
      do {
        const page = await list({ prefix: PREFIX, cursor, limit: 1000 })
        paths.push(...page.blobs.map((blob) => blob.pathname))
        cursor = page.hasMore ? page.cursor : undefined
      } while (cursor)
      const found = await Promise.all(
        paths.map(async (path) => {
          const blob = await get(path, { access: 'private', useCache: false })
          if (!blob || blob.statusCode !== 200) return null
          return JSON.parse(await new Response(blob.stream).text()) as Submission
        }),
      )
      return found.filter((submission): submission is Submission => submission !== null)
    },
  }
}
