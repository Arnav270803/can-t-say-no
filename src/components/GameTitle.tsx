import { useAnimate } from 'motion/react'
import { stepped } from '../lib/easing'
import { BounceText } from './BounceText'

interface GameTitleProps {
  /**
   * hero: two big lines (loading) · stacked: two smaller lines (Q2) ·
   * snug: stacked a size down (Q3) · compact: one small line (Q1)
   */
  size: 'hero' | 'stacked' | 'snug' | 'compact'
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

  if (size === 'stacked' || size === 'snug') {
    return (
      <h1
        ref={scope}
        aria-label={LABEL}
        className={`text-center font-pixel ${size === 'snug' ? 'text-[26px]' : 'text-[30px]'} leading-[1.3] text-pink text-px-shadow ${className}`}
      >
        <BounceText text="CAN’T" delay={0.1} stagger={0.04} />
        <br />
        <BounceText text="SAY " delay={0.3} stagger={0.04} />
        <BounceText text="NO" delay={0.45} stagger={0.04} className="text-gold" />
      </h1>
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
