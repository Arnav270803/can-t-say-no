import { useReducedMotion } from 'motion/react'
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import { C } from '../lib/palette'
import { COIN_PALETTE, COIN_ROWS } from '../lib/sprites'

export interface ConfettiHandle {
  /** Bursts pixels and hearts (or coins and hearts) out of a point (viewport coordinates). */
  burst: (x: number, y: number, amount?: number) => void
  /** Jackpot variant: a downpour of coins and hearts for `ms`, then a light trickle. */
  shower: (ms: number) => void
  /** Removes everything and stops any rain. */
  clear: () => void
}

type Kind = 'square' | 'heart' | 'coin'

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  gravity: number
  size: number
  color: string
  kind: Kind
  spin: number
}

const COLORS = [C.pink, C.gold, C.blush, C.cream, C.pinkLight]
const HEART_COLORS = [C.pink, C.blush, C.pinkLight, C.gold]
const HEART = ['0110110', '1111111', '1111111', '0111110', '0011100', '0001000']
const COIN_COLORS = COIN_PALETTE as Record<string, string>
const GRID = 3 // everything snaps to a 3px grid, so it moves like sprites
const MAX_PARTICLES = 420

const pick = <T,>(items: readonly T[]) => items[Math.floor(Math.random() * items.length)]
const snap = (v: number) => Math.round(v / GRID) * GRID

interface PixelConfettiProps {
  ref?: Ref<ConfettiHandle>
  /** party: pixel confetti and a gentle heart rain (win screen) · jackpot: coins and hearts, rain on demand */
  variant?: 'party' | 'jackpot'
  /** CSS selector for elements no piece is ever drawn over (e.g. a HUD with no backing panel) */
  quiet?: string
  className?: string
}

interface Zone {
  left: number
  top: number
  right: number
  bottom: number
}

const QUIET_PAD = 4 // px kept clear around quiet elements
const QUIET_REFRESH_MS = 250 // re-measure quiet elements this often (layout can change)

