import type { Box, Point } from '../types'
import { boxGap, type Insets } from './dodge'

/** Taunt bubble metrics. Press Start 2P is monospaced (1em per glyph), so sizes are known up front. */
export const BUBBLE = { font: 10, padX: 9, padY: 8, border: 3, lift: 10 } as const

export const bubbleSize = (text: string) => ({
  width: [...text].length * BUBBLE.font + BUBBLE.padX * 2 + BUBBLE.border * 2,
  height: BUBBLE.font + BUBBLE.padY * 2 + BUBBLE.border * 2,
})

/** Where a placed bubble sits once it has come to rest. */
export const bubbleBox = ({ x, y, text }: { x: number; y: number; text: string }): Box => {
  const { width, height } = bubbleSize(text)
  return { left: x, top: y, right: x + width, bottom: y + height }
}

export interface BubbleInput {
  text: string
  /** where NO was when it dodged */
  anchor: Box
  viewport: { width: number; height: number }
  insets: Insets
  /** never cover these: YES and the question dialog */
  hard: Box[]
  /** keep clear of these when possible: the HUD, the sound toggle, NO's new spot */
  soft: Box[]
}

export interface BubblePlacement {
  /** top-left where the bubble comes to rest */
  at: Point
  /** clear of everything in `hard` and `soft` */
  clean: boolean
  /** overlap in px² when not clean */
  hardOverlap: number
  softOverlap: number
}

const EDGE = 8 // keep off the viewport edges
const GAP = 8 // between the bubble and NO's old spot
const CLEAR = 12 // to obstacles (covers YES's scaled border and the dialog's ring)
// the bubble pops in slightly low, then drifts 12px up as it fades: keep that travel inside the checks
const TRAVEL_UP = 12
const TRAVEL_DOWN = 6
const NUDGES = [0, -40, 40, -80, 80, -120, 120, -160, 160, -200, 200, -240, 240]

const overlapArea = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
  Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))

/**
 * Where a taunt bubble goes: directly above NO's old spot, then below it,
 * nudging sideways as needed, then on the old spot itself (NO just left it).
 * Always fully on screen. When nothing is clear it returns the spot that
 * stays off `hard` and overlaps `soft` least (`clean: false`).
 */
export function placeBubble({ text, anchor, viewport, insets, hard, soft }: BubbleInput): BubblePlacement {
  const { width, height } = bubbleSize(text)
  const minX = insets.left + EDGE
  const maxX = Math.max(minX, viewport.width - insets.right - EDGE - width)
  const minY = insets.top + EDGE + TRAVEL_UP
  const maxY = Math.max(minY, viewport.height - insets.bottom - EDGE - height - TRAVEL_DOWN)
  const cx = (anchor.left + anchor.right) / 2
  const rows = [anchor.top - GAP - height, anchor.bottom + GAP, (anchor.top + anchor.bottom) / 2 - height / 2]
  const clampX = (x: number) => Math.min(maxX, Math.max(minX, x))
  const zone = (x: number, y: number): Box => ({
    left: x,
    top: y - TRAVEL_UP,
    right: x + width,
    bottom: y + height + TRAVEL_DOWN,
  })
  const obstacles = [...hard, ...soft]

  for (const y of rows) {
    if (y < minY || y > maxY) continue
    for (const dx of NUDGES) {
      const x = clampX(cx - width / 2 + dx)
      if (!obstacles.some((o) => boxGap(zone(x, y), o) < CLEAR)) {
        return { at: { x, y }, clean: true, hardOverlap: 0, softOverlap: 0 }
      }
    }
  }

  let best: BubblePlacement | null = null
  for (const row of rows) {
    const y = Math.min(maxY, Math.max(minY, row))
    for (const dx of NUDGES) {
      const x = clampX(cx - width / 2 + dx)
      const z = zone(x, y)
      const hardOverlap = hard.reduce((sum, o) => sum + overlapArea(z, o), 0)
      const softOverlap = soft.reduce((sum, o) => sum + overlapArea(z, o), 0)
      if (
        !best ||
        hardOverlap < best.hardOverlap ||
        (hardOverlap === best.hardOverlap && softOverlap < best.softOverlap)
      ) {
        best = { at: { x, y }, clean: false, hardOverlap, softOverlap }
      }
    }
  }
  return best ?? { at: { x: minX, y: minY }, clean: false, hardOverlap: Infinity, softOverlap: Infinity }
}
