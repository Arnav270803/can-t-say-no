import { handleSubmit } from './_lib/handlers.js'
import { storeFromEnv } from './_lib/storeFromEnv.js'

/** POST /api/submit: stores her answers privately (see README, "Results"). Other methods get a 405. */
const handler = (request: Request) => handleSubmit(request, storeFromEnv())

export { handler as DELETE, handler as GET, handler as PATCH, handler as POST, handler as PUT }
