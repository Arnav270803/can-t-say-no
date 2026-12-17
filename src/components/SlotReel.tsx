import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react'
import { PixelHeart } from './PixelHeart'

export type ReelSymbol = '?' | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '♥'

export interface ReelSpin {
  /** where it lands */
  target: ReelSymbol
  /** ms until it lands */
  duration: number
  /** how many symbols scroll past (more = faster blur) */
  distance: number
  /** shown just before the target, so it seems about to land low */
  teasers: readonly ReelSymbol[]
  /** flip in place instead of scrolling */
  reduced: boolean
  /** a symbol crossed the payline */
  onTick?: () => void
}

export interface ReelHandle {
  /** spins from the current face and resolves once the reel has landed on `target` */
  spin: (plan: ReelSpin) => Promise<void>
}

interface Run {
  /** strip cells top to bottom: [spare, target, ..., start face, spare] */
  cells: ReelSymbol[]
  /** px between symbol centres */
  pitch: number
  plan: ReelSpin
  resolve: () => void
}

const DIGITS: ReelSymbol[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9']
const randomDigit = () => DIGITS[Math.floor(Math.random() * DIGITS.length)]
const SETTLE_MS = 170 // overshoot the payline and drop back: the landing "clunk"
const FRAME_MS = 1000 / 30 // repaint at 30fps for stepped, arcade-style motion
const SNAP = 4 // px grid the strip moves on
const REDUCED_FLIP_MS = 120

/** One slot reel window: a strip of pixel symbols that scrolls down and lands on its target. */
export function SlotReel({
  ref,
  face,
  gold,
  testId,
}: {
  ref?: Ref<ReelHandle>
  /** symbol showing while the reel is still */
  face: ReelSymbol
  /** jackpot colours */
  gold: boolean
  testId: string
}) {
  const windowRef = useRef<HTMLDivElement>(null)
  const stripRef = useRef<HTMLDivElement>(null)
  const [run, setRun] = useState<Run | null>(null)
  const [flip, setFlip] = useState<ReelSymbol | null>(null)
  const flipTimer = useRef(0)

  useEffect(() => () => window.clearInterval(flipTimer.current), [])

  useImperativeHandle(
    ref,
    () => ({
      spin(plan) {
        return new Promise<void>((resolve) => {
          if (plan.reduced) {
            // reduced motion: flip a few digits in place, then show the target
            let flips = Math.max(2, Math.round(plan.duration / REDUCED_FLIP_MS))
            window.clearInterval(flipTimer.current)
            flipTimer.current = window.setInterval(() => {
              flips--
              if (flips > 0) {
                setFlip(randomDigit())
                return
              }
              window.clearInterval(flipTimer.current)
              setFlip(null)
              resolve()
            }, REDUCED_FLIP_MS)
            return
          }
          const height = windowRef.current?.clientHeight ?? 118
          const pitch = Math.max(24, Math.round((height * 0.56) / SNAP) * SNAP)
          const filler = Array.from({ length: Math.max(0, plan.distance - 1 - plan.teasers.length) }, randomDigit)
          const travel: ReelSymbol[] = [face, ...filler, ...plan.teasers, plan.target]
          setRun({ cells: [randomDigit(), ...travel.reverse(), randomDigit()], pitch, plan, resolve })
        })
      },
    }),
    [face],
  )

  // Drive the strip: position p (0..D) is how far along the travel list sits on the payline.
  useLayoutEffect(() => {
    const strip = stripRef.current
    const win = windowRef.current
    if (!run || !strip || !win) return
    const { cells, pitch, plan, resolve } = run
    const D = cells.length - 3 // travel steps from the start face to the target
    const half = win.clientHeight / 2

    const place = (p: number) => {
      // cell of travel step p sits at index 1 + D - p (spare cell on top)
      const y = half - ((1 + D - p) * pitch + pitch / 2)
      strip.style.transform = `translate3d(0, ${Math.round(y / SNAP) * SNAP}px, 0)`
    }
    place(0)

    const t0 = performance.now()
    let raf = 0
    let lastPaint = -Infinity
    let lastIndex = 0
    const frame = (now: number) => {
      const t = now - t0
      let p: number
      let speed = 0 // symbols per second
      if (t < plan.duration) {
        const u = t / plan.duration
        p = D * (1 - (1 - u) ** 4) // fast start, long dramatic slow-down
        speed = ((4 * D * (1 - u) ** 3) / plan.duration) * 1000
      } else if (t < plan.duration + SETTLE_MS) {
        p = D + 0.14 * Math.sin((Math.PI * (t - plan.duration)) / SETTLE_MS)
      } else {
        place(D)
        strip.style.opacity = '1'
        resolve()
        setRun(null)
        return
      }
      if (now - lastPaint >= FRAME_MS) {
        place(p)
        // a fast reel reads as a blur
        strip.style.opacity = speed > 14 ? '0.55' : speed > 7 ? '0.8' : '1'
        lastPaint = now
      }
      const index = Math.min(D, Math.round(p))
      if (index !== lastIndex) {
        lastIndex = index
        plan.onTick?.()
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [run])

  const shown = flip ?? face
  return (
    <div
      ref={windowRef}
      data-testid={testId}
      data-symbol={run || flip ? 'spinning' : face}
      className="slot-reel h-[118px] short:h-[84px] lg:h-[128px]"
    >
      {/* distinct keys: the strip's inline transform must never carry over to the resting face */}
      {run ? (
        <div key="strip" ref={stripRef} className="absolute inset-x-0 top-0 will-change-transform">
          {run.cells.map((symbol, i) => (
            // the strip is rebuilt for every spin and never reordered while it runs
            <div key={i} className="flex items-center justify-center" style={{ height: run.pitch }}>
              <Glyph symbol={symbol} gold={false} />
            </div>
          ))}
        </div>
      ) : (
        <div key="face" className="flex size-full items-center justify-center">
          <Glyph symbol={shown} gold={gold && !flip} />
        </div>
      )}
    </div>
  )
}

function Glyph({ symbol, gold }: { symbol: ReelSymbol; gold: boolean }) {
  if (symbol === '♥') {
    return <PixelHeart tone={gold ? 'gold' : 'pink'} className="w-[45px] short:w-[36px] lg:w-[54px]" />
  }
  return (
    <span
      className={`font-pixel text-[44px] leading-none short:text-[34px] lg:text-[52px] ${gold ? 'text-gold-dark' : 'text-pink-dark'}`}
    >
      {symbol}
    </span>
  )
}
