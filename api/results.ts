import { handleResults } from './_lib/handlers.js'
import { storeFromEnv } from './_lib/storeFromEnv.js'

/** GET /api/results?key=<RESULTS_KEY> (or Authorization: Bearer): every submission, newest first. */
const handler = (request: Request) => handleResults(request, storeFromEnv(), process.env.RESULTS_KEY)

export { handler as DELETE, handler as GET, handler as PATCH, handler as POST, handler as PUT }
