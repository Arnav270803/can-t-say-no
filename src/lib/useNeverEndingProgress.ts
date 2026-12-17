import { useEffect, useState } from 'react'

const FAST = 2.4 // s: 0 → 90 %
const SLOW = 4.4 // s: 90 → 97 %

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3
const easeOutQuad = (t: number) => 1 - (1 - t) ** 2

/**
 * Loading progress (0–100) at `t` seconds: races to ~90 %, crawls to 97 %,
 * then creeps back and forth between ~97 and ~99.4 % forever. Never 100.
 */
export function progressAt(t: number): number {
  if (t < FAST) return 90 * easeOutCubic(t / FAST)
  if (t < FAST + SLOW) return 90 + 7 * easeOutQuad((t - FAST) / SLOW)
  const s = t - FAST - SLOW
  const creep = 98.2 - 1.2 * Math.cos(s * 0.85) + 0.35 * Math.sin(s * 2.3)
  return Math.min(99.4, Math.max(96.8, creep))
}

/** Re-renders with the current progress, quantised to ¼ % so React can skip identical frames. */
export function useNeverEndingProgress(): number {
  const [value, setValue] = useState(0)

  useEffect(() => {
    const t0 = performance.now()
    let raf = 0
    const tick = (now: number) => {
      setValue(Math.floor(progressAt((now - t0) / 1000) * 4) / 4)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  return value
}
