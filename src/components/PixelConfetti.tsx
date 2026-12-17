import { useReducedMotion } from 'motion/react'
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import { C } from '../lib/palette'

export interface ConfettiHandle {
  /** Bursts pixels and hearts out of a point (viewport coordinates). */
  burst: (x: number, y: number, amount?: number) => void
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  gravity: number
  size: number
  color: string
  heart: boolean
  spin: number
}

const COLORS = [C.pink, C.gold, C.blush, C.cream, C.pinkLight]
const HEART = ['0110110', '1111111', '1111111', '0111110', '0011100', '0001000']
const GRID = 3 // everything snaps to a 3px grid, so it moves like sprites
const MAX_PARTICLES = 420

const pick = <T,>(items: readonly T[]) => items[Math.floor(Math.random() * items.length)]
const snap = (v: number) => Math.round(v / GRID) * GRID

/** Full-screen canvas of pixel confetti: bursts on demand plus a gentle rain of hearts. */
export function PixelConfetti({ ref }: { ref?: Ref<ConfettiHandle> }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const particles = useRef<Particle[]>([])
  const reduced = useReducedMotion() ?? false

  useImperativeHandle(
    ref,
    () => ({
      burst(x, y, amount = 80) {
        if (reduced) return
        const list = particles.current
        for (let i = 0; i < amount && list.length < MAX_PARTICLES; i++) {
          const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.7
          const speed = 4 + Math.random() * 9
          list.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            gravity: 0.2 + Math.random() * 0.12,
            size: pick([6, 9, 12]),
            color: pick(COLORS),
            heart: Math.random() < 0.35,
            spin: Math.random() * Math.PI * 2,
          })
        }
      },
    }),
    [reduced],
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

    const frame = (now: number) => {
      const dt = Math.min(48, now - last) / 16.67
      last = now
      const list = particles.current

      // soft rain of hearts from the top
      rainClock += dt
      if (rainClock > 9 && list.length < MAX_PARTICLES) {
        rainClock = 0
        list.push({
          x: Math.random() * width,
          y: -24,
          vx: (Math.random() - 0.5) * 0.6,
          vy: 1 + Math.random() * 1.2,
          gravity: 0,
          size: pick([9, 12, 15]),
          color: pick(COLORS),
          heart: true,
          spin: Math.random() * Math.PI * 2,
        })
      }

      ctx.clearRect(0, 0, width, height)
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i]
        p.vy += p.gravity * dt
        if (p.gravity > 0) {
          p.vx *= 0.985
          p.vy = Math.min(p.vy, 7)
        }
        p.spin += 0.05 * dt
        p.x += (p.vx + (p.gravity === 0 ? Math.sin(p.spin) * 0.5 : 0)) * dt
        p.y += p.vy * dt
        if (p.y > height + 30 || p.x < -40 || p.x > width + 40) {
          list.splice(i, 1)
          continue
        }
        ctx.fillStyle = p.color
        const x = snap(p.x)
        const y = snap(p.y)
        if (p.heart) {
          const unit = p.size / 6
          for (let r = 0; r < HEART.length; r++)
            for (let c = 0; c < 7; c++) if (HEART[r][c] === '1') ctx.fillRect(x + c * unit, y + r * unit, unit, unit)
        } else {
          // confetti flips: width shrinks and grows in steps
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
  }, [reduced])

  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 size-full" aria-hidden="true" />
}
