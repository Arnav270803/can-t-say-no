import type { DateStop, Point } from '../types'

/**
 * Q3's world map. Everything is placed in % of the map box, so the map can
 * take whatever height the screen leaves it; node centres and road shapes come
 * from reference/q3-c2.html (a 350 x 392 board). START sits a little lower
 * than there so it clears DEALER'S CHOICE on short phones. (The stops took over
 * the first map's spots: dealer was coffee, Majnu ka Tila the lake, travel Kasauli.)
 */
export const NODE_AT: Record<DateStop | 'start', Point> = {
  start: { x: 12, y: 90 },
  dealer: { x: 25, y: 67 },
  movie: { x: 70, y: 70 },
  mkt: { x: 30, y: 35 },
  travel: { x: 74, y: 21 },
}

export interface Rect {
  left: number
  top: number
  right: number
  bottom: number
}

export interface Size {
  w: number
  h: number
}

/** px on the 392px-tall concept board, as % of the map height */
const dy = (px: number) => (px / 392) * 100
const at = (x: number, y: number): Point => ({ x, y })

const S = NODE_AT.start
const D = NODE_AT.dealer
const M = NODE_AT.movie
const J = NODE_AT.mkt
const T = NODE_AT.travel

// stepped roads: every bend is a right angle
const START_DEALER = [S, at(D.x, S.y), D]
const DEALER_MOVIE = [D, at((D.x + M.x) / 2, D.y), at((D.x + M.x) / 2, D.y + dy(30)), at(M.x, D.y + dy(30)), M]
const DEALER_MKT = [D, at(D.x, J.y + dy(40)), at(J.x, J.y + dy(40)), J]
const MKT_TRAVEL = [J, at((J.x + T.x) / 2, J.y), at((J.x + T.x) / 2, J.y - dy(30)), at(T.x, J.y - dy(30)), T]
const MOVIE_TRAVEL = [M, at(M.x, T.y + dy(60)), at(T.x, T.y + dy(60)), T]

const ROADS = [START_DEALER, DEALER_MOVIE, DEALER_MKT, MKT_TRAVEL, MOVIE_TRAVEL]

const join = (...legs: Point[][]): Point[] => legs.flatMap((leg, i) => (i === 0 ? leg : leg.slice(1)))

interface Route {
  /** from START, along the roads */
  points: Point[]
  /** index of the stop's own node in `points` */
  node: number
  /** the car drives through the node and parks on the road out, instead of pulling up before it */
  through: boolean
}

const route = (points: Point[], node = points.length - 1, through = false): Route => ({ points, node, through })

/**
 * The drive from START to each stop. Dealer's choice and Majnu ka Tila are
 * reached from below, where their signs leave no room to park (and dealer's
 * choice is right by START), so the car drives through them and parks on their
 * right, on the road on to the movies or the travel stop.
 */
const ROUTES: Record<DateStop, Route> = {
  dealer: route(join(START_DEALER, DEALER_MOVIE.slice(0, 2)), START_DEALER.length - 1, true),
  movie: route(join(START_DEALER, DEALER_MOVIE)),
  mkt: route(join(START_DEALER, DEALER_MKT, MKT_TRAVEL.slice(0, 2)), START_DEALER.length + DEALER_MKT.length - 2, true),
  travel: route(join(START_DEALER, DEALER_MKT, MKT_TRAVEL)),
}

const toPx = (points: Point[], { w, h }: Size): Point[] =>
  points.map((p) => ({ x: Math.round((p.x / 100) * w), y: Math.round((p.y / 100) * h) }))

const segment = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y)

function lengthOf(points: Point[]): number {
  let total = 0
  for (let i = 1; i < points.length; i++) total += segment(points[i - 1], points[i])
  return total
}

/** The point `d` px along a polyline (clamped to its ends). */
export function pointAt(points: Point[], d: number): Point {
  let left = Math.max(0, d)
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    const len = segment(a, b)
    if (len > 0 && left <= len) {
      const t = left / len
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
    }
    left -= len
  }
  return points[points.length - 1]
}

/** SVG path data for the first `d` px of a polyline (all of it by default). */
export function pathOf(points: Point[], d = Infinity): string {
  if (points.length < 2 || d <= 0) return ''
  let left = d
  let path = `M${points[0].x} ${points[0].y}`
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    const len = segment(a, b)
    if (left < len) {
      const t = left / len
      return `${path}L${Math.round(a.x + (b.x - a.x) * t)} ${Math.round(a.y + (b.y - a.y) * t)}`
    }
    path += `L${b.x} ${b.y}`
    left -= len
  }
  return path
}

const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y
const heading = (a: Point, b: Point) => `${Math.sign(b.x - a.x)},${Math.sign(b.y - a.y)}`

/** How far two routes from START run along the same road before they part. */
export function sharedLength(a: Point[], b: Point[]): number {
  let total = 0
  for (let i = 1; i < Math.min(a.length, b.length); i++) {
    if (same(a[i], b[i])) {
      total += segment(a[i - 1], a[i])
      continue
    }
    // out of the same corner the same way: they share the shorter stretch
    if (heading(a[i - 1], a[i]) === heading(b[i - 1], b[i])) {
      total += Math.min(segment(a[i - 1], a[i]), segment(b[i - 1], b[i]))
    }
    break
  }
  return total
}

