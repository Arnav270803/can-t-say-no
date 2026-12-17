import { Suspense, lazy } from 'react'

const ResultsPage = lazy(() => import('./ResultsPage').then((m) => ({ default: m.ResultsPage })))

/** Arnav's private results page, loaded only at /results (her flow never downloads it). */
export function LazyResults() {
  return (
    <Suspense fallback={null}>
      <ResultsPage />
    </Suspense>
  )
}
