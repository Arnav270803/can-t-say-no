import type { Box, Point } from '../types'

export interface Insets {
  top: number
  right: number
  bottom: number
  left: number
}

export const boxFrom = (x: number, y: number, w: number, h: number): Box => ({
  left: x,
  top: y,
  right: x + w,
  bottom: y + h,
})

export const boxesOverlap = (a: Box, b: Box, pad = 0): boolean =>
  a.left < b.right + pad && a.right > b.left - pad && a.top < b.bottom + pad && a.bottom > b.top - pad

/** Distance from a point to the nearest edge of a box (0 when inside). */
export const distanceToBox = (p: Point, b: Box): number =>
  Math.hypot(Math.max(b.left - p.x, 0, p.x - b.right), Math.max(b.top - p.y, 0, p.y - b.bottom))

/** Resolves env(safe-area-inset-*) to pixels. */
export function readSafeInsets(): Insets {
  const probe = document.createElement('div')
  probe.style.cssText =
    'position:fixed;inset:0;visibility:hidden;pointer-events:none;' +
    'padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'
  document.body.appendChild(probe)
  const cs = getComputedStyle(probe)
  const insets = {
    top: parseFloat(cs.paddingTop) || 0,
    right: parseFloat(cs.paddingRight) || 0,
    bottom: parseFloat(cs.paddingBottom) || 0,
    left: parseFloat(cs.paddingLeft) || 0,
  }
  probe.remove()
  return insets
}

export const viewportSize = () => ({ width: window.innerWidth, height: window.innerHeight })

export interface DodgeInput {
  viewport: { width: number; height: number }
  insets: Insets
  size: { width: number; height: number }
  /** Current top-left of the button. */
  current: Point
  /** Where the threat is (finger, cursor); null = flee from where it stands. */
  pointer: Point | null
  /** Boxes the button may never overlap (YES, the sound toggle). */
  avoid: Box[]
  /** mouse: flee away from the cursor · touch: teleport somewhere random. */
  mode: 'touch' | 'mouse'
}

const EDGE = 12
const AVOID_PAD = 18
const TRIES = 140

/** Picks the next top-left for NO: fully on screen, clear of `avoid`, away from the pointer. */
export function pickDodgeSpot({ viewport, insets, size, current, pointer, avoid, mode }: DodgeInput): Point {
  const minX = insets.left + EDGE
  const minY = insets.top + EDGE
  const maxX = Math.max(minX, viewport.width - insets.right - EDGE - size.width)
  const maxY = Math.max(minY, viewport.height - insets.bottom - EDGE - size.height)

  const here = { x: current.x + size.width / 2, y: current.y + size.height / 2 }
  const threat = pointer ?? here
  let dx = here.x - threat.x
  let dy = here.y - threat.y
  const len = Math.hypot(dx, dy)
  if (len < 1) {
    const angle = Math.random() * Math.PI * 2
    dx = Math.cos(angle)
    dy = Math.sin(angle)
  } else {
    dx /= len
    dy /= len
  }
  // the mouse version scurries a short way, directly away from the cursor
  const ideal = { x: here.x + dx * 260, y: here.y + dy * 260 }
  const minFromThreat = mode === 'mouse' ? 160 : 110
  const minHop = Math.min(size.width, size.height)

  const fits = (box: Box) => !avoid.some((a) => boxesOverlap(box, a, AVOID_PAD))

  let best: Point | null = null
  let bestScore = -Infinity
  for (let i = 0; i < TRIES; i++) {
    const x = minX + Math.random() * (maxX - minX)
    const y = minY + Math.random() * (maxY - minY)
    const box = boxFrom(x, y, size.width, size.height)
    if (!fits(box)) continue
    if (distanceToBox(threat, box) < minFromThreat) continue
    const c = { x: x + size.width / 2, y: y + size.height / 2 }
    const hop = Math.hypot(c.x - here.x, c.y - here.y)
    if (hop < minHop) continue
    const score =
      mode === 'mouse'
        ? -Math.hypot(c.x - ideal.x, c.y - ideal.y) + Math.random() * 60
        : Math.hypot(c.x - threat.x, c.y - threat.y) * 0.5 + hop * 0.3 + Math.random() * 140
    if (score > bestScore) {
      bestScore = score
      best = { x, y }
    }
  }
  if (best) return best

  // Crowded screen: try the corners and edge midpoints, farthest from the threat first.
  const midX = (minX + maxX) / 2
  const midY = (minY + maxY) / 2
  const anchors: Point[] = [
    { x: minX, y: minY },
    { x: maxX, y: minY },
    { x: minX, y: maxY },
    { x: maxX, y: maxY },
    { x: midX, y: minY },
    { x: midX, y: maxY },
    { x: minX, y: midY },
    { x: maxX, y: midY },
  ]
  const far = (p: Point) => Math.hypot(p.x + size.width / 2 - threat.x, p.y + size.height / 2 - threat.y)
  anchors.sort((a, b) => far(b) - far(a))
  return anchors.find((p) => fits(boxFrom(p.x, p.y, size.width, size.height))) ?? anchors[0]
}
