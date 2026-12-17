import type { Answers } from '../../src/types.js'

/** One sealed set of answers, as stored. */
export interface Submission {
  /** random, 128-bit hex */
  id: string
  /** server time it arrived (ISO, UTC) */
  submittedAt: string
  answers: Answers
}

/** Where submissions live: Vercel Blob in production (blobStore.ts), memory in tests and local dev. */
export interface SubmissionStore {
  save(submission: Submission): Promise<void>
  list(): Promise<Submission[]>
}

/** Keeps submissions in this process only: for tests and local dev, never production. */
export function memoryStore(): SubmissionStore {
  const items: Submission[] = []
  return {
    async save(submission) {
      items.push(structuredClone(submission))
    },
    async list() {
      return structuredClone(items)
    },
  }
}

/** A store that refuses every call (production without Blob configured): submissions fail loudly, never vanish. */
export function unavailableStore(reason: string): SubmissionStore {
  const refuse = async (): Promise<never> => {
    throw new Error(reason)
  }
  return { save: refuse, list: refuse }
}