/** Full-screen canvas of pixel confetti. */
export function PixelConfetti({ ref, variant = 'party', quiet, className = '' }: PixelConfettiProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const particles = useRef<Particle[]>([])
  const rain = useRef({ until: 0, trickle: false })
  const reduced = useReducedMotion() ?? false
  const jackpot = variant === 'jackpot'

  useImperativeHandle(
    ref,
    () => ({
      burst(x, y, amount = 80) {
        if (reduced) return
        const list = particles.current
        for (let i = 0; i < amount && list.length < MAX_PARTICLES; i++) {
          const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.7
          const speed = 4 + Math.random() * 9
          const kind: Kind = jackpot
            ? Math.random() < 0.55
              ? 'coin'
              : 'heart'
            : Math.random() < 0.35
              ? 'heart'
              : 'square'
          list.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            gravity: 0.2 + Math.random() * 0.12,
            size: kind === 'coin' ? pick([16, 24]) : pick([6, 9, 12]),
            color: pick(kind === 'heart' && jackpot ? HEART_COLORS : COLORS),
            kind,
            spin: Math.random() * Math.PI * 2,
          })
        }
      },
      shower(ms) {
        if (reduced) return
        rain.current = { until: performance.now() + ms, trickle: true }
      },
      clear() {
        particles.current.length = 0
        rain.current = { until: 0, trickle: false }
      },
    }),
    [reduced, jackpot],
  )

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || reduced) return

    let width = 0
    let height = 0
    const fit = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = canvas.clientWidth
      height = canvas.clientHeight
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.imageSmoothingEnabled = false
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(canvas)

    let raf = 0
    let last = performance.now()
    let rainClock = 0
    let zones: Zone[] = []
    let zonesAt = -Infinity
    const measureZones = (now: number) => {
      if (!quiet || now - zonesAt < QUIET_REFRESH_MS) return
      zonesAt = now
      const origin = canvas.getBoundingClientRect()
      zones = [...document.querySelectorAll(quiet)].map((el) => {
        const r = el.getBoundingClientRect()
        return {
          left: r.left - origin.left - QUIET_PAD,
          top: r.top - origin.top - QUIET_PAD,
          right: r.right - origin.left + QUIET_PAD,
          bottom: r.bottom - origin.top + QUIET_PAD,
        }
      })
    }
    const inQuietZone = (x: number, y: number, w: number, h: number) =>
      zones.some((z) => x < z.right && x + w > z.left && y < z.bottom && y + h > z.top)

    const drop = (kind: Kind, fast: boolean) => {
      particles.current.push({
        x: Math.random() * width,
        y: -24,
        vx: (Math.random() - 0.5) * 0.6,
        vy: fast ? 2.5 + Math.random() * 2 : 1 + Math.random() * 1.2,
        gravity: fast ? 0.03 : 0,
        size: kind === 'coin' ? pick([16, 24]) : pick([9, 12, 15]),
        color: pick(jackpot ? HEART_COLORS : COLORS),
        kind,
        spin: Math.random() * Math.PI * 2,
      })
    }

    const frame = (now: number) => {
      const dt = Math.min(48, now - last) / 16.67
      last = now
      const list = particles.current

      rainClock += dt
      if (list.length < MAX_PARTICLES) {
        if (!jackpot) {
          // soft rain of hearts from the top
          if (rainClock > 9) {
            rainClock = 0
            drop('heart', false)
          }
        } else if (now < rain.current.until) {
          // jackpot downpour
          if (rainClock > 1.4) {
            rainClock = 0
            drop(Math.random() < 0.6 ? 'coin' : 'heart', true)
          }
        } else if (rain.current.trickle && rainClock > 14) {
          rainClock = 0
          drop(Math.random() < 0.5 ? 'coin' : 'heart', false)
        }
      }

      measureZones(now)
      ctx.clearRect(0, 0, width, height)
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i]
        p.vy += p.gravity * dt
        if (p.gravity > 0) {
          p.vx *= 0.985
          p.vy = Math.min(p.vy, 7)
        }
        p.spin += (p.kind === 'coin' ? 0.12 : 0.05) * dt
        p.x += (p.vx + (p.gravity === 0 ? Math.sin(p.spin) * 0.5 : 0)) * dt
        p.y += p.vy * dt
        if (p.y > height + 30 || p.x < -40 || p.x > width + 40) {
          list.splice(i, 1)
          continue
        }
        const x = snap(p.x)
        const y = snap(p.y)
        // still falls, but is never drawn over a quiet element
        if (zones.length && inQuietZone(x, y, p.kind === 'heart' ? (p.size * 7) / 6 : p.size, p.size)) continue
        if (p.kind === 'heart') {
          ctx.fillStyle = p.color
          const unit = p.size / 6
          for (let r = 0; r < HEART.length; r++)
            for (let c = 0; c < 7; c++) if (HEART[r][c] === '1') ctx.fillRect(x + c * unit, y + r * unit, unit, unit)
        } else if (p.kind === 'coin') {
          // the coin flips: its width narrows and widens in pixel steps
          const unit = p.size / 8
          const squash = Math.max(0.25, Math.round(Math.abs(Math.cos(p.spin)) * 4) / 4)
          const w = unit * squash
          const cx = x + p.size / 2
          for (let r = 0; r < 8; r++)
            for (let c = 0; c < 8; c++) {
              const color = COIN_COLORS[COIN_ROWS[r][c]]
              if (!color) continue
              ctx.fillStyle = color
              ctx.fillRect(Math.round(cx + (c - 4) * w), y + r * unit, Math.ceil(w), unit)
            }
        } else {
          // confetti flips: width shrinks and grows in steps
          ctx.fillStyle = p.color
          const w = Math.max(GRID, snap(p.size * Math.abs(Math.cos(p.spin))))
          ctx.fillRect(x, y, w, p.size)
        }
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
    }
  }, [reduced, jackpot, quiet])

  return (
    <canvas
      ref={canvasRef}
      className={`pointer-events-none absolute inset-0 size-full ${className}`}
      aria-hidden="true"
    />
  )
}
