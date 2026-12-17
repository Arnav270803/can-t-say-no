import { animate, motion, useMotionValue, useReducedMotion } from 'motion/react'
import { useCallback, useImperativeHandle, useRef, type PointerEvent, type Ref } from 'react'
import { stepped } from '../lib/easing'

export interface LeverHandle {
  /**
   * Slams the knob to the bottom and resolves when it lands. If it is already
   * down (pulling again after a jackpot) it springs up first.
   */
  pull: () => Promise<void>
}

interface SlotLeverProps {
  ref?: Ref<LeverHandle>
  /** tapped, pressed (Enter/Space) or dragged past halfway */
  onPull: () => void
  disabled: boolean
}

const TRAVEL = 0.42 // share of the track the knob travels (concept: rod 130px -> 50px)
const DRAG_SLOP = 6 // px of movement that turns a tap into a drag

/** The cabinet's pull lever: tap it, or drag the knob down on a phone. */
export function SlotLever({ ref, onPull, disabled }: SlotLeverProps) {
  const reduced = useReducedMotion() ?? false
  const trackRef = useRef<HTMLDivElement>(null)
  const travel = useMotionValue(0)
  const drag = useRef<{ startY: number; from: number; moved: number } | null>(null)
  const wasDrag = useRef(false)
  const maxTravel = useCallback(() => Math.round((trackRef.current?.clientHeight ?? 160) * TRAVEL), [])

  useImperativeHandle(
    ref,
    () => ({
      async pull() {
        const max = maxTravel()
        if (reduced) {
          travel.set(max)
          return
        }
        if (travel.get() >= max - 1) await animate(travel, 0, { duration: 0.16, ease: stepped(3) })
        await animate(travel, max, { duration: 0.12, ease: stepped(3) })
      },
    }),
    [reduced, travel, maxTravel],
  )

  const onPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (disabled) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { startY: e.clientY, from: travel.get(), moved: 0 }
    wasDrag.current = false
  }
  const onPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d) return
    const dy = e.clientY - d.startY
    d.moved = Math.max(d.moved, Math.abs(dy))
    if (d.moved > DRAG_SLOP) travel.set(Math.min(maxTravel(), Math.max(0, d.from + dy)))
  }
  const onPointerUp = () => {
    const d = drag.current
    drag.current = null
    if (!d || d.moved <= DRAG_SLOP) return // a tap: the click handler pulls
    wasDrag.current = true
    if (travel.get() >= maxTravel() / 2) onPull()
    else void animate(travel, d.from, { type: 'spring', stiffness: 380, damping: 13 })
  }
  const onClick = () => {
    if (wasDrag.current) {
      wasDrag.current = false
      return
    }
    if (!disabled) onPull()
  }

  return (
    <button
      type="button"
      data-testid="lever"
      aria-label="Pull the lever"
      disabled={disabled}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClick={onClick}
      className="relative w-[46px] shrink-0 cursor-grab touch-none select-none disabled:cursor-default short:w-[40px] lg:w-[58px]"
    >
      <div ref={trackRef} className="absolute inset-x-0 top-[6px] bottom-[30px] short:bottom-[16px] lg:bottom-[36px]">
        <motion.span
          className="absolute inset-x-0 bottom-[20px] flex flex-col items-center"
          style={{ top: travel }}
          aria-hidden="true"
        >
          <span className="lever-knob relative z-10 size-[34px] shrink-0 short:size-[28px] lg:size-[44px]" />
          <span className="lever-rod -mt-1 w-[8px] flex-1 lg:w-[10px]" />
        </motion.span>
        <span
          className="lever-base absolute bottom-0 left-1/2 h-[26px] w-[40px] -translate-x-1/2 short:h-[20px] short:w-[34px] lg:h-[32px] lg:w-[50px]"
          aria-hidden="true"
        />
      </div>
    </button>
  )
}
