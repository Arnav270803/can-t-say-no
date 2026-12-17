import type { CSSProperties } from 'react'
import { HEARTS, type HeartTone, type HeartVariant } from '../lib/sprites'
import { PixelSprite } from './PixelSprite'

interface PixelHeartProps {
  /** full: 9x8 with shine and shade · mini: 7x6 */
  variant?: HeartVariant
  tone?: HeartTone
  /** Width in px. Multiples of 9 (full) or 7 (mini) stay perfectly crisp. */
  size?: number
  className?: string
  style?: CSSProperties
  label?: string
}

export function PixelHeart({ variant = 'full', tone = 'pink', size, className, style, label }: PixelHeartProps) {
  return <PixelSprite sprite={HEARTS[variant][tone]} size={size} className={className} style={style} label={label} />
}
