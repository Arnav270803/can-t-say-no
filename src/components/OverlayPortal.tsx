import { useContext, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { OverlayRootContext } from '../lib/overlay'

/** Renders children into the stage's overlay layer (see lib/overlay.ts). */
export function OverlayPortal({ children }: { children: ReactNode }) {
  const root = useContext(OverlayRootContext)
  return root ? createPortal(children, root) : null
}
