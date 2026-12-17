import type { HTMLAttributes, ReactNode } from 'react'
import { STAR } from '../lib/sprites'
import { PixelSprite } from './PixelSprite'

interface TaglineProps extends HTMLAttributes<HTMLParagraphElement> {
  children: ReactNode
  /** Press Start 2P at 11px, as on the Q2 concept (default: wide-tracked VT323) */
  pixel?: boolean
  /** pixel type at 10px, for longer lines (Q3) */
  small?: boolean
}

/** "★ SOME LINE ★" in wide-tracked VT323 (or small pixel type). */
export function Tagline({ children, pixel = false, small = false, className = '', ...rest }: TaglineProps) {
  const pixelSize = small ? 'text-[10px] lg:text-[12px]' : 'text-[11px] lg:text-[13px]'
  const type = pixel
    ? `gap-[10px] font-pixel tracking-[0.12em] ${pixelSize}`
    : 'gap-3 font-vt text-[19px] tracking-[0.16em] min-[400px]:text-[21px]'
  return (
    <p
      {...rest}
      className={`flex shrink-0 items-center leading-none whitespace-nowrap text-blush uppercase ${type} ${className}`}
    >
      <PixelSprite sprite={STAR} size={10} />
      {children}
      <PixelSprite sprite={STAR} size={10} />
    </p>
  )
}
