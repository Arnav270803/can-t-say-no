import { useAnimate } from 'motion/react'
import { stepped } from '../lib/easing'
import { BounceText } from './BounceText'

interface GameTitleProps {
  /** hero: two big lines (loading) · compact: one small line (question) */
  size: 'hero' | 'compact'
  /** Called on every tap of the title (the loader counts them). */
  onTap?: () => void
  className?: string
}

const LABEL = 'Can’t say no'

/** "CAN’T SAY NO" logo; letters drop in, and it jolts when tapped. */
export function GameTitle({ size, onTap, className = '' }: GameTitleProps) {
  const [scope, animate] = useAnimate<HTMLHeadingElement>()

  const handleTap = () => {
    if (!onTap) return
    onTap()
    void animate(
      scope.current,
      { x: [0, 3, -3, 2, 0], y: [0, -3, 1, -1, 0], filter: ['brightness(1.5)', 'brightness(1)'] },
      { duration: 0.22, ease: stepped(4) },
    )
  }

  if (size === 'compact') {
    return (
      <h1
        ref={scope}
        aria-label={LABEL}
        className={`font-pixel text-[20px] leading-none whitespace-nowrap text-pink text-px-shadow-sm min-[400px]:text-[24px] md:text-[32px] ${className}`}
      >
        <BounceText text="CAN’T SAY " stagger={0.03} />
        <BounceText text="NO" delay={0.3} stagger={0.03} className="text-gold" />
      </h1>
    )
  }

  return (
    <h1
      ref={scope}
      aria-label={LABEL}
      onPointerUp={handleTap}
      className={`cursor-default text-center font-pixel text-[40px] leading-[1.25] text-pink text-px-shadow min-[400px]:text-[48px] md:text-[64px] ${className}`}
    >
      <BounceText text="CAN’T" delay={0.15} />
      <br />
      <BounceText text="SAY " delay={0.45} />
      <BounceText text="NO" delay={0.65} className="text-gold" />
    </h1>
  )
}