/** The road runs this far down the car sprite (its wheels sit just below the line). */
export const CAR_RISE = 0.62
const GAP = 4

const carBox = (p: Point, car: Size): Rect => ({
  left: p.x - car.w / 2 - GAP,
  right: p.x + car.w / 2 + GAP,
  top: p.y - car.h * CAR_RISE - GAP,
  bottom: p.y + car.h * (1 - CAR_RISE) + GAP,
})

const overlaps = (a: Rect, b: Rect) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top

/** px along the route where the car pulls up right beside the stop (clear of its tile, sign and chips). */
function parkAlong(points: Point[], { node, through }: Route, blockers: Rect[], car: Size): number {
  const total = lengthOf(points)
  const step = through ? 1 : -1
  for (let d = lengthOf(points.slice(0, node + 1)); d >= 0 && d <= total; d += step) {
    const box = carBox(pointAt(points, d), car)
    if (!blockers.some((r) => overlaps(box, r))) return d
  }
  return through ? total : 0
}

export interface MapGeometry {
  /** each stop's route from START, in px */
  routes: Record<DateStop, Point[]>
  /** px along its route where the car parks at each stop */
  park: Record<DateStop, number>
  /** px along any route (they all leave START the same way) where the car waits before her first pick */
  home: number
}

/**
 * Routes and parking spots for the map's current size. `blockers` are each
 * stop's tile, sign, subtitle and chips; `startTile` is the START square.
 */
export function measureGeometry(
  size: Size,
  blockers: Record<DateStop, Rect[]>,
  startTile: Rect,
  car: Size,
): MapGeometry {
  const routes: Record<DateStop, Point[]> = {
    dealer: toPx(ROUTES.dealer.points, size),
    movie: toPx(ROUTES.movie.points, size),
    mkt: toPx(ROUTES.mkt.points, size),
    travel: toPx(ROUTES.travel.points, size),
  }
  // just right of the START square (clear of its ring), on the first stretch of road
  const [from, corner] = routes.dealer
  const home = Math.min(Math.max(0, startTile.right + GAP + 2 + car.w / 2 - from.x), segment(from, corner))
  const parkAt = (stop: DateStop) => Math.max(home, parkAlong(routes[stop], ROUTES[stop], blockers[stop], car))
  return {
    routes,
    home,
    park: { dealer: parkAt('dealer'), movie: parkAt('movie'), mkt: parkAt('mkt'), travel: parkAt('travel') },
  }
}

/** The road network, as SVG path data in px. */
export const roadPaths = (size: Size): string[] => ROADS.map((road) => pathOf(toPx(road, size)))

export interface ArtBox {
  x: number
  y: number
  w: number
  h: number
}

/** blue, white, red, green, yellow: the five prayer-flag colours */
const PRAYER_FLAG_COLORS = ['#3a7bd5', '#fff3e6', '#e8364f', '#3f8f4a', '#ffd166']

/**
 * Background art for the map's current size: the ground band, the river and
 * prayer flags by Majnu ka Tila, and the hills behind the travel stop. They keep
 * their concept offsets around their stops, scaled evenly, so a wide desktop
 * map doesn't stretch them.
 */
export function mapArt({ w, h }: Size) {
  const s = Math.min(w / 350, h / 392)
  const around = (node: Point) => {
    const cx = (node.x / 100) * w
    const cy = (node.y / 100) * h
    return {
      box: (x: number, y: number, bw: number, bh: number): ArtBox => ({
        x: Math.round(cx + x * s),
        y: Math.round(cy + y * s),
        w: Math.round(bw * s),
        h: Math.max(2, Math.round(bh * s)),
      }),
      poly: (...xy: number[]) =>
        xy
          .reduce<string[]>((pts, v, i) => (i % 2 ? [...pts, `${Math.round(cx + xy[i - 1] * s)},${Math.round(cy + v * s)}`] : pts), [])
          .join(' '),
    }
  }
  // Majnu ka Tila sits on the Yamuna: the first map's lake is its river now, with prayer flags strung above it
  const river = around(J)
  // the travel stop keeps the hills (somewhere far, together)
  const hills = around(T)
  return {
    groundTop: Math.round((300 / 392) * h),
    river: [river.box(-53, -17.2, 140, 60), river.box(-65, -5.2, 164, 36)],
    ripples: [river.box(-41, 2.8, 30, 4), river.box(15, 18.8, 40, 4)],
    flagLine: river.box(-62, -38, 132, 2),
    flags: Array.from({ length: 12 }, (_, i) => ({
      ...river.box(-58 + i * 11, -37, 6, 8),
      color: PRAYER_FLAG_COLORS[i % PRAYER_FLAG_COLORS.length],
    })),
    hills: [hills.poly(-59, 37.68, 1, -42.32, 61, 37.68), hills.poly(-9, 37.68, 41, -22.32, 91, 37.68)],
    snow: hills.poly(-7, -32.32, 1, -42.32, 9, -32.32),
  }
}
