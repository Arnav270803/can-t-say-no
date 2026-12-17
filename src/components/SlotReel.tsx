import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react'
import { PixelHeart } from './PixelHeart'

export type ReelSymbol = '?' | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '♥'

export interface ReelSpin {
  /** where it lands */
  target: ReelSymbol
  /** ms spent at full speed before slowing down */
  cruise: number
  /** ms of the final slow-down */
  slowdown: number
  /** symbols that pass during the slow-down (the teasers are the last of them) */
  slowSymbols: number
  /** shown just before the target, so it seems about to land low */
  teasers: readonly ReelSymbol[]
  /** flip in place instead of scrolling */
  reduced: boolean
  /** a symbol reached the payline */
  onTick?: () => void
}

export interface ReelHandle {
  /** spins from the current face and resolves once the reel has landed on `target` */
  spin: (plan: ReelSpin) => Promise<void>
}

interface Run {
  /** strip cells top to bottom: [spare, target, ..., start face, spare] */
  cells: ReelSymbol[]
  /** px between symbol centres (a multiple of 8, so 1/8 steps land on whole pixels) */
  pitch: number
  plan: ReelSpin
  resolve: () => void
}

const DIGITS: ReelSymbol[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9']
const randomDigit = () => DIGITS[Math.floor(Math.random() * DIGITS.length)]
/** Faster than this (symbols per ms) the reel flips whole symbols, so each frame shows one centred. */
const FLIP_SPEED = 8 / 1000
/** Slower than that it moves in 1/8-symbol pixel steps. */
const STEPS_PER_SYMBOL = 8
const SETTLE_MS = 160 // drops one step past the payline and back: the landing "clunk"
const REDUCED_FLIP_MS = 120

/**
 * One slot reel window. Spinning, it shows a strip of symbols: the one on the
 * payline is centred and bright, the neighbours peek in faintly above and below.
 */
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
            let flips = Math.max(2, Math.round((plan.cruise + plan.slowdown) / REDUCED_FLIP_MS))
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
          const pitch = Math.max(32, Math.round((height * 0.54) / 8) * 8)
          const speed = (3 * plan.slowSymbols) / plan.slowdown // matches the slow-down's starting speed
          const distance = Math.round(speed * plan.cruise) + plan.slowSymbols
          const filler = Array.from({ length: Math.max(0, distance - 1 - plan.teasers.length) }, randomDigit)
          const travel: ReelSymbol[] = [face, ...filler, ...plan.teasers, plan.target]
          setRun({ cells: [randomDigit(), ...travel.reverse(), randomDigit()], pitch, plan, resolve })
        })
      },
    }),
    [face],
  )

  // Drive the strip. Position p counts symbols travelled (0 = start face, D = target on the payline).
  useLayoutEffect(() => {
    const strip = stripRef.current
    const win = windowRef.current
    if (!run || !strip || !win) return
    const { cells, pitch, plan, resolve } = run
    const D = cells.length - 3
    const K = plan.slowSymbols
    const speed = (3 * K) / plan.slowdown
    const cruiseMs = (D - K) / speed
    const landMs = cruiseMs + plan.slowdown
    const half = win.clientHeight / 2
    const cellOf = (p: number) => strip.children[1 + D - Math.round(p)] as HTMLElement | undefined

    let shown = -1
    let bright: HTMLElement | undefined
    const paint = (p: number) => {
      if (p === shown) return
      shown = p
      // travel step p sits in cell 1 + D - p (a spare cell is on top)
      strip.style.transform = `translate3d(0, ${Math.round(half - ((1 + D - p) * pitch + pitch / 2))}px, 0)`
      const next = cellOf(p)
      if (next !== bright) {
        bright?.removeAttribute('data-bright')
        next?.setAttribute('data-bright', '')
        bright = next
      }
    }
    paint(0)

    const t0 = performance.now()
    let raf = 0
    let lastIndex = 0
    const frame = (now: number) => {
      const t = now - t0
      let p: number
      let v: number // symbols per ms
      if (t < cruiseMs) {
        p = speed * t
        v = speed
      } else if (t < landMs) {
        const u = (t - cruiseMs) / plan.slowdown
        p = D - K + K * (1 - (1 - u) ** 3)
        v = speed * (1 - u) ** 2
      } else if (t < landMs + SETTLE_MS) {
        paint(t < landMs + SETTLE_MS / 2 ? D + 1 / STEPS_PER_SYMBOL : D)
        raf = requestAnimationFrame(frame)
        return
      } else {
        paint(D)
        resolve()
        setRun(null)
        return
      }
      // fast: whole symbols, each centred · slow: clear 1/8-symbol pixel steps
      paint(v > FLIP_SPEED ? Math.floor(p) : Math.floor(p * STEPS_PER_SYMBOL) / STEPS_PER_SYMBOL)
      const index = Math.min(D, Math.floor(shown))
      if (index !== lastIndex) {
        lastIndex = index
        plan.onTick?.()
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [run])

  const shownFace = flip ?? face
  return (
    <div
      ref={windowRef}
      data-testid={testId}
      data-symbol={run || flip ? 'spinning' : face}
      className="slot-reel h-[118px] short:h-[84px] lg:h-[148px]"
    >
      {/* distinct keys: the strip's inline transform must never carry over to the resting face */}
      {run ? (
        <div key="strip" ref={stripRef} className="absolute inset-x-0 top-0 will-change-transform">
          {run.cells.map((symbol, i) => (
            // the strip is rebuilt for every spin and never reordered while it runs
            <div key={i} className="reel-cell flex items-center justify-center" style={{ height: run.pitch }}>
              <Glyph symbol={symbol} gold={false} />
            </div>
          ))}
        </div>
      ) : (
        <div key="face" className="flex size-full items-center justify-center">
          <Glyph symbol={shownFace} gold={gold && !flip} />
        </div>
      )}
    </div>
  )
}

function Glyph({ symbol, gold }: { symbol: ReelSymbol; gold: boolean }) {
  if (symbol === '♥') {
    return <PixelHeart tone={gold ? 'gold' : 'pink'} className="w-[45px] short:w-[36px] lg:w-[63px]" />
  }
  return (
    <span
      className={`font-pixel text-[44px] leading-none short:text-[34px] lg:text-[60px] ${gold ? 'text-gold-dark' : 'text-pink-dark'}`}
    >
      {symbol}
    </span>
  )
}
