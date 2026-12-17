import { useAnimate, useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { stepped } from '../lib/easing'
import type { WipePhase } from '../types'

interface PixelWipeProps {
  phase: WipePhase
  onCovered: () => void
  onRevealed: () => void
}

const BLOCK_SECONDS = 0.14
const STEP_SECONDS = 0.017

interface Grid {
  size: number
  cols: number
  rows: number
  /** per block: how many steps after the first block it starts */
  order: number[]
}

function makeGrid(width: number, height: number): Grid {
  const size = Math.max(44, Math.min(96, Math.ceil(width / 8)))
  const cols = Math.ceil(width / size)
  const rows = Math.ceil(height / size)
  const order: number[] = []
  let seed = 7
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      seed = (seed * 9301 + 49297) % 233280 // tiny deterministic jitter
      order.push(c + r + (seed / 233280) * 2.5)
    }
  }
  return { size, cols, rows, order }
}

function useViewportGrid(): Grid {
  const [dims, setDims] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }))
  useEffect(() => {
    const onResize = () => setDims({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return useMemo(() => makeGrid(dims.w, dims.h), [dims])
}

/**
 * Screen transition: pixel blocks fill the screen on a diagonal (cover),
 * the screen swaps underneath, then they clear away the same way (reveal).
 * With reduced motion it is a plain fade.
 */
export function PixelWipe({ phase, onCovered, onRevealed }: PixelWipeProps) {
  const reduced = useReducedMotion() ?? false
  const grid = useViewportGrid()
  const [scope, animate] = useAnimate<HTMLDivElement>()
  const callbacks = useRef({ onCovered, onRevealed })

  useEffect(() => {
    callbacks.current = { onCovered, onRevealed }
  })

  useEffect(() => {
    if (phase !== 'cover' && phase !== 'reveal') return
    const root = scope.current
    if (!root) return
    const covering = phase === 'cover'
    let alive = true

    const controls = reduced
      ? animate(root, { opacity: covering ? [0, 1] : [1, 0] }, { duration: 0.22 })
      : animate(
          root.querySelectorAll('[data-block]'),
          { scale: covering ? [0, 1] : [1, 0] },
          { duration: BLOCK_SECONDS, ease: stepped(3), delay: (i) => (grid.order[i] ?? 0) * STEP_SECONDS },
        )

    void controls.then(() => {
      if (!alive) return
      if (covering) callbacks.current.onCovered()
      else callbacks.current.onRevealed()
    })
    return () => {
      alive = false
      controls.stop()
    }
  }, [phase, reduced, grid, animate, scope])

  // Blocks rest at full size while the screen is (or is about to be) covered;
  // the animations above take them between states.
  const covered = phase === 'hold' || phase === 'reveal'

  return (
    <div
      ref={scope}
      aria-hidden="true"
      className="fixed inset-0 z-[80] overflow-hidden"
      style={{
        display: phase === 'idle' ? 'none' : 'grid',
        gridTemplateColumns: `repeat(${grid.cols}, ${grid.size}px)`,
        gridAutoRows: `${grid.size}px`,
        opacity: reduced ? (covered ? 1 : 0) : undefined,
      }}
    >
      {grid.order.map((_, i) => {
        const checker = (Math.floor(i / grid.cols) + (i % grid.cols)) % 2 === 0
        return (
          <div
            key={i}
            data-block
            className={checker ? 'bg-pink' : 'bg-pink-dark'}
            style={{ transform: `scale(${covered || reduced ? 1 : 0})` }}
          />
        )
      })}
    </div>
  )
}
