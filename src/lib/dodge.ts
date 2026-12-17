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

/** Space between two boxes (largest axis gap); negative when they overlap. */
export const boxGap = (a: Box, b: Box): number =>
  Math.max(b.left - a.right, a.left - b.right, b.top - a.bottom, a.top - b.bottom)

export const boxesOverlap = (a: Box, b: Box, pad = 0): boolean => boxGap(a, b) < pad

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
  /** Recent cursor movement; on desktop it flees the way the cursor is heading. */
  heading?: Point | null
  /** Never overlap these: YES, the HUD, the question dialog, the sound toggle. */
  avoid: Box[]
  /** Cover these only when there is nowhere else: the small title. */
  soft: Box[]
  /** Centres of the last few landing spots, so it doesn't keep going back to them. */
  recent: Point[]
  /** touch: random free spot away from the finger · mouse: roam away from the cursor */
  mode: 'touch' | 'mouse'
}

const EDGE = 12 // keep off the viewport edges
const PAD = 18 // usual gap to anything in `avoid` (clears YES's scaled border and shadow)
const TIGHT_PAD = 6 // last-resort gap
const SAMPLES = 600
const FINGER_CLEAR = 56 // touch: the new spot stays this far from the finger
const CURSOR_CLEAR = 220 // mouse: comfortably outside the 120px flee radius
// mouse: flee within ±50° of "away", widening to ±80°, ±120°, then anywhere
const FLEE_CONES = [50, 80, 120, 180].map((deg) => Math.cos((deg * Math.PI) / 180))

interface Candidate {
  x: number
  y: number
  cx: number
  cy: number
  /** smallest gap to an `avoid` box */
  gap: number
  /** overlaps a `soft` box */
  soft: boolean
  /** distance from the threat to the box */
  clear: number
  /** cosine between "away from the threat" and the direction of the hop to this spot */
  cos: number
}

/**
 * Picks the next top-left for NO. It always stays fully on screen and clear
 * of `avoid`; the title is covered only as a last resort. Touch: a random
 * spot spread across all the free space. Mouse: somewhere across the
 * viewport, in the direction away from the cursor.
 */
export function pickDodgeSpot(input: DodgeInput): Point {
  const { viewport, insets, size, current, pointer, avoid, soft, recent, mode } = input
  const minX = insets.left + EDGE
  const minY = insets.top + EDGE
  const maxX = Math.max(minX, viewport.width - insets.right - EDGE - size.width)
  const maxY = Math.max(minY, viewport.height - insets.bottom - EDGE - size.height)

  const here = { x: current.x + size.width / 2, y: current.y + size.height / 2 }
  const threat = pointer ?? here
  const away = fleeDirection(here, threat, input.heading ?? null)
  const minHop = Math.min(size.width, size.height)

  const candidates: Candidate[] = []
  for (let i = 0; i < SAMPLES; i++) {
    const x = minX + Math.random() * (maxX - minX)
    const y = minY + Math.random() * (maxY - minY)
    const box = boxFrom(x, y, size.width, size.height)
    const gap = avoid.reduce((g, a) => Math.min(g, boxGap(box, a)), Infinity)
    if (gap < TIGHT_PAD) continue
    const cx = x + size.width / 2
    const cy = y + size.height / 2
    // the hop itself (from where NO stands) is what should point away from the cursor
    const dx = cx - here.x
    const dy = cy - here.y
    const hop = Math.hypot(dx, dy)
    if (hop < minHop) continue // it must visibly move
    candidates.push({
      x,
      y,
      cx,
      cy,
      gap,
      soft: soft.some((s) => boxGap(box, s) < 4),
      clear: distanceToBox(threat, box),
      cos: (dx * away.x + dy * away.y) / hop,
    })
  }

  const clearance = mode === 'mouse' ? CURSOR_CLEAR : FINGER_CLEAR
  const cones = mode === 'mouse' ? FLEE_CONES : [-1]
  // mouse: when cornered and the cone has to widen, prefer sliding sideways over doubling back
  const lean = mode === 'mouse' ? (c: Candidate) => (1 + c.cos) ** 2 : () => 1
  // strictest first; the title only becomes fair game in the later passes
  const passes = [
    { pad: PAD, soft: false, clear: clearance },
    { pad: PAD, soft: true, clear: clearance },
    { pad: TIGHT_PAD, soft: true, clear: clearance * 0.6 },
  ]
  for (const pass of passes) {
    for (const minCos of cones) {
      const pool = candidates.filter(
        (c) => c.gap >= pass.pad && (pass.soft || !c.soft) && c.clear >= pass.clear && c.cos >= minCos - 1e-9,
      )
      if (pool.length) return pickSpread(pool, viewport, recent, lean)
    }
  }
  return fallbackSpot({ minX, minY, maxX, maxY }, size, threat, avoid)
}

