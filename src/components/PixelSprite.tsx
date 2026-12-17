import { useMemo, type CSSProperties } from 'react'
import { spritePaths, type Sprite } from '../lib/sprites'

interface PixelSpriteProps {
  sprite: Sprite
  /**
   * Rendered width in px; height follows the sprite. Use a multiple of the
   * sprite's width for perfectly square pixels. Omit to size it with CSS.
   */
  size?: number
  className?: string
  style?: CSSProperties
  /** Accessible name; without one the sprite is decorative. */
  label?: string
  /** Paint every pixel in this one colour. */
  tint?: string
}

export function PixelSprite({ sprite, size, className, style, label, tint }: PixelSpriteProps) {
  const paths = useMemo(() => spritePaths(sprite), [sprite])
  const cols = sprite.rows[0]?.length ?? 1
  const rows = sprite.rows.length

  return (
    <svg
      viewBox={`0 0 ${cols} ${rows}`}
      width={size}
      height={size === undefined ? undefined : (size * rows) / cols}
      shapeRendering="crispEdges"
      className={className}
      style={{ imageRendering: 'pixelated', ...style }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {paths.map(([color, d]) => (
        <path key={color} d={d} fill={tint ?? color} />
      ))}
    </svg>
  )
}
