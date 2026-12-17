import type { CSSProperties } from 'react'
import type { HeartTone } from '../lib/sprites'
import { PixelHeart } from './PixelHeart'

type CSSVars = CSSProperties & Record<`--${string}`, string | number>

interface FloatSpec {
  x: number // left, %
  size: 14 | 21 | 28 | 35 // multiples of the 7px mini sprite
  tone: HeartTone
  opacity: number
  duration: number // s to cross the screen
  offset: number // s already elapsed at load, so the sky starts full
  sway: number // s
  rest: number // dvh from the bottom when motion is reduced
}

// Gold turns muddy at low opacity on wine, so gold hearts stay small and brighter.
const HEARTS: FloatSpec[] = [
  { x: 6, size: 21, tone: 'pink', opacity: 0.32, duration: 26, offset: 3, sway: 2.6, rest: 22 },
  { x: 15, size: 14, tone: 'gold', opacity: 0.5, duration: 21, offset: 14, sway: 2.1, rest: 64 },
  { x: 24, size: 28, tone: 'blush', opacity: 0.16, duration: 31, offset: 22, sway: 3.2, rest: 82 },
  { x: 33, size: 14, tone: 'pink', opacity: 0.3, duration: 23, offset: 8, sway: 2.4, rest: 40 },
  { x: 44, size: 21, tone: 'blush', opacity: 0.2, duration: 28, offset: 19, sway: 2.9, rest: 12 },
  { x: 53, size: 14, tone: 'pink', opacity: 0.34, duration: 19, offset: 5, sway: 2.2, rest: 55 },
  { x: 61, size: 35, tone: 'pink', opacity: 0.14, duration: 34, offset: 12, sway: 3.6, rest: 73 },
  { x: 70, size: 14, tone: 'blush', opacity: 0.28, duration: 22, offset: 17, sway: 2.3, rest: 30 },
  { x: 78, size: 21, tone: 'pink', opacity: 0.24, duration: 27, offset: 1, sway: 2.8, rest: 90 },
  { x: 86, size: 14, tone: 'gold', opacity: 0.45, duration: 20, offset: 11, sway: 2.5, rest: 47 },
  { x: 93, size: 28, tone: 'blush', opacity: 0.14, duration: 30, offset: 25, sway: 3.1, rest: 16 },
  { x: 39, size: 14, tone: 'cream', opacity: 0.18, duration: 25, offset: 20, sway: 2.7, rest: 92 },
]

const STARS: Array<[x: number, y: number, color: string, period: number, delay: number]> = [
  [8, 12, '#ffc2d9', 2.4, 0],
  [27, 7, '#ffd166', 3.1, 0.6],
  [55, 4, '#ffc2d9', 2.8, 1.2],
  [83, 10, '#ff85b8', 2.2, 0.3],
  [93, 29, '#ffd166', 3.4, 1.7],
  [4, 41, '#ff85b8', 2.9, 0.9],
  [71, 34, '#ffc2d9', 2.5, 2.1],
  [17, 63, '#ffd166', 3.3, 1.4],
  [90, 58, '#ffc2d9', 2.6, 0.2],
  [47, 77, '#ff85b8', 3.0, 1.0],
  [9, 86, '#ffc2d9', 2.7, 2.4],
  [76, 82, '#ffd166', 2.3, 0.7],
]

/** Background sky: pixel hearts drifting up in stepped frames, plus twinkling stars. */
export function FloatingHearts() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {STARS.map(([x, y, color, period, delay]) => (
        <span
          key={`${x}-${y}`}
          className="pixel-star"
          style={{ left: `${x}%`, top: `${y}%`, '--c': color, '--t': `${period}s`, '--d': `${delay}s` } as CSSVars}
        />
      ))}
      {HEARTS.map((h) => (
        <span
          key={`${h.x}-${h.size}`}
          className="float-heart"
          style={
            {
              '--x': `${h.x}%`,
              '--o': h.opacity,
              '--dur': `${h.duration}s`,
              '--delay': `${-h.offset}s`,
              '--steps': Math.round(h.duration * 5),
              '--sway': `${h.sway}s`,
              '--rest': h.rest,
            } as CSSVars
          }
        >
          <span>
            <PixelHeart variant="mini" tone={h.tone} size={h.size} />
          </span>
        </span>
      ))}
    </div>
  )
}