/** Unit vector pointing away from the threat, nudged along the cursor's heading. */
function fleeDirection(here: Point, threat: Point, heading: Point | null): Point {
  let x = here.x - threat.x
  let y = here.y - threat.y
  const len = Math.hypot(x, y)
  if (len > 0) {
    x /= len
    y /= len
  }
  const speed = heading ? Math.hypot(heading.x, heading.y) : 0
  if (heading && speed > 0.5) {
    x = x * 0.6 + (heading.x / speed) * 0.4
    y = y * 0.6 + (heading.y / speed) * 0.4
  }
  const n = Math.hypot(x, y)
  if (n < 1e-3) {
    const angle = Math.random() * Math.PI * 2
    return { x: Math.cos(angle), y: Math.sin(angle) }
  }
  return { x: x / n, y: y / n }
}

/**
 * Buckets the candidates by a coarse grid and picks a random bucket, so a
 * thin strip of free space is chosen as often as a big open area. Buckets
 * near recent landing spots are less likely; `weightOf` tilts the odds
 * towards some candidates.
 */
function pickSpread(
  pool: Candidate[],
  viewport: { width: number; height: number },
  recent: Point[],
  weightOf: (c: Candidate) => number,
): Point {
  const cell = Math.max(96, Math.min(viewport.width, viewport.height) / 4)
  const buckets = new Map<string, Candidate[]>()
  for (const c of pool) {
    const key = `${Math.floor(c.cx / cell)}:${Math.floor(c.cy / cell)}`
    const bucket = buckets.get(key)
    if (bucket) bucket.push(c)
    else buckets.set(key, [c])
  }
  const groups = [...buckets.values()]
  const group =
    groups[
      weightedIndex(
        groups.map((g) => {
          const cx = g.reduce((s, c) => s + c.cx, 0) / g.length
          const cy = g.reduce((s, c) => s + c.cy, 0) / g.length
          const fresh = recent.reduce((w, r) => w * Math.min(1, 0.1 + Math.hypot(cx - r.x, cy - r.y) / 260), 1)
          return fresh * Math.max(...g.map(weightOf))
        }),
      )
    ]
  const pick = group[weightedIndex(group.map(weightOf))]
  return { x: pick.x, y: pick.y }
}

function weightedIndex(weights: number[]): number {
  const total = weights.reduce((s, w) => s + w, 0)
  let roll = Math.random() * total
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i]
    if (roll <= 0) return i
  }
  return weights.length - 1
}

/** Crowded screen: the corner or edge midpoint farthest from the threat that is still clear. */
function fallbackSpot(
  bounds: { minX: number; minY: number; maxX: number; maxY: number },
  size: { width: number; height: number },
  threat: Point,
  avoid: Box[],
): Point {
  const { minX, minY, maxX, maxY } = bounds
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
  const clear = (p: Point) => !avoid.some((a) => boxesOverlap(boxFrom(p.x, p.y, size.width, size.height), a))
  return anchors.find(clear) ?? anchors[0]
}
