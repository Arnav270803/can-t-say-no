import type { ReactNode } from 'react'
import { STAR } from '../lib/sprites'
import { PixelSprite } from './PixelSprite'

/** "★ SOME LINE ★" in wide-tracked VT323. */
export function Tagline({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={`flex shrink-0 items-center gap-3 font-vt text-[19px] leading-none tracking-[0.16em] whitespace-nowrap text-blush uppercase min-[400px]:text-[21px] ${className}`}
    >
      <PixelSprite sprite={STAR} size={10} />
      {children}
      <PixelSprite sprite={STAR} size={10} />
    </p>
  )
}
