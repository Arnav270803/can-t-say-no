import type { ReactNode } from 'react'
import { PixelHeart } from './PixelHeart'

interface HudProps {
  left: ReactNode
  right: ReactNode
  lives?: number
  maxLives?: number
  children?: ReactNode
}

/**
 * Arcade status bar: player info on the sides, pixel-heart lives in the middle.
 * The runaway NO never lands on it (data-dodge-avoid) and confetti is never drawn
 * over it (data-confetti-quiet), so it always stays readable.
 */
export function Hud({ left, right, lives = 3, maxLives = 5, children }: HudProps) {
  return (
    <div
      data-dodge-avoid
      data-confetti-quiet
      className="w-full max-w-[560px] shrink-0 font-pixel text-[10px] leading-none text-blush md:text-[12px] lg:max-w-[672px] lg:text-[14px]"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="whitespace-nowrap">{left}</span>
        <span className="flex gap-[5px] lg:gap-[7px]" role="img" aria-label={`${lives} of ${maxLives} lives`}>
          {Array.from({ length: maxLives }, (_, i) => (
            <PixelHeart key={i} variant="mini" tone={i < lives ? 'pink' : 'dim'} className="w-[14px] lg:w-[21px]" />
          ))}
        </span>
        <span className="whitespace-nowrap">{right}</span>
      </div>
      {children}
    </div>
  )
}
