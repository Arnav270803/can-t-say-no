import { createContext } from 'react'

/**
 * Element that floating UI (runaway NO, pop-ups, effects) is portalled into.
 * It sits inside the stage, below the CRT layer, and has no transformed
 * ancestors, so position: fixed is always relative to the viewport.
 */
export const OverlayRootContext = createContext<HTMLElement | null>(null)
