import type { ComponentPropsWithRef } from 'react'

type Variant = 'pink' | 'dark' | 'cream' | 'gold'

interface PixelButtonProps extends ComponentPropsWithRef<'button'> {
  variant?: Variant
  small?: boolean
}

/** Chunky arcade button: stepped 4px edge, bevel, hard shadow, presses down 4px. */
export function PixelButton({ variant = 'pink', small = false, className = '', ...props }: PixelButtonProps) {
  const classes = ['px-btn', variant !== 'pink' && `px-btn--${variant}`, small && 'px-btn--sm', className]
    .filter(Boolean)
    .join(' ')
  return <button type="button" {...props} className={classes} />
}
