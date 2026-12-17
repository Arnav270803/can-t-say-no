# can-t-say-no

Front-end built with React, TypeScript, Tailwind CSS and Motion, on Vite.

## Stack

- [React 19](https://react.dev) with TypeScript (JavaScript files are allowed too)
- [Vite](https://vite.dev) for the dev server and build
- [Tailwind CSS v4](https://tailwindcss.com) through `@tailwindcss/vite`
- [Motion](https://motion.dev) for animation (`import { motion } from 'motion/react'`)
- [Oxlint](https://oxc.rs) for linting

## Scripts

```bash
npm install      # install dependencies
npm run dev      # start the dev server
npm run build    # type-check and build for production
npm run preview  # serve the production build
npm run lint     # lint the project
npm run test:api # test the /api handlers (in-memory store, no network)
```

## Results (private)

When she seals her letter (Q4), her answers are POSTed to `/api/submit` and
stored privately in Vercel Blob. Only you can read them, on the results page.
If the network fails, the browser keeps a copy and tries again on her next
visit; she never sees an error.

### Environment variables (Vercel → Project → Settings → Environment Variables)

| Name | What |
| --- | --- |
| `RESULTS_KEY` | Any long random secret (e.g. 32+ characters). Needed to open the results. Without it the results stay locked. |
| `BLOB_READ_WRITE_TOKEN` | Set for you when a Blob store is connected to the project: Storage → Create → Blob, then connect it to this project (all environments). |

Redeploy after adding them. Submissions are saved as private blobs under
`submissions/<timestamp>-<random id>.json`.

### Before they're set (or if one goes missing)

Everything keeps working without them; nothing crashes and her flow looks
exactly the same:

- No Blob store (`BLOB_READ_WRITE_TOKEN`): `/api/submit` answers
  `503 { "ok": false, "error": "not_configured" }`. Her browser quietly retries
  once, keeps the answers in localStorage (`cant-say-no:pending`) and sends them
  on a later visit, once Blob is set up.
- No `RESULTS_KEY` or no Blob store: `/api/results` answers
  `503 { "error": "not_configured" }` and never returns any data, and `/results`
  shows "RESULTS NOT CONFIGURED YET".

For local testing without Blob, `RESULTS_STORE=memory` keeps submissions in
memory instead.

### Reading the results

Open `https://<your-site>/results?key=<RESULTS_KEY>` (or open `/results` and type
the key). The key is removed from the address bar and kept only for that browser
tab. The page lists every submission, newest first, with times in IST; tap an
envelope to read the letter. The page and the API are marked `noindex`, the page
is never linked from her flow, and the API answers `401` to anyone without the
key.

`vercel.json` rewrites every non-`/api` path to `index.html`, so `/results`
loads the app, which shows the results page for that path.
